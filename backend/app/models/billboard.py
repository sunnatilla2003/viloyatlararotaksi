"""
Yo'l chetidagi virtual reklama bilbordlari (admin panel orqali boshqariladi).
"""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, utcnow

if TYPE_CHECKING:
    from app.models.region import Region
    from app.models.route import Route


class Billboard(TimestampMixin, Base):
    __tablename__ = "billboards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(96), nullable=False)
    text: Mapped[str] = mapped_column(String(160), default="", nullable=False)  # rasm bo'lmasa — matnli banner
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    target_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    advertiser: Mapped[str] = mapped_column(String(96), default="", nullable=False)
    bg_color: Mapped[str] = mapped_column(String(9), default="#1d4ed8", nullable=False)
    text_color: Mapped[str] = mapped_column(String(9), default="#ffffff", nullable=False)

    # Qaerda ko'rinadi: ikkalasi ham bo'sh bo'lsa — barcha trassalarda
    route_id: Mapped[int | None] = mapped_column(ForeignKey("routes.id", ondelete="CASCADE"), nullable=True)
    region_id: Mapped[int | None] = mapped_column(ForeignKey("regions.id", ondelete="CASCADE"), nullable=True)

    priority: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # yuqori — ko'proq chiqadi
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    impressions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    clicks: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    route: Mapped[Route | None] = relationship()
    region: Mapped[Region | None] = relationship()

    def is_live(self, now: datetime | None = None) -> bool:
        if not self.is_active:
            return False
        now = now or utcnow()

        def _aware(value: datetime) -> datetime:
            return value if value.tzinfo else value.replace(tzinfo=now.tzinfo)

        if self.starts_at and _aware(self.starts_at) > now:
            return False
        if self.ends_at and _aware(self.ends_at) < now:
            return False
        return True

    @property
    def ctr(self) -> float:
        return round(self.clicks / self.impressions * 100, 2) if self.impressions else 0.0
