"""
Kiruvchi so'rovlar uchun Pydantic sxemalar.
(Javoblar `app.services.serializers` dagi funksiyalar orqali dict sifatida qaytariladi.)
"""
import re

from pydantic import BaseModel, Field, field_validator

USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,32}$")


def _check_username(value: str) -> str:
    value = value.strip()
    if not USERNAME_RE.fullmatch(value):
        raise ValueError("Login 3–32 belgi: lotin harflari, raqam va _")
    if value.lower().startswith("mehmon_"):
        raise ValueError("'mehmon_' bilan boshlanadigan login band")
    return value


# --- Auth ---
class RegisterIn(BaseModel):
    username: str
    password: str = Field(min_length=6, max_length=72)
    display_name: str = Field(min_length=2, max_length=48)

    _v = field_validator("username")(_check_username)


class LoginIn(BaseModel):
    username: str
    password: str


class GuestIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)


class UpgradeIn(BaseModel):
    """Mehmon akkauntini doimiy akkauntga aylantirish."""
    username: str
    password: str = Field(min_length=6, max_length=72)
    display_name: str | None = Field(default=None, min_length=2, max_length=48)

    _v = field_validator("username")(_check_username)


class ProfileIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=48)
    avatar: str | None = Field(default=None, max_length=32)
    settings: dict | None = None


# --- O'yin ---
class TripStartIn(BaseModel):
    route_id: int
    reverse: bool = False          # marshrutni teskari yo'nalishda bosish
    passengers: int = Field(ge=0, le=12)
    front_seat: bool = False
    parcel_kg: int = Field(default=0, ge=0, le=500)
    vip: bool = False


class PickupIn(BaseModel):
    stop: int = Field(ge=0, le=20)   # bekat raqami (start_trip dagi bus_stops tartibi)
    count: int = Field(ge=1, le=8)


class TripFinishIn(BaseModel):
    completed: bool                 # manzilga yetdimi (False — avariya / yoqilg'i tugadi / bekor)
    duration_sec: int = Field(ge=0, le=6 * 3600)
    distance_m: int = Field(ge=0)   # o'yinda bosib o'tilgan masofa (game metr)
    max_speed: int = Field(ge=0, le=400)
    radar_hits: int = Field(default=0, ge=0, le=100)
    collisions: int = Field(default=0, ge=0, le=100)
    violations: int = Field(default=0, ge=0, le=100)
    refuel_units: float = Field(default=0, ge=0, le=1000)
    ac_used: bool = False
    checksum: str | None = Field(default=None, max_length=64)
    pickups: list[PickupIn] = Field(default_factory=list, max_length=20)


class QuizAnswerIn(BaseModel):
    answer_index: int = Field(ge=0, le=4)
    trip_id: int | None = None


# --- Garaj ---
class BuyCarIn(BaseModel):
    car_id: int
    lease: bool = False             # lizing (boshlang'ich to'lov 20%)
    use_diamonds: bool = False
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")


class StarterIn(BaseModel):
    car_id: int


class UpgradeCarIn(BaseModel):
    item: str  # winter_tires | engine | roof_rack | ac_fix | tint | dvr


class HireIn(BaseModel):
    skill: int = Field(ge=1, le=5)


class PlateIn(BaseModel):
    plate: str


class LoanPayIn(BaseModel):
    amount: int = Field(gt=0)


# --- Admin ---
class AdminUserPatch(BaseModel):
    is_banned: bool | None = None
    balance_delta: int | None = None
    diamonds_delta: int | None = None
    role: str | None = Field(default=None, pattern=r"^(player|admin)$")


class BillboardIn(BaseModel):
    title: str = Field(min_length=2, max_length=96)
    text: str = Field(default="", max_length=160)
    advertiser: str = Field(default="", max_length=96)
    bg_color: str = Field(default="#1d4ed8", pattern=r"^#[0-9a-fA-F]{6}$")
    text_color: str = Field(default="#ffffff", pattern=r"^#[0-9a-fA-F]{6}$")
    target_url: str | None = Field(default=None, max_length=255)
    priority: int = 0
    is_active: bool = True


class QuestionIn(BaseModel):
    text: str = Field(min_length=5)
    options: list[str] = Field(min_length=2, max_length=5)
    correct_index: int = Field(ge=0, le=4)
    explanation: str = ""
    category: str = "umumiy"
    difficulty: int = Field(default=1, ge=1, le=3)
