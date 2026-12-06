"""
O'yin: xarita (hududlar, litsenziyalar), pitak (marshrutlar), reyslar va choyxona.
"""
from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.core.deps import DB, CurrentUser
from app.models import Region, TripLog, UserRegionLicense
from app.schemas.requests import TripFinishIn, TripStartIn
from app.services import economy
from app.services.serializers import region_dict, route_dict, trip_dict, user_dict

router = APIRouter(prefix="/game", tags=["game"])


@router.get("/regions")
async def regions(user: CurrentUser, db: DB):
    rows = (await db.scalars(select(Region).where(Region.is_active).order_by(Region.sort_order))).all()
    unlocked = user.unlocked_region_ids
    return [region_dict(r, r.id in unlocked) for r in rows]


@router.get("/regions/{region_id}")
async def region_detail(region_id: int, user: CurrentUser, db: DB):
    region = await db.get(Region, region_id)
    if region is None:
        raise HTTPException(404, "Hudud topilmadi")
    data = region_dict(region, region.id in user.unlocked_region_ids)
    data["facts"] = [{"title": f.title, "text": f.text, "category": f.category.value}
                     for f in region.facts if f.is_active]
    return data


@router.post("/regions/{region_id}/unlock")
async def unlock_region(region_id: int, user: CurrentUser, db: DB):
    region = await db.get(Region, region_id)
    if region is None or not region.is_active:
        raise HTTPException(404, "Hudud topilmadi")
    if region.id in user.unlocked_region_ids:
        raise HTTPException(400, "Litsenziya allaqachon bor")
    if user.level < region.required_level:
        raise HTTPException(400, f"{region.short_name} litsenziyasi {region.required_level}-darajadan ochiladi")
    if user.balance < region.license_price:
        raise HTTPException(400, "Mablag' yetarli emas")
    user.balance -= region.license_price
    user.total_spent += region.license_price
    user.licenses.append(UserRegionLicense(region_id=region.id, region=region, price_paid=region.license_price))
    await db.commit()
    return {"ok": True, "user": user_dict(user)}


@router.get("/routes")
async def routes(user: CurrentUser, db: DB):
    """Joriy hudud (pitak)dan chiquvchi marshrutlar."""
    if user.current_region_id is None:
        await economy.ensure_player_setup(db, user)
        await db.commit()
    unlocked = user.unlocked_region_ids
    result = []
    for route, reverse in await economy.routes_from(db, user.current_region_id):
        data = route_dict(route, reverse)
        data["unlocked"] = data["to_region"]["id"] in unlocked
        data["level_ok"] = user.level >= route.required_level
        result.append(data)
    return result


@router.post("/trips/start")
async def start_trip(data: TripStartIn, user: CurrentUser, db: DB):
    result = await economy.start_trip(db, user, route_id=data.route_id, reverse=data.reverse,
                                      passengers=data.passengers, front_seat=data.front_seat,
                                      parcel_kg=data.parcel_kg, vip=data.vip)
    await db.commit()
    return result


@router.post("/trips/{trip_id}/finish")
async def finish_trip(trip_id: int, data: TripFinishIn, user: CurrentUser, db: DB):
    result = await economy.finish_trip(db, user, trip_id, data)
    result["user"] = user_dict(user)
    return result


@router.get("/trips")
async def my_trips(user: CurrentUser, db: DB, limit: int = 20):
    rows = (await db.scalars(select(TripLog).where(TripLog.user_id == user.id)
                             .order_by(TripLog.id.desc()).limit(min(limit, 100)))).all()
    return [trip_dict(t) for t in rows]


@router.post("/rest")
async def rest(user: CurrentUser, db: DB):
    """Choyxonada dam olish: hududning maxsus taomi energiyani tiklaydi."""
    region = user.current_region
    if region is None:
        raise HTTPException(400, "Hudud aniqlanmadi")
    if user.energy >= 100:
        raise HTTPException(400, "Haydovchi tetik — dam olish shart emas")
    if user.balance < region.specialty_food_price:
        raise HTTPException(400, "Mablag' yetarli emas")
    user.balance -= region.specialty_food_price
    user.total_spent += region.specialty_food_price
    user.energy = min(100, user.energy + region.specialty_food_energy + 20)
    await db.commit()
    return {"ok": True, "food": region.specialty_food, "user": user_dict(user)}
