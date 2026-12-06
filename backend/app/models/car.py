"""
Avtosalon katalogi: o'yinda sotiladigan mashina turlari (Matiz, Nexia, Cobalt, Gentra ...).
Admin panel orqali yangi mashinalar qo'shiladi.
"""
from __future__ import annotations

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.models.enums import CarCategory, FuelType, str_enum

# Yoqilg'i narxlari (o'yin so'mi, 1 birlik uchun: m³ / litr / kVt·soat)
FUEL_PRICES: dict[FuelType, int] = {
    FuelType.METAN: 4_500,
    FuelType.PROPAN: 6_500,
    FuelType.BENZIN: 12_500,
    FuelType.ELEKTR: 1_000,
}

FUEL_UNITS: dict[FuelType, str] = {
    FuelType.METAN: "m³",
    FuelType.PROPAN: "litr",
    FuelType.BENZIN: "litr",
    FuelType.ELEKTR: "kVt·soat",
}


class Car(TimestampMixin, Base):
    __tablename__ = "cars"
    __table_args__ = (
        CheckConstraint("seats >= 1 AND seats <= 12", name="seats_range"),
        CheckConstraint("max_speed > 0", name="max_speed_positive"),
        CheckConstraint("price >= 0", name="price_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)  # "nexia3"
    name: Mapped[str] = mapped_column(String(60), nullable=False)                            # "Nexia 3"
    brand: Mapped[str] = mapped_column(String(40), default="Chevrolet", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category: Mapped[CarCategory] = mapped_column(str_enum(CarCategory), nullable=False)
    fuel_type: Mapped[FuelType] = mapped_column(str_enum(FuelType), nullable=False)

    # --- Haydash xususiyatlari (Canvas dvijogi uchun) ---
    max_speed: Mapped[int] = mapped_column(Integer, nullable=False)            # km/soat
    acceleration: Mapped[float] = mapped_column(Float, nullable=False)         # 0-100 km/soat, soniya
    handling: Mapped[float] = mapped_column(Float, default=0.7, nullable=False)   # 0..1 boshqaruvchanlik
    braking: Mapped[float] = mapped_column(Float, default=0.7, nullable=False)    # 0..1 tormoz kuchi
    durability: Mapped[float] = mapped_column(Float, default=0.7, nullable=False) # 0..1 buzilishga chidamlilik

    # --- Sig'im ---
    seats: Mapped[int] = mapped_column(Integer, nullable=False)                # haydovchisiz yo'lovchi o'rni
    trunk_volume: Mapped[int] = mapped_column(Integer, nullable=False)         # bagaj, litr
    max_parcel_kg: Mapped[int] = mapped_column(Integer, nullable=False)        # pochta/meva-cheva, kg

    # --- Yoqilg'i ---
    fuel_capacity: Mapped[float] = mapped_column(Float, nullable=False)        # bak / ballon / batareya
    fuel_consumption: Mapped[float] = mapped_column(Float, nullable=False)     # 100 km ga sarf
    has_ac: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # --- Narx va biznes ---
    price: Mapped[int] = mapped_column(BigInteger, nullable=False)             # o'yin so'mi
    diamond_price: Mapped[int | None] = mapped_column(Integer, nullable=True)  # faqat olmos bilan sotilsa
    fare_multiplier: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)  # tarif koeffitsienti
    daily_rent_income: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)  # yollangan haydovchidan kunlik tushum
    maintenance_cost: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)   # 1000 km dagi xizmat narxi
    leasable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)          # lizingga olish mumkinmi
    required_level: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # --- Ko'rinish ---
    sprite_key: Mapped[str] = mapped_column(String(40), nullable=False)        # frontend/assets/sprites/<key>
    default_color: Mapped[str] = mapped_column(String(9), default="#FFFFFF", nullable=False)
    width_px: Mapped[int] = mapped_column(Integer, default=34, nullable=False)  # Canvas'dagi o'lcham
    length_px: Mapped[int] = mapped_column(Integer, default=64, nullable=False)

    # --- Holat ---
    is_starter: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)    # boshlang'ich tanlov
    is_exclusive: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # do'kondagi eksklyuziv
    vip_only: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)      # faqat VIP tarif
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # --- Yordamchilar ---
    @property
    def fuel_unit(self) -> str:
        return FUEL_UNITS[self.fuel_type]

    @property
    def fuel_unit_price(self) -> int:
        return FUEL_PRICES[self.fuel_type]

    def fuel_needed(self, distance_km: float) -> float:
        return round(self.fuel_consumption * distance_km / 100, 2)

    def fuel_cost(self, distance_km: float) -> int:
        """Berilgan masofa uchun yoqilg'i xarajati (so'm)."""
        return int(self.fuel_needed(distance_km) * self.fuel_unit_price)

    def range_km(self) -> int:
        """To'liq bak bilan qancha yurish mumkin."""
        return int(self.fuel_capacity / self.fuel_consumption * 100)
