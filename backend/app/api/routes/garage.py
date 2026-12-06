"""
Garaj va avtosalon: mashina sotib olish (naqd / lizing / olmos), yoqilg'i quyish,
ta'mirlash, tyuning, chiroyli raqam, yollangan haydovchilar va lizing to'lovlari.
"""
from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.deps import DB, CurrentUser
from app.db.base import utcnow
from app.models import Car, Loan, LoanStatus, User, UserCar, normalize_plate, plate_price
from app.schemas.requests import BuyCarIn, HireIn, LoanPayIn, PlateIn, StarterIn, UpgradeCarIn
from app.services import economy
from app.services.serializers import car_dict, loan_dict, user_car_dict, user_dict

router = APIRouter(prefix="/garage", tags=["garage"])


def _own_car(user: User, user_car_id: int) -> UserCar:
    uc = next((c for c in user.cars if c.id == user_car_id), None)
    if uc is None:
        raise HTTPException(404, "Mashina topilmadi")
    return uc


def _pay(user: User, amount: int) -> None:
    if amount < 0:
        raise HTTPException(400, "Noto'g'ri summa")
    if user.balance < amount:
        raise HTTPException(400, f"Mablag' yetarli emas: {amount:,} so'm kerak".replace(",", " "))
    user.balance -= amount
    user.total_spent += amount


def _activate(user: User, uc: UserCar) -> None:
    for c in user.cars:
        c.is_active = c.id == uc.id


async def _new_user_car(db, user: User, car: Car, price: int, color: str | None) -> UserCar:
    plate_code = user.current_region.plate_code if user.current_region else "01"
    uc = UserCar(user_id=user.id, car_id=car.id, car=car, plate_number=await economy.generate_plate(db, plate_code),
                 color=color or car.default_color, fuel_level=car.fuel_capacity, purchase_price=price,
                 is_active=False, loans=[])
    user.cars.append(uc)
    return uc


@router.get("")
async def my_garage(user: CurrentUser, db: DB):
    loans = (await db.scalars(select(Loan).where(Loan.user_id == user.id).order_by(Loan.id.desc()))).all()
    pending = sum(economy.pending_passive(c)[0] for c in user.cars)
    return {
        "cars": [user_car_dict(c) for c in sorted(user.cars, key=lambda c: c.id)],
        "loans": [loan_dict(l) for l in loans],
        "passive_pending": pending,
        "upgrades": economy.UPGRADES,
        "prices": {"oil_change": economy.OIL_CHANGE_PRICE, "repair_per_pct": economy.REPAIR_PRICE_PER_PCT,
                   "hire_per_skill": economy.HIRE_COST_PER_SKILL, "hire_salary_pct": economy.HIRE_SALARY_PCT},
        "balance": user.balance,
        "diamonds": user.diamonds,
    }


@router.get("/catalog")
async def catalog(user: CurrentUser, db: DB):
    cars = (await db.scalars(select(Car).where(Car.is_active).order_by(Car.sort_order))).all()
    owned = {c.car_id for c in user.cars}
    return [{**car_dict(c), "owned": c.id in owned, "level_ok": user.level >= c.required_level} for c in cars]


@router.post("/starter")
async def choose_starter(data: StarterIn, user: CurrentUser, db: DB):
    """Yangi o'yinchi bepul boshlang'ich mashinani tanlaydi (Matiz yoki Nexia 1)."""
    if user.cars:
        raise HTTPException(400, "Boshlang'ich mashina allaqachon tanlangan")
    car = await db.get(Car, data.car_id)
    if car is None or not car.is_starter:
        raise HTTPException(400, "Bu boshlang'ich mashina emas")
    uc = await _new_user_car(db, user, car, 0, None)
    _activate(user, uc)
    await db.commit()
    return {"ok": True, "user": user_dict(user)}


