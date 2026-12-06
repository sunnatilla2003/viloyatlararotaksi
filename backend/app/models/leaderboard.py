"""
Reyting jadvali ("Usta Taksichi"lar).

Har bir foydalanuvchi uchun davr bo'yicha bitta qator:
  - all_time  (period_key = "all")
  - monthly   (period_key = "2026-12")
  - weekly    (period_key = "2026-W49")
Reys yakunlanganda tegishli qatorlar yangilanadi va `score` qayta hisoblanadi.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, DateTime, Float, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow
from app.models.enums import LeaderboardPeriod, str_enum

if TYPE_CHECKING:
    from app.models.user import User


def period_key_for(period: LeaderboardPeriod, day: date | None = None) -> str:
    day = day or utcnow().date()
    if period == LeaderboardPeriod.ALL_TIME:
        return "all"
    if period == LeaderboardPeriod.MONTHLY:
        return f"{day.year}-{day.month:02d}"
    iso_year, iso_week, _ = day.isocalendar()
    return f"{iso_year}-W{iso_week:02d}"


# Unvonlar — score bo'yicha
TITLES: list[tuple[int, str]] = [
    (0, "Yangi haydovchi"),
    (2_000, "Pitak bolasi"),
    (10_000, "Trassa bo'risi"),
    (30_000, "Viloyatlararo usta"),
    (75_000, "Dovon sheri"),
    (150_000, "Usta Taksichi"),
    (300_000, "Yo'llar afsonasi"),
]


class Leaderboard(Base):
    __tablename__ = "leaderboard"
    __table_args__ = (
        UniqueConstraint("user_id", "period", "period_key", name="uq_leaderboard_user_period"),
        Index("ix_leaderboard_period_score", "period", "period_key", "score"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    period: Mapped[LeaderboardPeriod] = mapped_column(str_enum(LeaderboardPeriod), nullable=False)
    period_key: Mapped[str] = mapped_column(String(10), nullable=False)

    # --- Ko'rsatkichlar ---
    regions_visited: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # turli viloyatlar soni
    visited_region_codes: Mapped[str] = mapped_column(String(512), default="", nullable=False)  # "samarqand,buxoro"
    trips: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    clean_trips: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    violations: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    distance_km: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    passengers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    earned: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    knowledge_points: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_rating: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)

    score: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped[User] = relationship(back_populates="leaderboard_entries", lazy="joined")

    # --- Hisob-kitob ---
    def recompute_score(self) -> int:
        """
        Umumiy ball:
          viloyatlar ×500 + reys ×50 + toza reys ×80 + km ×1
          + daromad/10 000 + bilim bali ×5 + (reyting−4)×1000 − qoidabuzarlik ×150
        """
        score = (
            self.regions_visited * 500
            + self.trips * 50
            + self.clean_trips * 80
            + int(self.distance_km)
            + self.earned // 10_000
            + self.knowledge_points * 5
            + int((self.avg_rating - 4.0) * 1000)
            - self.violations * 150
        )
        self.score = max(0, score)
        return self.score

    def add_trip(
        self,
        *,
        region_code: str,
        km: float,
        passengers: int,
        earned: int,
        clean: bool,
        violations: int,
        knowledge: int,
        rating: float,
    ) -> None:
        codes = {c for c in self.visited_region_codes.split(",") if c}
        codes.add(region_code)
        self.visited_region_codes = ",".join(sorted(codes))
        self.regions_visited = len(codes)
        self.trips += 1
        self.clean_trips += 1 if clean else 0
        self.violations += violations
        self.distance_km = round(self.distance_km + km, 1)
        self.passengers += passengers
        self.earned += earned
        self.knowledge_points += knowledge
        # o'rtacha reyting — reyslar soni bo'yicha siljuvchi o'rtacha
        self.avg_rating = round((self.avg_rating * (self.trips - 1) + rating) / self.trips, 2)
        self.recompute_score()

    @property
    def title(self) -> str:
        current = TITLES[0][1]
        for threshold, name in TITLES:
            if self.score >= threshold:
                current = name
        return current
