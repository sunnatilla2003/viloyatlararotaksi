"""
O'yin iqtisodi: reys boshlash/yakunlash, yoqilg'i, jarimalar, reyting, XP,
passiv daromad (yollangan haydovchilar) va reyting jadvalini yangilash.

Asosiy tamoyil: pul va natijalarni SERVER hisoblaydi. Mijoz (Canvas o'yin)
faqat "nima bo'ldi"ni yuboradi (vaqt, masofa, radar, to'qnashuv), server esa
ularni mantiqiy chegaralar bilan tekshiradi.
"""
from __future__ import annotations

import random
import string
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.base import utcnow
from app.models import (
    Billboard,
    Leaderboard,
    LeaderboardPeriod,
    Loan,
    LoanStatus,
    Region,
    RegionFact,
    Route,
    TripLog,
    TripStatus,
    User,
    UserCar,
    UserRegionLicense,
    Weather,
    period_key_for,
)

# ---------------------------------------------------------------------------
# Balans konstantalari
# ---------------------------------------------------------------------------
GAME_SPEED_FACTOR = 1.6          # o'yinda 1 soniyada (km/soat / 3.6) × shu koeffitsient game-metr yuriladi
MIN_DURATION_TOLERANCE = 0.85    # eng tez mumkin bo'lgan vaqtning kamida 85% i
MIN_ENERGY_TO_DRIVE = 15
RADAR_FINE = 100_000             # tezlikni oshirish (radar)
VIOLATION_FINE = 80_000          # boshqa qoidabuzarlik (YPX to'xtatgan)
QUIZ_FINE_DISCOUNT = 0.5         # YHQ savoliga to'g'ri javob — bitta jarima 50% arzon
ROADSIDE_FUEL_MARKUP = 1.10      # trassadagi zapravka 10% qimmat
VIP_FARE_BONUS = 1.2             # VIP litsenziya egasiga +20%
LEASE_DOWN_PCT = 20
LEASE_INTEREST_PCT = 25
LEASE_DEDUCTION_PCT = 30
PASSIVE_MAX_DAYS = 3.0           # yig'ib olinmagan passiv daromad 3 kungacha to'planadi
HIRE_COST_PER_SKILL = 300_000
HIRE_SALARY_PCT = {1: 20, 2: 25, 3: 30, 4: 35, 5: 40}

UPGRADES: dict[str, dict] = {
    "winter_tires": {"title": "Qishki balonlar", "price": 400_000},
    "engine":       {"title": "Motor tyuningi (+5% tezlik)", "price": 900_000, "max": 3},
    "roof_rack":    {"title": "Tom bagajnik (+60 kg pochta)", "price": 250_000},
    "ac_fix":       {"title": "Konditsioner ta'miri", "price": 300_000},
    "tint":         {"title": "Tonirovka", "price": 150_000},
    "dvr":          {"title": "Videoregistrator", "price": 200_000},
}
OIL_CHANGE_PRICE = 120_000
REPAIR_PRICE_PER_PCT = 8_000

MAX_BUS_STOPS = 6
STOP_NAMES = ["Yangiobod", "Do'stlik", "Bog'iston", "Navbahor", "Oqtepa", "Chinor", "Guliston qishlog'i",
              "Mustaqillik", "Paxtakor", "Bahoriston", "Yangi hayot", "Olmazor", "Qo'rg'ontepa", "Sayhun"]

