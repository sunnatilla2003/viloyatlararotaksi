"""
Marshrutlar: qaysi pitakdan qaysi viloyatga, masofa, tarif va yo'l qiyinchiliklari.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.enums import RoadType, Weather, str_enum

if TYPE_CHECKING:
    from app.models.region import Region


class Route(TimestampMixin, Base):
    __tablename__ = "routes"
    __table_args__ = (
        UniqueConstraint("from_region_id", "to_region_id", name="uq_route_pair"),
        CheckConstraint("from_region_id <> to_region_id", name="different_regions"),
        CheckConstraint("distance_km > 0", name="distance_positive"),
        CheckConstraint("difficulty >= 1 AND difficulty <= 5", name="difficulty_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    from_region_id: Mapped[int] = mapped_column(ForeignKey("regions.id", ondelete="CASCADE"), index=True, nullable=False)
    to_region_id: Mapped[int] = mapped_column(ForeignKey("regions.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(96), nullable=False)  # "Toshkent — Samarqand (M39)"
    highway: Mapped[str] = mapped_column(String(32), default="", nullable=False)  # "M39", "A373"

    # --- Iqtisod ---
    distance_km: Mapped[int] = mapped_column(Integer, nullable=False)
    fare_per_seat: Mapped[int] = mapped_column(BigInteger, nullable=False)          # 1 o'rin narxi, so'm
    front_seat_extra: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)  # oldi o'rindiq ustamasi
    vip_multiplier: Mapped[float] = mapped_column(default=2.0, nullable=False)       # VIP mijoz koeffitsienti
    parcel_rate_per_kg: Mapped[int] = mapped_column(Integer, default=2_000, nullable=False)

    # --- Yo'l sharoiti ---
    road_type: Mapped[RoadType] = mapped_column(str_enum(RoadType), default=RoadType.ODDIY, nullable=False)
    weather: Mapped[Weather] = mapped_column(str_enum(Weather), default=Weather.OCHIQ, nullable=False)
    # Ob-havo ehtimollari: {"ochiq": 60, "qor": 25, "muzlama": 15} — har reysda tasodifiy tanlanadi
    weather_pool: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    temperature_c: Mapped[int] = mapped_column(Integer, default=25, nullable=False)
    requires_winter_tires: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    requires_ac: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    has_mountain_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # Qamchiq va h.k.
    pass_name: Mapped[str | None] = mapped_column(String(48), nullable=True)
    difficulty: Mapped[int] = mapped_column(Integer, default=1, nullable=False)  # 1..5

    # --- Trassa obyektlari (Canvas trassasida joylashtiriladi) ---
    speed_limit: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    radar_count: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    ypx_posts: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    gas_stations: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    teahouses: Mapped[int] = mapped_column(Integer, default=1, nullable=False)      # choyxonalar
    billboard_slots: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    traffic_density: Mapped[float] = mapped_column(default=0.5, nullable=False)     # 0..1 boshqa mashinalar zichligi
    game_length_m: Mapped[int] = mapped_column(Integer, nullable=False)  # o'yindagi trassa uzunligi (piksel-metr)

    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    required_level: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    from_region: Mapped[Region] = relationship(
        back_populates="routes_from", foreign_keys=[from_region_id], lazy="joined"
    )
    to_region: Mapped[Region] = relationship(
        back_populates="routes_to", foreign_keys=[to_region_id], lazy="joined"
    )

    # --- Yordamchilar ---
    @property
    def is_desert(self) -> bool:
        return self.road_type == RoadType.CHOL

    def base_income(self, seats_filled: int, front_seat_taken: bool = False, vip: bool = False) -> int:
        """Yo'lovchilardan tushadigan bazaviy summa (mashina koeffitsientisiz)."""
        income = self.fare_per_seat * seats_filled
        if front_seat_taken:
            income += self.front_seat_extra
        if vip:
            income = int(income * self.vip_multiplier)
        return income

    def parcel_income(self, weight_kg: int) -> int:
        return self.parcel_rate_per_kg * max(0, weight_kg)
