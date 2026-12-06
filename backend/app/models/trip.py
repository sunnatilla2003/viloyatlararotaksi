"""
Reys jurnali: har bir viloyatlararo qatnov natijasi (daromad, xarajat, jarima, baho).
Leaderboard va statistikaning manbasi, shuningdek firibgarlikka qarshi tekshiruv uchun.
"""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, BigInteger, Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow
from app.models.enums import TripStatus, Weather, str_enum

if TYPE_CHECKING:
    from app.models.route import Route
    from app.models.user import User
    from app.models.user_car import UserCar


class TripLog(Base):
    __tablename__ = "trip_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    route_id: Mapped[int | None] = mapped_column(ForeignKey("routes.id", ondelete="SET NULL"), nullable=True)
    user_car_id: Mapped[int | None] = mapped_column(ForeignKey("user_cars.id", ondelete="SET NULL"), nullable=True)

    status: Mapped[TripStatus] = mapped_column(
        str_enum(TripStatus), default=TripStatus.IN_PROGRESS, index=True, nullable=False
    )
    weather: Mapped[Weather] = mapped_column(str_enum(Weather), default=Weather.OCHIQ, nullable=False)

    # --- Yuk ---
    passengers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    front_seat_taken: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_vip: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    parcel_kg: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    passenger_data: Mapped[list] = mapped_column(JSON, default=list, nullable=False)  # ismlar, dialoglar

    # --- Natija ---
    distance_km: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_speed_reached: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    income_passengers: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    income_parcels: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    tips: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)  # choychaqa :)
    fuel_cost: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    food_cost: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    fines: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    loan_deduction: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    net_income: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)

    violations: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    radar_hits: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    collisions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quiz_correct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quiz_total: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ac_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    rating_given: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)
    xp_gained: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    client_checksum: Mapped[str | None] = mapped_column(String(64), nullable=True)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(back_populates="trips")
    route: Mapped[Route | None] = relationship(lazy="joined")
    user_car: Mapped[UserCar | None] = relationship()

    @property
    def gross_income(self) -> int:
        return self.income_passengers + self.income_parcels + self.tips

    @property
    def is_clean(self) -> bool:
        return self.violations == 0 and self.radar_hits == 0 and self.collisions == 0

    def finalize(self) -> int:
        """Sof daromadni hisoblaydi va qaytaradi."""
        self.net_income = (
            self.gross_income - self.fuel_cost - self.food_cost - self.fines - self.loan_deduction
        )
        return self.net_income
