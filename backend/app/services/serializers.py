"""
Modellarni JSON uchun dict ko'rinishiga keltirish.
"""
from app.models import (
    Billboard,
    Car,
    Leaderboard,
    Loan,
    Region,
    Route,
    ShopProduct,
    TripLog,
    User,
    UserCar,
)


def _iso(value):
    return value.isoformat() if value else None


def user_dict(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "avatar": user.avatar,
        "is_guest": user.is_guest,
        "is_admin": user.is_admin,
        "balance": user.balance,
        "diamonds": user.diamonds,
        "level": user.level,
        "xp": user.xp,
        "xp_next": User.xp_for_level(user.level),
        "knowledge_points": user.knowledge_points,
        "rating": user.rating,
        "energy": user.energy,
        "current_region_id": user.current_region_id,
        "current_region": region_brief(user.current_region) if user.current_region else None,
        "vip": user.vip_active,
        "vip_until": _iso(user.vip_until),
        "stats": {
            "total_trips": user.total_trips,
            "clean_trips": user.clean_trips,
            "clean_streak": user.clean_streak,
            "best_clean_streak": user.best_clean_streak,
            "total_km": user.total_km,
            "total_passengers": user.total_passengers,
            "total_parcels": user.total_parcels,
            "violations": user.violations_count,
            "fines_paid": user.fines_paid,
            "total_earned": user.total_earned,
            "passive_income_total": user.passive_income_total,
            "quiz_correct": user.quiz_correct,
            "quiz_total": user.quiz_total,
        },
        "unlocked_region_ids": sorted(user.unlocked_region_ids),
        "has_car": bool(user.cars),
        "active_car": user_car_dict(user.active_car) if user.active_car else None,
        "settings": user.settings_json,
    }


def region_brief(region: Region) -> dict:
    return {"id": region.id, "code": region.code, "short_name": region.short_name,
            "center_city": region.center_city, "pitak_name": region.pitak_name, "color": region.color}


def region_dict(region: Region, unlocked: bool | None = None) -> dict:
    data = {
        "id": region.id,
        "code": region.code,
        "name": region.name,
        "short_name": region.short_name,
        "center_city": region.center_city,
        "pitak_name": region.pitak_name,
        "plate_code": region.plate_code,
        "map_x": region.map_x,
        "map_y": region.map_y,
        "license_price": region.license_price,
        "required_level": region.required_level,
        "is_starting": region.is_starting,
        "specialty_food": region.specialty_food,
        "specialty_food_energy": region.specialty_food_energy,
        "specialty_food_price": region.specialty_food_price,
        "parcel_goods": region.parcel_goods,
        "greeting": region.greeting,
        "color": region.color,
    }
    if unlocked is not None:
        data["unlocked"] = unlocked
    return data


def route_dict(route: Route, reverse: bool = False) -> dict:
    src, dst = (route.to_region, route.from_region) if reverse else (route.from_region, route.to_region)
    return {
        "id": route.id,
        "reverse": reverse,
        "name": f"{src.short_name} — {dst.short_name} ({route.highway})",
        "highway": route.highway,
        "from_region": region_brief(src),
        "to_region": region_brief(dst),
        "distance_km": route.distance_km,
        "fare_per_seat": route.fare_per_seat,
        "front_seat_extra": route.front_seat_extra,
        "vip_multiplier": route.vip_multiplier,
        "parcel_rate_per_kg": route.parcel_rate_per_kg,
        "road_type": route.road_type.value,
        "weather_pool": route.weather_pool,
        "temperature_c": route.temperature_c,
        "requires_winter_tires": route.requires_winter_tires,
        "requires_ac": route.requires_ac,
        "has_mountain_pass": route.has_mountain_pass,
        "pass_name": route.pass_name,
        "difficulty": route.difficulty,
        "speed_limit": route.speed_limit,
        "radar_count": route.radar_count,
        "ypx_posts": route.ypx_posts,
        "gas_stations": route.gas_stations,
        "teahouses": route.teahouses,
        "game_length_m": route.game_length_m,
        "description": route.description,
        "required_level": route.required_level,
    }


def car_dict(car: Car) -> dict:
    return {
        "id": car.id,
        "slug": car.slug,
        "name": car.name,
        "brand": car.brand,
        "description": car.description,
        "category": car.category.value,
        "fuel_type": car.fuel_type.value,
        "fuel_unit": car.fuel_unit,
        "fuel_unit_price": car.fuel_unit_price,
        "max_speed": car.max_speed,
        "acceleration": car.acceleration,
        "handling": car.handling,
        "braking": car.braking,
        "durability": car.durability,
        "seats": car.seats,
        "trunk_volume": car.trunk_volume,
        "max_parcel_kg": car.max_parcel_kg,
        "fuel_capacity": car.fuel_capacity,
        "fuel_consumption": car.fuel_consumption,
        "range_km": car.range_km(),
        "has_ac": car.has_ac,
        "price": car.price,
        "diamond_price": car.diamond_price,
        "fare_multiplier": car.fare_multiplier,
        "daily_rent_income": car.daily_rent_income,
        "maintenance_cost": car.maintenance_cost,
        "leasable": car.leasable,
        "required_level": car.required_level,
        "sprite_key": car.sprite_key,
        "default_color": car.default_color,
        "width_px": car.width_px,
        "length_px": car.length_px,
        "is_starter": car.is_starter,
        "is_exclusive": car.is_exclusive,
        "vip_only": car.vip_only,
    }


