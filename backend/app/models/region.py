"""
Viloyatlar (12 viloyat + Qoraqalpog'iston Respublikasi + Toshkent) va ularga oid
ta'limiy faktlar.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, Boolean, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.enums import FactCategory, str_enum

if TYPE_CHECKING:
    from app.models.route import Route


class Region(TimestampMixin, Base):
    __tablename__ = "regions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)  # "samarqand"
    name: Mapped[str] = mapped_column(String(64), nullable=False)          # "Samarqand viloyati"
    short_name: Mapped[str] = mapped_column(String(32), nullable=False)    # "Samarqand"
    center_city: Mapped[str] = mapped_column(String(48), nullable=False)   # viloyat markazi
    pitak_name: Mapped[str] = mapped_column(String(64), nullable=False)    # "Qo'yliq pitagi"
    plate_code: Mapped[str] = mapped_column(String(2), nullable=False)     # davlat raqami kodi: "30"

    # Xaritada joylashuv (0..100 foiz — SVG/Canvas xaritasi ustida)
    map_x: Mapped[float] = mapped_column(Float, nullable=False)
    map_y: Mapped[float] = mapped_column(Float, nullable=False)

    license_price: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    required_level: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_starting: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # boshlang'ich hudud
    specialty_food: Mapped[str] = mapped_column(String(64), default="", nullable=False)  # choyxona taomi
    specialty_food_energy: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    specialty_food_price: Mapped[int] = mapped_column(Integer, default=25_000, nullable=False)
    parcel_goods: Mapped[str] = mapped_column(String(128), default="", nullable=False)  # mahalliy mahsulot
    greeting: Mapped[str] = mapped_column(String(160), default="", nullable=False)      # kirishdagi hazil
    color: Mapped[str] = mapped_column(String(9), default="#16a34a", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    facts: Mapped[list[RegionFact]] = relationship(
        back_populates="region", cascade="all, delete-orphan", order_by="RegionFact.id", lazy="selectin"
    )
    routes_from: Mapped[list[Route]] = relationship(
        back_populates="from_region", foreign_keys="Route.from_region_id"
    )
    routes_to: Mapped[list[Route]] = relationship(
        back_populates="to_region", foreign_keys="Route.to_region_id"
    )


class RegionFact(TimestampMixin, Base):
    """Viloyatga birinchi marta kirganda ekranda chiqadigan qisqa ta'limiy fakt."""

    __tablename__ = "region_facts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    region_id: Mapped[int] = mapped_column(ForeignKey("regions.id", ondelete="CASCADE"), index=True, nullable=False)
    category: Mapped[FactCategory] = mapped_column(str_enum(FactCategory), default=FactCategory.TARIX, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    knowledge_points: Mapped[int] = mapped_column(Integer, default=5, nullable=False)  # o'qigani uchun bonus
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    region: Mapped[Region] = relationship(back_populates="facts")
