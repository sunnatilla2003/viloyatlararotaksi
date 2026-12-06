"""
Avtorizatsiya: ro'yxatdan o'tish, kirish, mehmon rejimi va profil.
"""
import secrets

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.core.config import settings
from app.core.deps import DB, CurrentUser
from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import utcnow
from app.models import User
from app.schemas.requests import GuestIn, LoginIn, ProfileIn, RegisterIn, UpgradeIn
from app.services.economy import ensure_player_setup
from app.services.serializers import user_dict

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_response(user: User) -> dict:
    return {"access_token": create_access_token(user.id, {"role": user.role.value}),
            "token_type": "bearer", "user": user_dict(user)}


async def _username_taken(db, username: str) -> bool:
    return bool(await db.scalar(select(User.id).where(User.username.ilike(username))))


@router.post("/register")
async def register(data: RegisterIn, db: DB):
    if await _username_taken(db, data.username):
        raise HTTPException(409, "Bu login band")
    user = User(username=data.username, password_hash=hash_password(data.password),
                display_name=data.display_name.strip(), balance=settings.STARTING_BALANCE,
                last_login_at=utcnow(), cars=[], licenses=[])
    db.add(user)
    await ensure_player_setup(db, user)
    await db.commit()
    return _token_response(user)


@router.post("/login")
async def login(data: LoginIn, db: DB):
    user = await db.scalar(select(User).where(User.username.ilike(data.username.strip())))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Login yoki parol noto'g'ri")
    if user.is_banned:
        raise HTTPException(403, "Akkaunt bloklangan")
    user.last_login_at = utcnow()
    await ensure_player_setup(db, user)
    await db.commit()
    return _token_response(user)


@router.post("/guest")
async def guest(data: GuestIn, db: DB):
    """Mehmon sifatida o'ynash: qurilma ID si bo'yicha akkaunt yaratiladi yoki qaytariladi."""
    user = await db.scalar(select(User).where(User.guest_device_id == data.device_id))
    if user is None:
        user = User(username=f"mehmon_{secrets.token_hex(4)}", is_guest=True, guest_device_id=data.device_id,
                    display_name="Mehmon haydovchi", balance=settings.GUEST_STARTING_BALANCE,
                    cars=[], licenses=[])
        db.add(user)
    if user.is_banned:
        raise HTTPException(403, "Akkaunt bloklangan")
    user.last_login_at = utcnow()
    await ensure_player_setup(db, user)
    await db.commit()
    return _token_response(user)


@router.post("/upgrade")
async def upgrade_guest(data: UpgradeIn, user: CurrentUser, db: DB):
    """Mehmon akkauntini login/parol bilan saqlash (progress yo'qolmaydi)."""
    if not user.is_guest:
        raise HTTPException(400, "Akkaunt allaqachon saqlangan")
    if await _username_taken(db, data.username):
        raise HTTPException(409, "Bu login band")
    user.username = data.username
    user.password_hash = hash_password(data.password)
    user.is_guest = False
    user.guest_device_id = None
    if data.display_name:
        user.display_name = data.display_name.strip()
    await db.commit()
    return _token_response(user)


@router.get("/me")
async def me(user: CurrentUser):
    return user_dict(user)


@router.patch("/me")
async def update_profile(data: ProfileIn, user: CurrentUser, db: DB):
    if data.display_name:
        user.display_name = data.display_name.strip()
    if data.avatar:
        user.avatar = data.avatar
    if data.settings is not None:
        allowed = {"sound", "music", "controls", "vibration"}
        user.settings_json = {**user.settings_json, **{k: v for k, v in data.settings.items() if k in allowed}}
    await db.commit()
    return user_dict(user)