@router.post("/buy")
async def buy_car(data: BuyCarIn, user: CurrentUser, db: DB):
    car = await db.get(Car, data.car_id)
    if car is None or not car.is_active:
        raise HTTPException(404, "Mashina topilmadi")
    if user.level < car.required_level:
        raise HTTPException(400, f"{car.name} {car.required_level}-darajadan sotiladi")
    if car.vip_only and not user.vip_active:
        raise HTTPException(400, f"{car.name} faqat VIP litsenziya egalariga")

    loan = None
    if data.use_diamonds:
        if not car.diamond_price:
            raise HTTPException(400, "Bu mashina olmosga sotilmaydi")
        if user.diamonds < car.diamond_price:
            raise HTTPException(400, f"{car.diamond_price} olmos kerak")
        user.diamonds -= car.diamond_price
        price = 0
    elif car.is_exclusive and car.price == 0:
        raise HTTPException(400, "Eksklyuziv mashina — olmos yoki do'kon orqali")
    elif data.lease:
        if not car.leasable:
            raise HTTPException(400, "Bu mashina lizingga berilmaydi")
        active_loans = await db.scalar(select(Loan.id).where(Loan.user_id == user.id, Loan.status != LoanStatus.PAID))
        if active_loans:
            raise HTTPException(400, "Avvalgi lizingni yoping — bir vaqtda bitta lizing")
        down = car.price * economy.LEASE_DOWN_PCT // 100
        _pay(user, down)
        principal = car.price - down
        price = car.price
        loan = Loan(user_id=user.id, principal=principal, down_payment=down,
                    interest_pct=economy.LEASE_INTEREST_PCT,
                    total_due=Loan.calculate_total(principal, economy.LEASE_INTEREST_PCT),
                    paid_amount=0, deduction_pct=economy.LEASE_DEDUCTION_PCT, term_trips=40)
    else:
        _pay(user, car.price)
        price = car.price

    uc = await _new_user_car(db, user, car, price, data.color)
    if loan is not None:
        uc.is_leased = True
        await db.flush()
        loan.user_car_id = uc.id
        db.add(loan)
    if not user.active_car:
        _activate(user, uc)
    await db.commit()
    return {"ok": True, "user_car": user_car_dict(uc), "user": user_dict(user)}


