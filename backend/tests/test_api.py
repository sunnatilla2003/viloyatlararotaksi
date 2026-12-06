"""
API oqimi testlari: mehmon → boshlang'ich mashina → reys → viktorina → yakun → reyting.
Xotiradagi SQLite ishlatiladi (get_db almashtiriladi).
"""
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.db import init_db as seeder
from app.db.session import get_db
from app.main import app
from app.models import Base


@pytest_asyncio.fixture
async def client():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", poolclass=StaticPool,
                                 connect_args={"check_same_thread": False})

    @event.listens_for(engine.sync_engine, "connect")
    def _fk(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
    async with maker() as s:
        regions = await seeder.seed_regions(s)
        await seeder.seed_routes(s, regions)
        cars = await seeder.seed_cars(s)
        await seeder.seed_questions(s)
        await seeder.seed_billboards(s)
        await seeder.seed_shop(s, cars)
        await seeder.seed_admin(s)
        await s.commit()

    async def _get_db():
        async with maker() as session:
            yield session

    app.dependency_overrides[get_db] = _get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
    await engine.dispose()


async def _guest(client, device="device-12345678"):
    r = await client.post("/api/auth/guest", json={"device_id": device})
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, r.json()["user"]


async def test_full_trip_flow(client):
    h, user = await _guest(client)
    assert user["is_guest"] and user["current_region"]["code"] == "toshkent"
    assert len(user["unlocked_region_ids"]) == 2  # Toshkent + Jizzax

    catalog = (await client.get("/api/garage/catalog", headers=h)).json()
    nexia = next(c for c in catalog if c["slug"] == "nexia1")
    r = await client.post("/api/garage/starter", json={"car_id": nexia["id"]}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["user"]["active_car"]["car"]["slug"] == "nexia1"

    routes = (await client.get("/api/game/routes", headers=h)).json()
    to_jizzax = next(r for r in routes if r["to_region"]["short_name"] == "Jizzax")
    assert to_jizzax["unlocked"]
    locked = next(r for r in routes if r["to_region"]["short_name"] == "Samarqand")
    r = await client.post("/api/game/trips/start", headers=h,
                          json={"route_id": locked["id"], "passengers": 2})
    assert r.status_code == 400  # litsenziya yo'q

    r = await client.post("/api/game/trips/start", headers=h, json={
        "route_id": to_jizzax["id"], "reverse": to_jizzax["reverse"], "passengers": 4,
        "front_seat": True, "parcel_kg": 20})
    assert r.status_code == 200, r.text
    trip = r.json()
    assert len(trip["passengers"]) == 4 and trip["objects"]["radars"]

    q = (await client.get("/api/quiz/random", headers=h)).json()
    a = await client.post(f"/api/quiz/{q['id']}/answer", headers=h, json={"answer_index": 0, "trip_id": trip["trip_id"]})
    assert a.status_code == 200 and "explanation" in a.json()

    length = trip["game_length_m"]
    # juda tez yakun — rad etiladi
    bad = await client.post(f"/api/game/trips/{trip['trip_id']}/finish", headers=h, json={
        "completed": True, "duration_sec": 5, "distance_m": length, "max_speed": 120})
    assert bad.status_code == 400

    r = await client.post("/api/game/trips/start", headers=h, json={
        "route_id": to_jizzax["id"], "reverse": to_jizzax["reverse"], "passengers": 4, "parcel_kg": 20})
    trip = r.json()
    r = await client.post(f"/api/game/trips/{trip['trip_id']}/finish", headers=h, json={
        "completed": True, "duration_sec": 600, "distance_m": length, "max_speed": 95,
        "refuel_units": 8})
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["completed"] and res["income_passengers"] == 4 * 100_000
    assert res["clean"] and res["tips"] > 0 and res["fact"] is not None
    assert res["user"]["current_region"]["code"] == "jizzax"
    assert res["user"]["stats"]["total_trips"] == 1

    lb = (await client.get("/api/leaderboard?period=weekly", headers=h)).json()
    assert lb["me"]["rank"] == 1 and lb["top"][0]["trips"] == 1

    # Jizzaxdan Toshkentga qaytish mavjud, Sirdaryodan esa teskari yo'nalish orqali
    routes = (await client.get("/api/game/routes", headers=h)).json()
    back = next(r for r in routes if r["to_region"]["short_name"] == "Toshkent")

    # Bekatdan yo'lovchi olish: 2 yo'lovchi bilan chiqib, bekatdan qo'shimcha olamiz
    r = await client.post("/api/game/trips/start", headers=h, json={
        "route_id": back["id"], "reverse": back["reverse"], "passengers": 2})
    trip = r.json()
    stops = trip["objects"]["bus_stops"]
    assert len(stops) >= 2 and all(1 <= s["waiting"] <= 3 for s in stops)
    r = await client.post(f"/api/game/trips/{trip['trip_id']}/finish", headers=h, json={
        "completed": True, "duration_sec": 900, "distance_m": trip["game_length_m"], "max_speed": 90,
        "refuel_units": 8,
        "pickups": [{"stop": 0, "count": 8}, {"stop": 0, "count": 1}, {"stop": 19, "count": 1}]})
    assert r.status_code == 200, r.text
    res = r.json()
    # bekatda nechta kutgan bo'lsa, shuncha (8 emas), takror va yo'q bekat hisoblanmaydi
    assert res["picked_up"] == min(stops[0]["waiting"], 2)
    assert res["pickup_income"] > 0
    assert res["income_passengers"] > 2 * 100_000


async def test_register_login_and_garage(client):
    r = await client.post("/api/auth/register", json={"username": "usta_aka", "password": "parol123",
                                                      "display_name": "Usta aka"})
    assert r.status_code == 200, r.text
    r = await client.post("/api/auth/login", json={"username": "usta_aka", "password": "parol123"})
    assert r.status_code == 200
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    catalog = (await client.get("/api/garage/catalog", headers=h)).json()
    matiz = next(c for c in catalog if c["slug"] == "matiz")
    await client.post("/api/garage/starter", json={"car_id": matiz["id"]}, headers=h)
    garage = (await client.get("/api/garage", headers=h)).json()
    uc = garage["cars"][0]
    r = await client.post(f"/api/garage/{uc['id']}/upgrade", json={"item": "winter_tires"}, headers=h)
    assert r.status_code == 200 and r.json()["user_car"]["has_winter_tires"]
    r = await client.post("/api/garage/buy", json={"car_id": matiz["id"] + 1, "lease": True}, headers=h)
    assert r.status_code == 400  # boshlang'ich to'lovga (20%) pul yetmaydi
    ra = await client.post("/api/auth/login", json={"username": "admin", "password": "Admin12345!"})
    ha = {"Authorization": f"Bearer {ra.json()['access_token']}"}
    me = (await client.get("/api/auth/me", headers=h)).json()
    await client.patch(f"/api/admin/users/{me['id']}", json={"balance_delta": 2_000_000}, headers=ha)
    r = await client.post("/api/garage/buy", json={"car_id": matiz["id"] + 1, "lease": True}, headers=h)
    assert r.status_code == 200, r.text
    garage = (await client.get("/api/garage", headers=h)).json()
    assert len(garage["cars"]) == 2 and garage["loans"][0]["status"] == "active"
    r = await client.post(f"/api/garage/loans/{garage['loans'][0]['id']}/pay", json={"amount": 100_000}, headers=h)
    assert r.status_code == 200


async def test_admin_access(client):
    h, _ = await _guest(client, "device-abcdefgh")
    assert (await client.get("/api/admin/stats", headers=h)).status_code == 403
    r = await client.post("/api/auth/login", json={"username": "admin", "password": "Admin12345!"})
    ha = {"Authorization": f"Bearer {r.json()['access_token']}"}
    stats = (await client.get("/api/admin/stats", headers=ha)).json()
    assert stats["users"] == 2
