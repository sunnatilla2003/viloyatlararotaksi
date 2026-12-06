"""
O'yinchiga tegishli aniq mashina: holati, tyuning, davlat raqami va
yollangan virtual haydovchi (avtopark biznesi).
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, utcnow

if TYPE_CHECKING:
    from app.models.car import Car
    from app.models.finance import Loan
    from app.models.user import User

# O'zbekiston jismoniy shaxs raqami: "01 A 123 BC"
PLATE_PATTERN = re.compile(r"^\d{2} [A-Z] \d{3} [A-Z]{2}$")
MOTOR_OIL_INTERVAL_KM = 8_000  # moy almashtirish oralig'i


def normalize_plate(raw: str) -> str:
    """'01a123bc' / '01 A 123 BC' → '01 A 123 BC'. Noto'g'ri bo'lsa ValueError."""
    compact = re.sub(r"\s+", "", raw).upper()
    match = re.fullmatch(r"(\d{2})([A-Z])(\d{3})([A-Z]{2})", compact)
    if not match:
        raise ValueError("Davlat raqami formati: 01 A 123 BC")
    return " ".join(match.groups())


def plate_price(plate: str) -> int:
    """
    Chiroyli raqam narxi: takrorlanuvchi raqamlar, bir xil harflar va
    maxsus kombinatsiyalar qimmatroq.
    Masalan: '01 Z 001 ZZ', '25 A 777 AA' — eng qimmat toifa.
    """
    plate = normalize_plate(plate)
    _, letter, digits, suffix = plate.split(" ")
    price = 50_000
    if len(set(digits)) == 1:          # 777, 111
        price += 3_000_000
    elif digits in {"001", "007", "100", "123", "200", "300", "500", "700", "999"}:
        price += 1_500_000
    elif digits[0] == digits[1] or digits[1] == digits[2]:
        price += 300_000
    if suffix[0] == suffix[1]:         # AA, ZZ
        price += 700_000
    if letter == suffix[0] == suffix[1]:  # A ... AA
        price += 1_000_000
    return price


class UserCar(TimestampMixin, Base):
    __tablename__ = "user_cars"
    __table_args__ = (
        CheckConstraint("condition >= 0 AND condition <= 100", name="condition_range"),
        CheckConstraint("fuel_level >= 0", name="fuel_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    car_id: Mapped[int] = mapped_column(ForeignKey("cars.id", ondelete="RESTRICT"), index=True, nullable=False)

    # --- Tashqi ko'rinish ---
    plate_number: Mapped[str] = mapped_column(String(16), unique=True, index=True, nullable=False)
    color: Mapped[str] = mapped_column(String(9), default="#FFFFFF", nullable=False)
    nickname: Mapped[str | None] = mapped_column(String(32), nullable=True)  # "Oq laylak" :)

    # --- Texnik holat ---
    fuel_level: Mapped[float] = mapped_column(Float, nullable=False)          # joriy yoqilg'i
    condition: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)  # kuzov/motor, %
    mileage_km: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    km_since_oil_change: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    # --- Tyuning ---
    has_winter_tires: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ac_working: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    engine_upgrade: Mapped[int] = mapped_column(Integer, default=0, nullable=False)   # 0..3 motor darajasi
    has_roof_rack: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # tom bagajnik (+pochta)
    has_tinted_windows: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    has_dvr: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)     # videoregistrator

    # --- Egalik ---
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)   # o'yinchi hozir shuni haydayapti
    purchase_price: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    purchased_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    is_leased: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)   # lizing to'lanmaguncha sotib bo'lmaydi

    # --- Avtopark biznesi: yollangan virtual haydovchi ---
    hired_driver_name: Mapped[str | None] = mapped_column(String(48), nullable=True)
    hired_driver_skill: Mapped[int] = mapped_column(Integer, default=0, nullable=False)       # 1..5
    hired_driver_salary_pct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # tushumdan ulushi, %
    hired_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_income_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    total_passive_income: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)

    # --- Bog'lanishlar ---
    owner: Mapped[User] = relationship(back_populates="cars")
    car: Mapped[Car] = relationship(lazy="joined")
    loans: Mapped[list[Loan]] = relationship(back_populates="user_car")

    # --- Yordamchilar ---
    @property
    def has_driver(self) -> bool:
        return self.hired_driver_name is not None

    @property
    def needs_oil_change(self) -> bool:
        return self.km_since_oil_change >= MOTOR_OIL_INTERVAL_KM

    @property
    def oil_health(self) -> int:
        """Moy holati, % (100 — yangi almashtirilgan)."""
        used = min(self.km_since_oil_change / MOTOR_OIL_INTERVAL_KM, 1.0)
        return int(round((1 - used) * 100))

    @property
    def effective_max_speed(self) -> int:
        """Motor tyuningi (+5% har daraja) va yomon holat (−) ta'siri."""
        base = self.car.max_speed * (1 + 0.05 * self.engine_upgrade)
        if self.condition < 50:
            base *= 0.85
        if self.needs_oil_change:
            base *= 0.9
        return int(base)

    @property
    def parcel_capacity_kg(self) -> int:
        return self.car.max_parcel_kg + (60 if self.has_roof_rack else 0)

    def drive(self, distance_km: float, fuel_used: float, wear: float) -> None:
        """Reys yakunida probeg, yoqilg'i va eskirishni yangilaydi."""
        self.mileage_km = round(self.mileage_km + distance_km, 1)
        self.km_since_oil_change = round(self.km_since_oil_change + distance_km, 1)
        self.fuel_level = max(0.0, round(self.fuel_level - fuel_used, 2))
        self.condition = max(0.0, round(self.condition - wear, 2))

    def daily_passive_income(self) -> int:
        """
        Yollangan haydovchidan bir kunlik sof tushum:
        mashinaning bazaviy ijara daromadi × haydovchi mahorati − haydovchi ulushi.
        Mashina holati 30% dan past bo'lsa, haydovchi ishlamaydi.
        """
        if not self.has_driver or self.condition < 30:
            return 0
        gross = self.car.daily_rent_income * (0.8 + 0.1 * self.hired_driver_skill)
        return int(gross * (100 - self.hired_driver_salary_pct) / 100)