@router.post("/{user_car_id}/activate")
async def activate(user_car_id: int, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    if uc.has_driver:
        raise HTTPException(400, f"Bu mashinada {uc.hired_driver_name} ishlayapti. Avval uni bo'shating.")
    _activate(user, uc)
    await db.commit()
    return {"ok": True, "user": user_dict(user)}


@router.post("/{user_car_id}/refuel")
async def refuel(user_car_id: int, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    need = round(uc.car.fuel_capacity - uc.fuel_level, 2)
    if need <= 0.01:
        raise HTTPException(400, "Bak to'la")
    cost = int(need * uc.car.fuel_unit_price)
    if user.balance < cost:  # pul yetganicha quyamiz
        need = round(max(0, user.balance) / uc.car.fuel_unit_price, 2)
        cost = int(need * uc.car.fuel_unit_price)
        if need <= 0:
            raise HTTPException(400, "Mablag' yetarli emas")
    _pay(user, cost)
    uc.fuel_level = round(uc.fuel_level + need, 2)
    await db.commit()
    return {"ok": True, "added": need, "cost": cost, "user_car": user_car_dict(uc), "balance": user.balance}


@router.post("/{user_car_id}/repair")
async def repair(user_car_id: int, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    missing = round(100 - uc.condition, 2)
    if missing <= 0.01:
        raise HTTPException(400, "Mashina soz")
    cost = int(missing * economy.REPAIR_PRICE_PER_PCT * (0.5 + uc.car.price / 40_000_000))
    _pay(user, cost)
    uc.condition = 100.0
    await db.commit()
    return {"ok": True, "cost": cost, "user_car": user_car_dict(uc), "balance": user.balance}


@router.post("/{user_car_id}/oil")
async def oil_change(user_car_id: int, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    _pay(user, economy.OIL_CHANGE_PRICE)
    uc.km_since_oil_change = 0.0
    await db.commit()
    return {"ok": True, "cost": economy.OIL_CHANGE_PRICE, "user_car": user_car_dict(uc), "balance": user.balance}


@router.post("/{user_car_id}/upgrade")
async def upgrade(user_car_id: int, data: UpgradeCarIn, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    info = economy.UPGRADES.get(data.item)
    if info is None:
        raise HTTPException(400, "Noma'lum tyuning")
    if data.item == "winter_tires" and uc.has_winter_tires:
        raise HTTPException(400, "Qishki balonlar allaqachon bor")
    if data.item == "engine" and uc.engine_upgrade >= info["max"]:
        raise HTTPException(400, "Motor maksimal darajada")
    if data.item == "roof_rack" and uc.has_roof_rack:
        raise HTTPException(400, "Tom bagajnik allaqachon bor")
    if data.item == "ac_fix" and uc.ac_working:
        raise HTTPException(400, "Konditsioner ishlayapti")
    if data.item == "tint" and uc.has_tinted_windows:
        raise HTTPException(400, "Tonirovka allaqachon bor")
    if data.item == "dvr" and uc.has_dvr:
        raise HTTPException(400, "Videoregistrator allaqachon bor")
    price = info["price"] * (uc.engine_upgrade + 1 if data.item == "engine" else 1)
    _pay(user, price)
    if data.item == "winter_tires":
        uc.has_winter_tires = True
    elif data.item == "engine":
        uc.engine_upgrade += 1
    elif data.item == "roof_rack":
        uc.has_roof_rack = True
    elif data.item == "ac_fix":
        uc.ac_working = True
    elif data.item == "tint":
        uc.has_tinted_windows = True
    elif data.item == "dvr":
        uc.has_dvr = True
    await db.commit()
    return {"ok": True, "cost": price, "user_car": user_car_dict(uc), "balance": user.balance}


@router.post("/{user_car_id}/plate")
async def change_plate(user_car_id: int, data: PlateIn, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    try:
        plate = normalize_plate(data.plate)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from None
    taken = await db.scalar(select(UserCar.id).where(UserCar.plate_number == plate))
    if taken:
        raise HTTPException(409, "Bu raqam band")
    price = plate_price(plate)
    _pay(user, price)
    uc.plate_number = plate
    await db.commit()
    return {"ok": True, "cost": price, "user_car": user_car_dict(uc), "balance": user.balance}


@router.get("/plate-price")
async def get_plate_price(plate: str, user: CurrentUser, db: DB):
    try:
        normalized = normalize_plate(plate)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from None
    taken = bool(await db.scalar(select(UserCar.id).where(UserCar.plate_number == normalized)))
    return {"plate": normalized, "price": plate_price(normalized), "taken": taken}


@router.post("/{user_car_id}/hire")
async def hire_driver(user_car_id: int, data: HireIn, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    if uc.is_active:
        raise HTTPException(400, "Bu mashinani o'zingiz haydayapsiz. Avval boshqa mashinani faollashtiring.")
    if uc.has_driver:
        raise HTTPException(400, "Bu mashinada haydovchi bor")
    if len(user.cars) < 2:
        raise HTTPException(400, "Avtopark uchun kamida 2 ta mashina kerak")
    _pay(user, economy.HIRE_COST_PER_SKILL * data.skill)
    now = utcnow()
    uc.hired_driver_name = economy.random_driver_name()
    uc.hired_driver_skill = data.skill
    uc.hired_driver_salary_pct = economy.HIRE_SALARY_PCT[data.skill]
    uc.hired_at = now
    uc.last_income_at = now
    await db.commit()
    return {"ok": True, "user_car": user_car_dict(uc), "balance": user.balance}


@router.post("/{user_car_id}/fire")
async def fire_driver(user_car_id: int, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    if not uc.has_driver:
        raise HTTPException(400, "Haydovchi yo'q")
    collected = economy.collect_passive(user)
    uc.hired_driver_name = None
    uc.hired_driver_skill = 0
    uc.hired_driver_salary_pct = 0
    uc.hired_at = None
    await db.commit()
    return {"ok": True, "collected": collected["collected"], "user_car": user_car_dict(uc), "balance": user.balance}


@router.post("/collect")
async def collect(user: CurrentUser, db: DB):
    result = economy.collect_passive(user)
    await db.commit()
    return result


@router.post("/{user_car_id}/sell")
async def sell_car(user_car_id: int, user: CurrentUser, db: DB):
    uc = _own_car(user, user_car_id)
    if uc.is_leased:
        raise HTTPException(400, "Lizingdagi mashinani sotib bo'lmaydi — avval qarzni yoping")
    if len(user.cars) == 1:
        raise HTTPException(400, "Yagona mashinani sotib bo'lmaydi")
    if uc.has_driver:
        raise HTTPException(400, "Avval haydovchini bo'shating")
    base = uc.purchase_price or uc.car.price
    value = int(base * 0.6 * (uc.condition / 100))
    was_active = uc.is_active
    user.balance += value
    user.cars.remove(uc)
    await db.delete(uc)
    if was_active and user.cars:
        _activate(user, user.cars[0])
    await db.commit()
    return {"ok": True, "received": value, "user": user_dict(user)}


@router.post("/loans/{loan_id}/pay")
async def pay_loan(loan_id: int, data: LoanPayIn, user: CurrentUser, db: DB):
    loan = await db.scalar(select(Loan).options(selectinload(Loan.user_car)).where(Loan.id == loan_id))
    if loan is None or loan.user_id != user.id:
        raise HTTPException(404, "Lizing topilmadi")
    if loan.status == LoanStatus.PAID:
        raise HTTPException(400, "Lizing yopilgan")
    amount = min(data.amount, loan.remaining)
    _pay(user, amount)
    loan.pay_manual(amount)
    await db.commit()
    return {"ok": True, "paid": amount, "loan": loan_dict(loan), "balance": user.balance}