PASSENGER_NAMES = [
    "Dilnoza opa", "Sardor aka", "Gulnora xola", "Jasur", "Madina", "Bobur aka", "Zarina",
    "Otabek", "Nodira opa", "Rustam aka", "Shahnoza", "Anvar domla", "Malika", "Farhod aka",
    "Ozoda", "Sherzod", "Kamola", "Umid aka", "Laylo", "Ibrohim bobo", "Feruza", "Doston",
]
PASSENGER_PHRASES = [
    "Aka, konditsionerni sal pasaytiring-chi.",
    "Tezroq yuraylik, to'yga kechikyapman!",
    "Sekinroq, aka, bolalar uxlayapti.",
    "Yo'lda somsaga to'xtaymizmi?",
    "Musiqani balandroq qo'ying, yaxshi qo'shiq ekan!",
    "Radarlar ko'p, ehtiyot bo'ling.",
    "Oldingi o'rindiq bo'shmi? Ko'nglim ayniyapti.",
    "Telefonim o'chdi, zaryadka bormi?",
    "Ertaroq yetib borsak, choychaqa beraman!",
    "Bu yo'lni o'zim ham bilaman, chapga buriling.",
]
DRIVER_NAMES = ["Botir aka", "Ulug'bek", "Sanjar", "Hamid aka", "Akmal", "Shuhrat aka", "Javlon", "Nurbek"]


def _bad(msg: str, code: int = 400) -> HTTPException:
    return HTTPException(code, msg)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


# ---------------------------------------------------------------------------
# Boshlang'ich sozlash
# ---------------------------------------------------------------------------
async def ensure_player_setup(db: AsyncSession, user: User) -> None:
    """Yangi o'yinchi: boshlang'ich hududlar litsenziyasi va joylashuv (Toshkent)."""
    starting = (await db.scalars(select(Region).where(Region.is_starting).order_by(Region.sort_order))).all()
    owned = user.unlocked_region_ids
    for region in starting:
        if region.id not in owned:
            user.licenses.append(UserRegionLicense(region_id=region.id, region=region, price_paid=0))
    if user.current_region_id is None and starting:
        user.current_region = starting[0]


async def generate_plate(db: AsyncSession, plate_code: str) -> str:
    letters = "ABDEFHKLMNOPRSTUVXYZ"
    for _ in range(50):
        plate = f"{plate_code} {random.choice(letters)} {random.randint(100, 999)} " \
                f"{random.choice(letters)}{random.choice(letters)}"
        exists = await db.scalar(select(UserCar.id).where(UserCar.plate_number == plate))
        if not exists:
            return plate
    # juda kam ehtimol — tasodifiy belgilar bilan
    return f"{plate_code} {random.choice(string.ascii_uppercase)} {random.randint(100, 999)} XX"


async def get_active_car(db: AsyncSession, user: User) -> UserCar:
    car = user.active_car
    if car is None:
        raise _bad("Avval garajda mashina tanlang")
    return car


# ---------------------------------------------------------------------------
# Marshrutlar
# ---------------------------------------------------------------------------
async def routes_from(db: AsyncSession, region_id: int) -> list[tuple[Route, bool]]:
    """Hududdan chiquvchi marshrutlar: to'g'ri va teskari yo'nalishdagilar (dublikatsiz)."""
    rows = (await db.scalars(
        select(Route).where(Route.is_active, (Route.from_region_id == region_id) | (Route.to_region_id == region_id))
    )).unique().all()
    direct = {r.to_region_id: r for r in rows if r.from_region_id == region_id}
    result: list[tuple[Route, bool]] = [(r, False) for r in direct.values()]
    for r in rows:
        if r.to_region_id == region_id and r.from_region_id not in direct:
            result.append((r, True))
    result.sort(key=lambda item: item[0].distance_km)
    return result


def route_endpoints(route: Route, reverse: bool) -> tuple[Region, Region]:
    return (route.to_region, route.from_region) if reverse else (route.from_region, route.to_region)


def pick_weather(route: Route) -> Weather:
    pool = route.weather_pool or {route.weather.value: 100}
    values, weights = zip(*pool.items())
    return Weather(random.choices(values, weights=weights, k=1)[0])


def _spread(count: int, length: int, start: float = 0.08, end: float = 0.92) -> list[int]:
    """Trassa bo'ylab obyektlarni teng oraliqda, biroz tasodifiy siljish bilan joylashtiradi."""
    if count <= 0:
        return []
    step = (end - start) / count
    return sorted(int(length * (start + step * (i + random.uniform(0.2, 0.8)))) for i in range(count))