def user_car_dict(uc: UserCar) -> dict:
    return {
        "id": uc.id,
        "car": car_dict(uc.car),
        "plate_number": uc.plate_number,
        "color": uc.color,
        "nickname": uc.nickname,
        "fuel_level": uc.fuel_level,
        "condition": uc.condition,
        "mileage_km": uc.mileage_km,
        "km_since_oil_change": uc.km_since_oil_change,
        "oil_health": uc.oil_health,
        "needs_oil_change": uc.needs_oil_change,
        "has_winter_tires": uc.has_winter_tires,
        "ac_working": uc.ac_working,
        "engine_upgrade": uc.engine_upgrade,
        "has_roof_rack": uc.has_roof_rack,
        "has_tinted_windows": uc.has_tinted_windows,
        "has_dvr": uc.has_dvr,
        "effective_max_speed": uc.effective_max_speed,
        "parcel_capacity_kg": uc.parcel_capacity_kg,
        "is_active": uc.is_active,
        "is_leased": uc.is_leased,
        "purchase_price": uc.purchase_price,
        "hired_driver_name": uc.hired_driver_name,
        "hired_driver_skill": uc.hired_driver_skill,
        "hired_driver_salary_pct": uc.hired_driver_salary_pct,
        "daily_passive_income": uc.daily_passive_income(),
        "total_passive_income": uc.total_passive_income,
    }


def loan_dict(loan: Loan) -> dict:
    return {
        "id": loan.id,
        "user_car_id": loan.user_car_id,
        "bank_name": loan.bank_name,
        "principal": loan.principal,
        "down_payment": loan.down_payment,
        "interest_pct": loan.interest_pct,
        "total_due": loan.total_due,
        "paid_amount": loan.paid_amount,
        "remaining": loan.remaining,
        "progress_pct": loan.progress_pct,
        "deduction_pct": loan.deduction_pct,
        "trips_paid": loan.trips_paid,
        "status": loan.status.value,
    }


def trip_dict(trip: TripLog) -> dict:
    return {
        "id": trip.id,
        "route_id": trip.route_id,
        "route_name": trip.route.name if trip.route else None,
        "status": trip.status.value,
        "weather": trip.weather.value,
        "passengers": trip.passengers,
        "parcel_kg": trip.parcel_kg,
        "distance_km": trip.distance_km,
        "duration_sec": trip.duration_sec,
        "income_passengers": trip.income_passengers,
        "income_parcels": trip.income_parcels,
        "tips": trip.tips,
        "fuel_cost": trip.fuel_cost,
        "fines": trip.fines,
        "loan_deduction": trip.loan_deduction,
        "net_income": trip.net_income,
        "violations": trip.violations,
        "radar_hits": trip.radar_hits,
        "collisions": trip.collisions,
        "quiz_correct": trip.quiz_correct,
        "quiz_total": trip.quiz_total,
        "rating_given": trip.rating_given,
        "xp_gained": trip.xp_gained,
        "started_at": _iso(trip.started_at),
        "finished_at": _iso(trip.finished_at),
    }


def leaderboard_dict(entry: Leaderboard, rank: int) -> dict:
    return {
        "rank": rank,
        "user_id": entry.user_id,
        "display_name": entry.user.display_name,
        "avatar": entry.user.avatar,
        "level": entry.user.level,
        "title": entry.title,
        "score": entry.score,
        "regions_visited": entry.regions_visited,
        "trips": entry.trips,
        "clean_trips": entry.clean_trips,
        "distance_km": entry.distance_km,
        "earned": entry.earned,
        "avg_rating": entry.avg_rating,
    }


def product_dict(p: ShopProduct) -> dict:
    return {
        "id": p.id,
        "sku": p.sku,
        "title": p.title,
        "description": p.description,
        "product_type": p.product_type.value,
        "price_uzs": p.price_uzs,
        "diamonds": p.diamonds,
        "coins": p.coins,
        "vip_days": p.vip_days,
        "car": car_dict(p.car) if p.car else None,
        "badge": p.badge,
    }


def billboard_dict(b: Billboard) -> dict:
    return {
        "id": b.id,
        "title": b.title,
        "text": b.text,
        "advertiser": b.advertiser,
        "bg_color": b.bg_color,
        "text_color": b.text_color,
        "target_url": b.target_url,
        "priority": b.priority,
        "is_active": b.is_active,
        "impressions": b.impressions,
        "clicks": b.clicks,
        "ctr": b.ctr,
    }
