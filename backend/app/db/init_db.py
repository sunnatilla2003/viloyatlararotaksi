"""
Ma'lumotlar bazasini yaratish va boshlang'ich ma'lumotlar bilan to'ldirish.

Ishga tushirish (backend/ papkasidan):
    python -m app.db.init_db            # jadvallar + seed (takroriy ishga tushirish xavfsiz)
    python -m app.db.init_db --reset    # DIQQAT: barcha jadvallarni o'chirib, qaytadan yaratadi
"""
import argparse
import asyncio
import logging

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import hash_password
from app.db import seed_data
from app.db.session import AsyncSessionLocal, engine
from app.models import (
    Base,
    Billboard,
    Car,
    CarCategory,
    FactCategory,
    FuelType,
    ProductType,
    Question,
    QuestionCategory,
    Region,
    RegionFact,
    RoadType,
    Route,
    ShopProduct,
    User,
    UserRole,
    Weather,
)

logger = logging.getLogger("init_db")


async def create_tables(reset: bool = False) -> None:
    async with engine.begin() as conn:
        if reset:
            logger.warning("Barcha jadvallar o'chirilmoqda...")
            await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Jadvallar tayyor: %s", ", ".join(sorted(Base.metadata.tables)))


async def seed_regions(session: AsyncSession) -> dict[str, Region]:
    existing = {r.code: r for r in (await session.scalars(select(Region))).all()}
    for data in seed_data.REGIONS:
        region = existing.get(data["code"])
        if region is None:
            region = Region(**data)
            session.add(region)
            existing[data["code"]] = region
        else:
            for key, value in data.items():
                setattr(region, key, value)
    await session.flush()

    # Async rejimda lazy-load qilmaslik uchun mavjud faktlarni bitta so'rov bilan olamiz
    known = set((await session.execute(select(RegionFact.region_id, RegionFact.title))).tuples().all())
    for code, facts in seed_data.REGION_FACTS.items():
        region = existing[code]
        for fact in facts:
            if (region.id, fact["title"]) not in known:
                session.add(RegionFact(
                    region_id=region.id,
                    category=FactCategory(fact["category"]),
                    title=fact["title"],
                    text=fact["text"],
                ))
    await session.flush()
    return existing