# ---------------------------------------------------------------------------
# Reys boshlash
# ---------------------------------------------------------------------------
async def start_trip(db: AsyncSession, user: User, *, route_id: int, reverse: bool, passengers: int,
                     front_seat: bool, parcel_kg: int, vip: bool) -> dict:
    open_trip = await db.scalar(select(TripLog).where(
        TripLog.user_id == user.id, TripLog.status == TripStatus.IN_PROGRESS))
    if open_trip:
        # tugallanmagan reys — bekor qilinadi (sahifa yangilangan bo'lishi mumkin)
        open_trip.status = TripStatus.CANCELLED
        open_trip.finished_at = utcnow()

    route = await db.get(Route, route_id)
    if route is None or not route.is_active:
        raise _bad("Marshrut topilmadi", 404)
    src, dst = route_endpoints(route, reverse)
    if user.current_region_id != src.id:
        raise _bad(f"Siz hozir {user.current_region.short_name if user.current_region else '?'} da turibsiz. "
                   f"Bu reys {src.short_name} pitagidan chiqadi.")
    if dst.id not in user.unlocked_region_ids:
        raise _bad(f"{dst.short_name} litsenziyasi ochilmagan. Xaritada litsenziya sotib oling.")
    if user.level < route.required_level:
        raise _bad(f"Bu marshrut {route.required_level}-darajadan ochiladi")
    if user.energy < MIN_ENERGY_TO_DRIVE:
        raise _bad("Haydovchi charchagan! Choyxonada dam oling (energiya kamida 15 bo'lsin).")

    uc = await get_active_car(db, user)
    car = uc.car
    if uc.condition < 15:
        raise _bad("Mashina juda yomon holatda. Ustaxonada ta'mirlang.")
    if passengers > car.seats:
        raise _bad(f"{car.name} da faqat {car.seats} ta yo'lovchi o'rni bor")
    if parcel_kg > uc.parcel_capacity_kg:
        raise _bad(f"Pochta sig'imi {uc.parcel_capacity_kg} kg dan oshmasligi kerak")
    if front_seat and passengers == 0:
        front_seat = False
    if vip and not user.vip_active:
        raise _bad("VIP mijozlar faqat VIP litsenziya egalariga")
    if car.vip_only and not user.vip_active:
        raise _bad(f"{car.name} faqat VIP litsenziya bilan ishlaydi")

    weather = pick_weather(route)
    if weather in (Weather.QOR, Weather.MUZLAMA) and not uc.has_winter_tires:
        raise _bad(f"{route.pass_name or 'Dovon'}da {weather.value}! Qishki balonsiz chiqib bo'lmaydi — "
                   "garajda qishki balon o'rnating.")

    length = route.game_length_m
    names = random.sample(PASSENGER_NAMES, k=min(passengers, len(PASSENGER_NAMES)))
    passenger_list = [
        {"name": n, "seat": "old" if (i == 0 and front_seat) else "orqa",
         "phrase": random.choice(PASSENGER_PHRASES)}
        for i, n in enumerate(names)
    ]

    billboards = [b for b in (await db.scalars(
        select(Billboard).where(Billboard.is_active,
                                (Billboard.route_id.is_(None)) | (Billboard.route_id == route.id),
                                (Billboard.region_id.is_(None)) | (Billboard.region_id == dst.id))
        .order_by(Billboard.priority.desc())
    )).all() if b.is_live()]
    chosen_bb = []
    if billboards:
        weights = [max(1, b.priority) for b in billboards]
        for _ in range(route.billboard_slots):
            chosen_bb.append(random.choices(billboards, weights=weights, k=1)[0])
        for b in set(chosen_bb):
            b.impressions += chosen_bb.count(b)

    fuel_per_m = car.fuel_needed(route.distance_km) / length
    objects = {
        "radars": _spread(route.radar_count, length),
        "ypx": _spread(route.ypx_posts, length, 0.15, 0.9),
        "gas_stations": _spread(route.gas_stations, length, 0.1, 0.9),
        "teahouses": _spread(route.teahouses, length, 0.2, 0.85),
        "billboards": [
            {"at": at, "title": b.title, "text": b.text, "bg": b.bg_color, "fg": b.text_color}
            for at, b in zip(_spread(len(chosen_bb), length, 0.05, 0.95), chosen_bb)
        ],
    }
    if route.has_mountain_pass:
        objects["pass_zone"] = [int(length * 0.4), int(length * 0.65)]
    # Yo'l bo'yidagi bekatlar: u yerda yo'lovchilar taksini kutib turadi
    stop_count = max(2, min(MAX_BUS_STOPS, route.distance_km // 60))
    stops = [{"at": at, "waiting": random.randint(1, 3), "name": random.choice(STOP_NAMES)}
             for at in _spread(stop_count, length, 0.12, 0.8)]
    objects["bus_stops"] = stops

    trip = TripLog(
        user_id=user.id, route_id=route.id, user_car_id=uc.id, status=TripStatus.IN_PROGRESS,
        weather=weather, passengers=passengers, front_seat_taken=front_seat, is_vip=vip,
        parcel_kg=parcel_kg,
        passenger_data={"reverse": reverse, "start_fuel": uc.fuel_level, "list": passenger_list,
                        "dst_region_id": dst.id, "stops": [[s["at"], s["waiting"]] for s in stops]},
    )
    db.add(trip)
    await db.flush()

    expected_income = int(route.base_income(passengers, front_seat, vip) * car.fare_multiplier
                          * (VIP_FARE_BONUS if user.vip_active else 1.0)) + route.parcel_income(parcel_kg)
    return {
        "trip_id": trip.id,
        "from_region": {"id": src.id, "short_name": src.short_name, "pitak_name": src.pitak_name},
        "to_region": {"id": dst.id, "short_name": dst.short_name, "greeting": dst.greeting,
                      "center_city": dst.center_city},
        "route_name": f"{src.short_name} — {dst.short_name} ({route.highway})",
        "distance_km": route.distance_km,
        "game_length_m": length,
        "game_speed_factor": GAME_SPEED_FACTOR,
        "road_type": route.road_type.value,
        "pass_name": route.pass_name,
        "difficulty": route.difficulty,
        "speed_limit": route.speed_limit,
        "traffic_density": route.traffic_density,
        "weather": weather.value,
        "temperature_c": route.temperature_c if weather != Weather.QOR else min(route.temperature_c, -5),
        "requires_ac": route.requires_ac,
        "car": {
            "name": car.name, "slug": car.slug, "color": uc.color, "plate": uc.plate_number,
            "max_speed": uc.effective_max_speed, "acceleration": car.acceleration,
            "handling": car.handling, "braking": car.braking, "width_px": car.width_px,
            "length_px": car.length_px, "has_ac": car.has_ac and uc.ac_working,
            "fuel_type": car.fuel_type.value, "fuel_unit": car.fuel_unit,
            "fuel_unit_price": int(car.fuel_unit_price * ROADSIDE_FUEL_MARKUP),
            "fuel_capacity": car.fuel_capacity, "fuel_level": uc.fuel_level, "fuel_per_m": fuel_per_m,
            "ac_extra": 0.10, "seats": car.seats, "condition": uc.condition, "winter_tires": uc.has_winter_tires,
        },
        "passengers": passenger_list,
        "parcel_kg": parcel_kg,
        "expected_income": expected_income,
        "fines": {"radar": RADAR_FINE, "violation": VIOLATION_FINE, "quiz_discount": QUIZ_FINE_DISCOUNT},
        "objects": objects,
    }


# ---------------------------------------------------------------------------
# Reys yakunlash
# ---------------------------------------------------------------------------
def _fines(radar_hits: int, violations: int, quiz_correct: int) -> int:
    offences = sorted([RADAR_FINE] * radar_hits + [VIOLATION_FINE] * violations, reverse=True)
    total = 0
    for i, fine in enumerate(offences):
        total += int(fine * QUIZ_FINE_DISCOUNT) if i < quiz_correct else fine
    return total


async def finish_trip(db: AsyncSession, user: User, trip_id: int, data) -> dict:
    trip = await db.get(TripLog, trip_id)
    if trip is None or trip.user_id != user.id:
        raise _bad("Reys topilmadi", 404)
    if trip.status != TripStatus.IN_PROGRESS:
        raise _bad("Bu reys allaqachon yakunlangan")
    route = trip.route
    meta = trip.passenger_data if isinstance(trip.passenger_data, dict) else {}
    reverse = bool(meta.get("reverse"))
    src, dst = route_endpoints(route, reverse)

    uc = await db.get(UserCar, trip.user_car_id) if trip.user_car_id else None
    if uc is None or uc.user_id != user.id:
        raise _bad("Reys mashinasi topilmadi")
    car = uc.car
    length = route.game_length_m

    # --- Mantiqiy tekshiruv (oddiy firibgarlikka qarshi) ---
    distance_m = min(data.distance_m, length)
    max_speed_ms = uc.effective_max_speed / 3.6 * GAME_SPEED_FACTOR
    min_duration = distance_m / max_speed_ms * MIN_DURATION_TOLERANCE if max_speed_ms else 0
    if data.duration_sec < min_duration:
        trip.status = TripStatus.FAILED
        trip.finished_at = utcnow()
        trip.client_checksum = data.checksum
        await db.commit()
        raise _bad("Reys natijasi shubhali (juda tez). Reys hisobga olinmadi.")
    completed = data.completed and distance_m >= length * 0.97
    km = round(route.distance_km * distance_m / length, 1)

    # --- Daromad ---
    vip_bonus = VIP_FARE_BONUS if user.vip_active else 1.0
    if completed:
        income_passengers = int(route.base_income(trip.passengers, trip.front_seat_taken, trip.is_vip)
                                * car.fare_multiplier * vip_bonus)
        income_parcels = route.parcel_income(trip.parcel_kg)
    else:
        income_passengers = income_parcels = 0

    # --- Bekatlardan olingan yo'lovchilar (server tekshiradi) ---
    stops = meta.get("stops") or []
    free_seats = max(0, car.seats - trip.passengers)
    picked = 0
    pickup_income = 0
    seen: set[int] = set()
    for p in getattr(data, "pickups", None) or []:
        if p.stop in seen or not (0 <= p.stop < len(stops)):
            continue
        at, waiting = stops[p.stop]
        if at > distance_m:
            continue
        n = max(0, min(p.count, waiting, free_seats - picked))
        if n == 0:
            continue
        seen.add(p.stop)
        picked += n
        share = max(0.0, (length - at) / length)   # qolgan yo'l uchun haq
        pickup_income += int(route.fare_per_seat * n * share * car.fare_multiplier * vip_bonus)
    if completed:
        income_passengers += pickup_income
    trip.passengers += picked

    # --- Reyting (yo'lovchilar bahosi) ---
    ac_ok = (not route.requires_ac) or (data.ac_used and car.has_ac and uc.ac_working)
    rating = 5.0 - 0.7 * data.collisions - 0.4 * data.radar_hits - 0.3 * data.violations
    if not ac_ok:
        rating -= 1.0
    if uc.condition < 50:
        rating -= 0.5
    if uc.has_tinted_windows and route.requires_ac:
        rating += 0.2
    if not completed:
        rating = 1.0
    rating = round(max(1.0, min(5.0, rating)), 1)

    clean = completed and data.radar_hits == 0 and data.violations == 0 and data.collisions == 0
    tips = 0
    if completed and trip.passengers and clean:
        tips = int(income_passengers * (0.10 if rating >= 4.8 else 0.05 if rating >= 4.5 else 0))

    # --- Yoqilg'i ---
    start_fuel = float(meta.get("start_fuel", uc.fuel_level))
    needed = car.fuel_needed(km) * (1.10 if data.ac_used else 1.0)
    deficit = max(0.0, needed - start_fuel)
    refuel = min(max(data.refuel_units, deficit), deficit + car.fuel_capacity * max(1, route.gas_stations))
    end_fuel = max(0.0, min(car.fuel_capacity, start_fuel + refuel - needed))
    fuel_cost = int(refuel * car.fuel_unit_price * ROADSIDE_FUEL_MARKUP)

    # --- Jarimalar ---
    fines = _fines(data.radar_hits, data.violations, trip.quiz_correct)

    # --- Mashina eskirishi ---
    wear = km / 100 * (1.2 - car.durability) * (0.6 + 0.2 * route.difficulty) \
        + data.collisions * 6 * (1.3 - car.durability)
    uc.drive(distance_km=km, fuel_used=0, wear=round(wear, 2))
    uc.fuel_level = round(end_fuel, 2)
    if route.requires_ac and data.ac_used and random.random() < 0.03:
        uc.ac_working = False  # issiqda konditsioner ba'zan buziladi

    # --- Lizing ---
    gross = income_passengers + income_parcels + tips
    loan_deduction = 0
    loan = await db.scalar(select(Loan).options(selectinload(Loan.user_car))
                           .where(Loan.user_car_id == uc.id, Loan.status != LoanStatus.PAID))
    if loan and gross > 0:
        loan_deduction = loan.apply_trip_income(gross)

    # --- Jurnal ---
    trip.status = TripStatus.COMPLETED if completed else TripStatus.FAILED
    trip.distance_km = km
    trip.duration_sec = data.duration_sec
    trip.max_speed_reached = data.max_speed
    trip.income_passengers = income_passengers
    trip.income_parcels = income_parcels
    trip.tips = tips
    trip.fuel_cost = fuel_cost
    trip.fines = fines
    trip.loan_deduction = loan_deduction
    trip.violations = data.violations
    trip.radar_hits = data.radar_hits
    trip.collisions = data.collisions
    trip.ac_used = data.ac_used
    trip.rating_given = rating
    trip.client_checksum = data.checksum
    trip.finished_at = utcnow()
    net = trip.finalize()

    # --- O'yinchi ---
    user.balance += net
    user.total_earned += gross
    user.total_spent += fuel_cost + fines
    user.fines_paid += fines
    user.violations_count += data.radar_hits + data.violations
    user.energy = max(0, user.energy - int(km / 12) - 2)
    if trip.passengers:
        user.add_rating(rating)
    xp = int(km * 2 + trip.passengers * 25 + trip.parcel_kg // 5 + (150 if clean else 0)) if completed else int(km / 2)
    trip.xp_gained = xp
    levels = user.add_xp(xp)
    if completed:
        user.register_trip(km=km, passengers=trip.passengers, parcels=1 if trip.parcel_kg else 0, clean=clean)
        user.current_region = dst
    else:
        user.clean_streak = 0

    # --- Viloyatga birinchi tashrif: ta'limiy fakt ---
    fact_out = None
    knowledge = 0
    if completed:
        lic = next((l for l in user.licenses if l.region_id == dst.id), None)
        if lic:
            lic.visits += 1
            facts = (await db.scalars(select(RegionFact).where(RegionFact.region_id == dst.id,
                                                               RegionFact.is_active))).all()
            if facts:
                fact = random.choice(facts)
                if not lic.fact_seen:
                    lic.fact_seen = True
                    knowledge = fact.knowledge_points
                    user.knowledge_points += knowledge
                fact_out = {"title": fact.title, "text": fact.text, "category": fact.category.value,
                            "knowledge_points": knowledge}

    # --- Reyting jadvali ---
    if completed:
        await update_leaderboard(db, user, region_code=dst.code, km=km, passengers=trip.passengers,
                                 earned=max(0, net), clean=clean,
                                 violations=data.radar_hits + data.violations,
                                 knowledge=knowledge + trip.quiz_correct * 10, rating=rating)

    await db.commit()
    return {
        "trip_id": trip.id,
        "completed": completed,
        "destination": {"id": dst.id, "short_name": dst.short_name, "greeting": dst.greeting,
                        "specialty_food": dst.specialty_food},
        "distance_km": km,
        "income_passengers": income_passengers,
        "income_parcels": income_parcels,
        "tips": tips,
        "fuel_cost": fuel_cost,
        "fuel_refueled": round(refuel, 2),
        "fines": fines,
        "loan_deduction": loan_deduction,
        "net_income": net,
        "rating": rating,
        "picked_up": picked,
        "pickup_income": pickup_income if completed else 0,
        "clean": clean,
        "ac_problem": not ac_ok,
        "xp_gained": xp,
        "levels_gained": levels,
        "new_level": user.level,
        "quiz_correct": trip.quiz_correct,
        "quiz_total": trip.quiz_total,
        "car_condition": uc.condition,
        "car_fuel": uc.fuel_level,
        "balance": user.balance,
        "fact": fact_out,
    }


# ---------------------------------------------------------------------------
# Reyting jadvali
# ---------------------------------------------------------------------------
async def update_leaderboard(db: AsyncSession, user: User, **kwargs) -> None:
    for period in LeaderboardPeriod:
        key = period_key_for(period)
        entry = await db.scalar(select(Leaderboard).where(
            Leaderboard.user_id == user.id, Leaderboard.period == period, Leaderboard.period_key == key))
        if entry is None:
            entry = Leaderboard(user_id=user.id, period=period, period_key=key, visited_region_codes="",
                                regions_visited=0, trips=0, clean_trips=0, violations=0, distance_km=0.0,
                                passengers=0, earned=0, knowledge_points=0, avg_rating=5.0, score=0)
            db.add(entry)
        entry.add_trip(**kwargs)


# ---------------------------------------------------------------------------
# Passiv daromad (avtopark)
# ---------------------------------------------------------------------------
def pending_passive(uc: UserCar, now: datetime | None = None) -> tuple[int, float]:
    """(yig'ib olinadigan summa, o'tgan kunlar) — yollangan haydovchi uchun."""
    if not uc.has_driver:
        return 0, 0.0
    now = now or utcnow()
    since = _aware(uc.last_income_at) or _aware(uc.hired_at) or now
    days = min(PASSIVE_MAX_DAYS, max(0.0, (now - since).total_seconds() / 86_400))
    return int(uc.daily_passive_income() * days), days


def collect_passive(user: User) -> dict:
    now = utcnow()
    total = 0
    details = []
    for uc in user.cars:
        amount, days = pending_passive(uc, now)
        if not uc.has_driver:
            continue
        uc.last_income_at = now
        if amount <= 0:
            continue
        uc.total_passive_income += amount
        uc.mileage_km = round(uc.mileage_km + days * 250, 1)
        uc.km_since_oil_change = round(uc.km_since_oil_change + days * 250, 1)
        uc.condition = max(0.0, round(uc.condition - days * 2.5, 2))
        total += amount
        details.append({"user_car_id": uc.id, "driver": uc.hired_driver_name, "amount": amount,
                        "days": round(days, 2)})
    user.balance += total
    user.passive_income_total += total
    user.total_earned += total
    user.last_passive_collect_at = now
    return {"collected": total, "details": details, "balance": user.balance}


def random_driver_name() -> str:
    return random.choice(DRIVER_NAMES)
