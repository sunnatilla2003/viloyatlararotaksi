"""
Foydalanuvchi (o'yinchi / taksichi) va uning ochgan viloyat litsenziyalari.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    JSON,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, utcnow
from app.models.enums import UserRole, str_enum

if TYPE_CHECKING:
    from app.models.finance import Loan, Payment
    from app.models.leaderboard import Leaderboard
    from app.models.region import Region
    from app.models.trip import TripLog
    from app.models.user_car import UserCar


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("energy >= 0 AND energy <= 100", name="energy_range"),
        CheckConstraint("rating >= 0 AND rating <= 5", name="rating_range"),
        CheckConstraint("diamonds >= 0", name="diamonds_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    # --- Avtorizatsiya ---
    # Mehmon foydalanuvchida username "mehmon_xxxx" ko'rinishida avtomatik beriladi,
    # parol esa bo'lmaydi. Keyin u "akkauntni saqlash" orqali login/parol qo'yishi mumkin.
    username: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    is_guest: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    guest_device_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    role: Mapped[UserRole] = mapped_column(str_enum(UserRole), default=UserRole.PLAYER, nullable=False)
    is_banned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # --- Profil ---
    display_name: Mapped[str] = mapped_column(String(48), nullable=False)
    avatar: Mapped[str] = mapped_column(String(32), default="aka_01", nullable=False)

    # --- Iqtisod ---
    balance: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)       # o'yin so'mi
    diamonds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)         # premium valyuta
    total_earned: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)  # umrbod daromad
    total_spent: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    passive_income_total: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    last_passive_collect_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # --- Rivojlanish ---
    level: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    knowledge_points: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # "Bilim bali"
    rating: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)          # yo'lovchilar bahosi
    rating_votes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # --- Haydovchi holati ---
    energy: Mapped[int] = mapped_column(Integer, default=100, nullable=False)  # uyqu/charchoq (0-100)
    current_region_id: Mapped[int | None] = mapped_column(
        ForeignKey("regions.id", ondelete="SET NULL"), nullable=True
    )

    # --- Statistika ---
    total_trips: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    clean_trips: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # qoidabuzarliksiz reyslar
    clean_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    best_clean_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_km: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_passengers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_parcels: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    violations_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    fines_paid: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    quiz_correct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quiz_total: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # --- VIP ---
    is_vip: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    vip_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # --- O'yin sozlamalari (ovoz, boshqaruv turi va h.k.) ---
    settings_json: Mapped[dict] = mapped_column(
        "settings",
        JSON,
        default=lambda: {"sound": True, "music": True, "controls": "auto", "vibration": True},
        nullable=False,
    )

    # --- Bog'lanishlar ---
    current_region: Mapped[Region | None] = relationship(foreign_keys=[current_region_id], lazy="joined")
    cars: Mapped[list[UserCar]] = relationship(
        back_populates="owner", cascade="all, delete-orphan", lazy="selectin"
    )
    licenses: Mapped[list[UserRegionLicense]] = relationship(
        back_populates="user", cascade="all, delete-orphan", lazy="selectin"
    )
    loans: Mapped[list[Loan]] = relationship(back_populates="user", cascade="all, delete-orphan")
    payments: Mapped[list[Payment]] = relationship(back_populates="user", cascade="all, delete-orphan")
    trips: Mapped[list[TripLog]] = relationship(back_populates="user", cascade="all, delete-orphan")
    leaderboard_entries: Mapped[list[Leaderboard]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )

    # --- Yordamchi metodlar ---
    @property
    def is_admin(self) -> bool:
        return self.role == UserRole.ADMIN

    @property
    def vip_active(self) -> bool:
        if not self.is_vip:
            return False
        if self.vip_until is None:
            return True
        until = self.vip_until
        if until.tzinfo is None:  # SQLite tz ni saqlamaydi
            until = until.replace(tzinfo=timezone.utc)
        return until > utcnow()

    @property
    def active_car(self) -> UserCar | None:
        return next((car for car in self.cars if car.is_active), None)

    @property
    def unlocked_region_ids(self) -> set[int]:
        return {lic.region_id for lic in self.licenses}

    @staticmethod
    def xp_for_level(level: int) -> int:
        """Keyingi darajaga o'tish uchun kerakli XP: 1000, 1500, 2250 ... (×1.5)."""
        return int(1000 * (1.5 ** (level - 1)))

    def add_xp(self, amount: int) -> int:
        """XP qo'shadi va nechta daraja oshganini qaytaradi."""
        self.xp += amount
        gained = 0
        while self.xp >= self.xp_for_level(self.level):
            self.xp -= self.xp_for_level(self.level)
            self.level += 1
            gained += 1
        return gained

    def add_rating(self, stars: float) -> None:
        """Yo'lovchi bahosini (1-5) o'rtacha reytingga qo'shadi."""
        stars = max(1.0, min(5.0, stars))
        total = self.rating * self.rating_votes + stars
        self.rating_votes += 1
        self.rating = round(total / self.rating_votes, 2)

    def register_trip(self, *, km: float, passengers: int, parcels: int, clean: bool) -> None:
        """Reys yakunida statistikani yangilaydi."""
        self.total_trips += 1
        self.total_km = round(self.total_km + km, 1)
        self.total_passengers += passengers
        self.total_parcels += parcels
        if clean:
            self.clean_trips += 1
            self.clean_streak += 1
            self.best_clean_streak = max(self.best_clean_streak, self.clean_streak)
        else:
            self.clean_streak = 0


class UserRegionLicense(Base):
    """O'yinchi ochgan viloyat litsenziyasi (shu viloyatga reys qilish huquqi)."""

    __tablename__ = "user_region_licenses"
    __table_args__ = (UniqueConstraint("user_id", "region_id", name="uq_user_region"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    region_id: Mapped[int] = mapped_column(ForeignKey("regions.id", ondelete="CASCADE"), nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    price_paid: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    visits: Mapped[int] = mapped_column(Integer, default=0, nullable=False)     # shu viloyatga necha marta borgan
    fact_seen: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # ta'limiy fakt ko'rsatildimi

    user: Mapped[User] = relationship(back_populates="licenses")
    region: Mapped[Region] = relationship(lazy="joined")
