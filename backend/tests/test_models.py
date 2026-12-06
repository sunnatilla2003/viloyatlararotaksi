"""
Modellar va seed ma'lumotlari uchun testlar (xotiradagi SQLite).
Ishga tushirish: backend/ papkasidan  ->  pytest -q
"""
import pytest
import pytest_asyncio
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db import init_db as seeder
from app.models import (
    Base,
    Car,
    Leaderboard,
    LeaderboardPeriod,
    Loan,
    LoanStatus,
    Question,
    Region,
    Route,
    User,
    UserCar,
    UserRegionLicense,
    normalize_plate,
    period_key_for,
    plate_price,
)


@pytest_asyncio.fixture
async def session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")

    @event.listens_for(engine.sync_engine, "connect")
    def _fk(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    async with maker() as s:
        regions = await seeder.seed_regions(s)
        await seeder.seed_routes(s, regions)
        cars = await seeder.seed_cars(s)
        await seeder.seed_questions(s)
        await seeder.seed_billboards(s)
        await seeder.seed_shop(s, cars)
        await s.commit()
        yield s
    await engine.dispose()


async def test_seed_counts(session):
    regions = (await session.scalars(select(Region))).all()
    assert len(regions) == 13
    assert {r.code for r in regions if r.is_starting} == {"toshkent", "jizzax"}
    assert all(len(r.facts) >= 1 for r in regions)
    assert len((await session.scalars(select(Car).where(Car.is_starter))).all()) == 2


async def test_route_conditions(session):
    routes = (await session.scalars(select(Route))).all()
    vodiy = [r for r in routes if r.to_region.code in {"fargona", "andijon", "namangan"}
             and r.from_region.code == "toshkent"]
    assert vodiy and all(r.requires_winter_tires and r.pass_name == "Qamchiq dovoni" for r in vodiy)
    chol = [r for r in routes if r.from_region.code == "toshkent"
            and r.to_region.code in {"buxoro", "navoiy", "xorazm", "qoraqalpogiston"}]
    assert len(chol) == 4 and all(r.requires_ac and r.temperature_c >= 42 for r in chol)
    samarqand = next(r for r in routes if r.name.startswith("Toshkent — Samarqand"))
    assert samarqand.base_income(4, front_seat_taken=True) == 4 * 150_000 + samarqand.front_seat_extra


async def test_user_car_and_license_flow(session):
    nexia = await session.scalar(select(Car).where(Car.slug == "nexia1"))
    toshkent = await session.scalar(select(Region).where(Region.code == "toshkent"))
    user = User(username="usta_aka", display_name="Usta aka", balance=500_000, current_region_id=toshkent.id)
    session.add(user)
    await session.flush()
    session.add_all([
        UserCar(user_id=user.id, car_id=nexia.id, plate_number=normalize_plate("01a123bc"),
                fuel_level=nexia.fuel_capacity, is_active=True),
        UserRegionLicense(user_id=user.id, region_id=toshkent.id),
    ])
    await session.commit()

    loaded = await session.scalar(select(User).where(User.username == "usta_aka"))
    await session.refresh(loaded, ["cars", "licenses"])
    car = loaded.active_car
    assert car.plate_number == "01 A 123 BC"
    assert loaded.unlocked_region_ids == {toshkent.id}

    car.drive(distance_km=300, fuel_used=nexia.fuel_needed(300), wear=2.5)
    assert car.fuel_level == 0.0  # 300 km uchun 24 m3 kerak, ballonda 16 m3 - yo'lda zapravka shart
    assert car.mileage_km == 300 and car.condition == 97.5
    assert nexia.range_km() == 200

    car.hired_driver_name, car.hired_driver_skill, car.hired_driver_salary_pct = "Botir aka", 3, 30
    assert car.daily_passive_income() == int(200_000 * 1.1 * 0.7)


async def test_user_progression():
    user = User(username="x", display_name="x", xp=0, level=1, rating=5.0, rating_votes=0,
                total_trips=0, clean_trips=0, clean_streak=0, best_clean_streak=0,
                total_km=0.0, total_passengers=0, total_parcels=0)
    assert user.add_xp(2600) == 2 and user.level == 3 and user.xp == 100
    user.add_rating(3)
    assert user.rating == 3.0
    user.register_trip(km=300, passengers=4, parcels=1, clean=True)
    user.register_trip(km=200, passengers=2, parcels=0, clean=False)
    assert (user.total_trips, user.clean_trips, user.clean_streak, user.best_clean_streak) == (2, 1, 0, 1)


def test_plates():
    assert normalize_plate("25 a 777 aa") == "25 A 777 AA"
    assert plate_price("25 A 777 AA") > plate_price("01 B 482 KC")
    with pytest.raises(ValueError):
        normalize_plate("ABC 123")


def test_loan_repayment():
    loan = Loan(principal=10_000_000, interest_pct=20, total_due=Loan.calculate_total(10_000_000, 20),
                paid_amount=0, deduction_pct=30, trips_paid=0, status=LoanStatus.ACTIVE)
    assert loan.total_due == 12_000_000
    assert loan.apply_trip_income(1_000_000) == 300_000
    assert loan.pay_manual(50_000_000) == 11_700_000
    assert loan.status == LoanStatus.PAID and loan.remaining == 0


async def test_question_validation(session):
    q = await session.scalar(select(Question).limit(1))
    assert q.check(q.correct_index)
    assert "correct_index" not in q.public_dict()
    with pytest.raises(ValueError):
        Question(text="?", options=["faqat bitta"], correct_index=0)


def test_leaderboard_score():
    entry = Leaderboard(period=LeaderboardPeriod.ALL_TIME, period_key="all", visited_region_codes="",
                        regions_visited=0, trips=0, clean_trips=0, violations=0, distance_km=0.0,
                        passengers=0, earned=0, knowledge_points=0, avg_rating=5.0)
    entry.add_trip(region_code="samarqand", km=300, passengers=4, earned=600_000,
                   clean=True, violations=0, knowledge=10, rating=5.0)
    assert entry.regions_visited == 1
    assert entry.score == 500 + 50 + 80 + 300 + 60 + 50 + 1000
    assert period_key_for(LeaderboardPeriod.WEEKLY).count("-W") == 1