def _route_values(data: dict, regions: dict[str, Region]) -> dict:
    src, dst = regions[data["src"]], regions[data["dst"]]
    km = data["km"]
    pool = data["pool"]
    road = RoadType(data["road"])
    # eng ehtimolli ob-havo — standart qiymat
    default_weather = Weather(max(pool, key=pool.get))
    return dict(
        from_region_id=src.id,
        to_region_id=dst.id,
        name=f"{src.short_name} — {dst.short_name} ({data['highway']})",
        highway=data["highway"],
        distance_km=km,
        fare_per_seat=data["fare"],
        front_seat_extra=round(data["fare"] * 0.15 / 1000) * 1000,
        vip_multiplier=2.0,
        parcel_rate_per_kg=max(1_500, round(km * 8 / 500) * 500),
        road_type=road,
        weather=default_weather,
        weather_pool=pool,
        temperature_c=data["temp"],
        requires_winter_tires=data.get("winter", False),
        requires_ac=data.get("ac", False),
        has_mountain_pass="mountain" in data,
        pass_name=data.get("mountain"),
        difficulty=data["difficulty"],
        speed_limit=90 if road in (RoadType.DOVON, RoadType.TOG) else 100,
        radar_count=data["radars"],
        ypx_posts=data["ypx"],
        gas_stations=max(2, km // 150),
        teahouses=max(1, km // 200),
        billboard_slots=max(2, km // 120),
        traffic_density={1: 0.4, 2: 0.5, 3: 0.55, 4: 0.6, 5: 0.5}[data["difficulty"]],
        game_length_m=3_000 + km * 25,
        description=data["desc"],
        required_level=max(src.required_level, dst.required_level),
    )


async def seed_routes(session: AsyncSession, regions: dict[str, Region]) -> None:
    existing = {(r.from_region_id, r.to_region_id): r for r in (await session.scalars(select(Route))).all()}
    for data in seed_data.ROUTES:
        values = _route_values(data, regions)
        key = (values["from_region_id"], values["to_region_id"])
        route = existing.get(key)
        if route is None:
            session.add(Route(**values))
        else:
            for k, v in values.items():
                setattr(route, k, v)
    await session.flush()


async def seed_cars(session: AsyncSession) -> dict[str, Car]:
    existing = {c.slug: c for c in (await session.scalars(select(Car))).all()}
    for data in seed_data.CARS:
        values = dict(data)
        values["category"] = CarCategory(values["category"])
        values["fuel_type"] = FuelType(values["fuel_type"])
        car = existing.get(values["slug"])
        if car is None:
            car = Car(**values)
            session.add(car)
            existing[car.slug] = car
        else:
            for k, v in values.items():
                setattr(car, k, v)
    await session.flush()
    return existing


async def seed_questions(session: AsyncSession) -> None:
    known = set((await session.scalars(select(Question.text))).all())
    for data in seed_data.QUESTIONS:
        if data["text"] in known:
            continue
        session.add(Question(
            text=data["text"],
            options=data["options"],
            correct_index=data["correct_index"],
            explanation=data["explanation"],
            category=QuestionCategory(data["category"]),
            difficulty=data["difficulty"],
            knowledge_points=10 * data["difficulty"],
            fine_discount_pct=50 if data["difficulty"] == 1 else 70,
            rule_reference="O'zbekiston Respublikasi YHQ",
        ))
    await session.flush()


async def seed_billboards(session: AsyncSession) -> None:
    if await session.scalar(select(func.count(Billboard.id))):
        return
    for data in seed_data.BILLBOARDS:
        session.add(Billboard(**data))
    await session.flush()


async def seed_shop(session: AsyncSession, cars: dict[str, Car]) -> None:
    existing = {p.sku: p for p in (await session.scalars(select(ShopProduct))).all()}
    for data in seed_data.SHOP_PRODUCTS:
        values = dict(data)
        car_slug = values.pop("car_slug", None)
        values["car_id"] = cars[car_slug].id if car_slug else None
        values["product_type"] = ProductType(values["product_type"])
        product = existing.get(values["sku"])
        if product is None:
            session.add(ShopProduct(**values))
        else:
            for k, v in values.items():
                setattr(product, k, v)
    await session.flush()


async def seed_admin(session: AsyncSession) -> None:
    exists = await session.scalar(select(User).where(User.username == settings.FIRST_ADMIN_USERNAME))
    if exists:
        return
    session.add(User(
        username=settings.FIRST_ADMIN_USERNAME,
        password_hash=hash_password(settings.FIRST_ADMIN_PASSWORD),
        display_name="Bosh dispetcher",
        role=UserRole.ADMIN,
        balance=settings.STARTING_BALANCE,
    ))
    await session.flush()
    logger.info("Admin yaratildi: %s", settings.FIRST_ADMIN_USERNAME)


async def init_db(reset: bool = False) -> None:
    await create_tables(reset=reset)
    async with AsyncSessionLocal() as session:
        regions = await seed_regions(session)
        await seed_routes(session, regions)
        cars = await seed_cars(session)
        await seed_questions(session)
        await seed_billboards(session)
        await seed_shop(session, cars)
        await seed_admin(session)
        await session.commit()

        counts = {
            "hududlar": await session.scalar(select(func.count(Region.id))),
            "faktlar": await session.scalar(select(func.count(RegionFact.id))),
            "marshrutlar": await session.scalar(select(func.count(Route.id))),
            "mashinalar": await session.scalar(select(func.count(Car.id))),
            "YHQ savollari": await session.scalar(select(func.count(Question.id))),
            "bilbordlar": await session.scalar(select(func.count(Billboard.id))),
            "do'kon": await session.scalar(select(func.count(ShopProduct.id))),
        }
    logger.info("Seed yakunlandi: %s", counts)


def main() -> None:
    parser = argparse.ArgumentParser(description="Bazani yaratish va to'ldirish")
    parser.add_argument("--reset", action="store_true", help="Barcha jadvallarni o'chirib qayta yaratish")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(message)s")

    async def _run() -> None:
        try:
            await init_db(reset=args.reset)
        finally:
            await engine.dispose()

    asyncio.run(_run())


if __name__ == "__main__":
    main()
