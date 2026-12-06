"""
Admin panel API: statistika, foydalanuvchilar, bilbordlar, YHQ savollari.
"""
from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from app.core.deps import DB, AdminUser
from app.models import (
    Billboard,
    Car,
    Payment,
    PaymentStatus,
    Question,
    QuestionCategory,
    TripLog,
    TripStatus,
    User,
    UserRole,
)
from app.schemas.requests import AdminUserPatch, BillboardIn, QuestionIn
from app.services.serializers import billboard_dict, car_dict

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats")
async def stats(_: AdminUser, db: DB):
    async def count(model, *where):
        return await db.scalar(select(func.count(model.id)).where(*where)) or 0

    return {
        "users": await count(User),
        "guests": await count(User, User.is_guest),
        "banned": await count(User, User.is_banned),
        "trips_completed": await count(TripLog, TripLog.status == TripStatus.COMPLETED),
        "trips_failed": await count(TripLog, TripLog.status == TripStatus.FAILED),
        "total_km": round(await db.scalar(select(func.coalesce(func.sum(TripLog.distance_km), 0))) or 0, 1),
        "payments_paid": await count(Payment, Payment.status == PaymentStatus.PAID),
        "revenue_uzs": await db.scalar(select(func.coalesce(func.sum(Payment.amount_uzs), 0))
                                       .where(Payment.status == PaymentStatus.PAID)) or 0,
        "questions": await count(Question),
        "billboards": await count(Billboard),
        "cars": await count(Car),
    }


@router.get("/users")
async def users(_: AdminUser, db: DB, q: str | None = None, limit: int = 50, offset: int = 0):
    query = select(User).order_by(User.id.desc())
    if q:
        query = query.where(User.username.ilike(f"%{q}%") | User.display_name.ilike(f"%{q}%"))
    rows = (await db.scalars(query.limit(min(limit, 200)).offset(max(offset, 0)))).unique().all()
    return [{
        "id": u.id, "username": u.username, "display_name": u.display_name, "role": u.role.value,
        "is_guest": u.is_guest, "is_banned": u.is_banned, "level": u.level, "balance": u.balance,
        "diamonds": u.diamonds, "total_trips": u.total_trips, "rating": u.rating,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    } for u in rows]


@router.patch("/users/{user_id}")
async def patch_user(user_id: int, data: AdminUserPatch, admin: AdminUser, db: DB):
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Foydalanuvchi topilmadi")
    if user.id == admin.id and (data.is_banned or data.role == "player"):
        raise HTTPException(400, "O'zingizni bloklay yoki adminlikdan chiqara olmaysiz")
    if data.is_banned is not None:
        user.is_banned = data.is_banned
    if data.balance_delta:
        user.balance += data.balance_delta
    if data.diamonds_delta:
        user.diamonds = max(0, user.diamonds + data.diamonds_delta)
    if data.role:
        user.role = UserRole(data.role)
    await db.commit()
    return {"ok": True}


# --- Bilbordlar ---
@router.get("/billboards")
async def billboards(_: AdminUser, db: DB):
    rows = (await db.scalars(select(Billboard).order_by(Billboard.priority.desc(), Billboard.id))).all()
    return [billboard_dict(b) for b in rows]


@router.post("/billboards")
async def create_billboard(data: BillboardIn, _: AdminUser, db: DB):
    b = Billboard(**data.model_dump())
    db.add(b)
    await db.commit()
    return billboard_dict(b)


@router.put("/billboards/{bid}")
async def update_billboard(bid: int, data: BillboardIn, _: AdminUser, db: DB):
    b = await db.get(Billboard, bid)
    if b is None:
        raise HTTPException(404, "Topilmadi")
    for k, v in data.model_dump().items():
        setattr(b, k, v)
    await db.commit()
    return billboard_dict(b)


@router.delete("/billboards/{bid}")
async def delete_billboard(bid: int, _: AdminUser, db: DB):
    b = await db.get(Billboard, bid)
    if b is None:
        raise HTTPException(404, "Topilmadi")
    await db.delete(b)
    await db.commit()
    return {"ok": True}


# --- YHQ savollari ---
@router.get("/questions")
async def questions(_: AdminUser, db: DB):
    rows = (await db.scalars(select(Question).order_by(Question.id))).all()
    return [{"id": q.id, "text": q.text, "options": q.options, "correct_index": q.correct_index,
             "explanation": q.explanation, "category": q.category.value, "difficulty": q.difficulty,
             "times_shown": q.times_shown, "success_rate": q.success_rate, "is_active": q.is_active}
            for q in rows]


@router.post("/questions")
async def create_question(data: QuestionIn, _: AdminUser, db: DB):
    if data.correct_index >= len(data.options):
        raise HTTPException(400, "correct_index variantlar sonidan katta")
    try:
        category = QuestionCategory(data.category)
    except ValueError:
        raise HTTPException(400, "Noma'lum kategoriya") from None
    q = Question(text=data.text, options=data.options, correct_index=data.correct_index,
                 explanation=data.explanation, category=category, difficulty=data.difficulty,
                 knowledge_points=10 * data.difficulty)
    db.add(q)
    await db.commit()
    return {"ok": True, "id": q.id}


@router.post("/questions/{qid}/toggle")
async def toggle_question(qid: int, _: AdminUser, db: DB):
    q = await db.get(Question, qid)
    if q is None:
        raise HTTPException(404, "Topilmadi")
    q.is_active = not q.is_active
    await db.commit()
    return {"ok": True, "is_active": q.is_active}


@router.get("/cars")
async def cars(_: AdminUser, db: DB):
    rows = (await db.scalars(select(Car).order_by(Car.sort_order))).all()
    return [{**car_dict(c), "is_active": c.is_active} for c in rows]


@router.post("/cars/{car_id}/toggle")
async def toggle_car(car_id: int, _: AdminUser, db: DB):
    c = await db.get(Car, car_id)
    if c is None:
        raise HTTPException(404, "Topilmadi")
    c.is_active = not c.is_active
    await db.commit()
    return {"ok": True, "is_active": c.is_active}
