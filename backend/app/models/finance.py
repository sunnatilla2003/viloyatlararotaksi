"""
Moliyaviy savodxonlik va monetizatsiya:
  - Loan        — bank lizingi (har reys tushumidan foiz ushlab qolinadi)
  - ShopProduct — do'kon mahsulotlari (VIP litsenziya, olmos, eksklyuziv mashina)
  - Payment     — Click/Payme to'lov tranzaksiyalari
"""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, utcnow
from app.models.enums import LoanStatus, PaymentProvider, PaymentStatus, ProductType, str_enum

if TYPE_CHECKING:
    from app.models.car import Car
    from app.models.user import User
    from app.models.user_car import UserCar


class Loan(TimestampMixin, Base):
    __tablename__ = "loans"
    __table_args__ = (
        CheckConstraint("principal > 0", name="principal_positive"),
        CheckConstraint("paid_amount >= 0", name="paid_non_negative"),
        CheckConstraint("deduction_pct > 0 AND deduction_pct <= 100", name="deduction_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    user_car_id: Mapped[int | None] = mapped_column(
        ForeignKey("user_cars.id", ondelete="SET NULL"), nullable=True
    )
    bank_name: Mapped[str] = mapped_column(String(48), default="Yo'l Bank", nullable=False)

    principal: Mapped[int] = mapped_column(BigInteger, nullable=False)        # olingan summa
    down_payment: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)  # boshlang'ich to'lov
    interest_pct: Mapped[float] = mapped_column(Float, nullable=False)        # umumiy ustama, %
    total_due: Mapped[int] = mapped_column(BigInteger, nullable=False)        # principal × (1 + interest)
    paid_amount: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    deduction_pct: Mapped[int] = mapped_column(Integer, default=30, nullable=False)  # har reys tushumidan, %
    term_trips: Mapped[int] = mapped_column(Integer, default=40, nullable=False)     # tavsiya etilgan muddat (reyslarda)
    trips_paid: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    missed_payments: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    penalty_total: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)

    status: Mapped[LoanStatus] = mapped_column(str_enum(LoanStatus), default=LoanStatus.ACTIVE, nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(back_populates="loans")
    user_car: Mapped[UserCar | None] = relationship(back_populates="loans")

    @staticmethod
    def calculate_total(principal: int, interest_pct: float) -> int:
        return int(round(principal * (1 + interest_pct / 100)))

    @property
    def remaining(self) -> int:
        return max(0, self.total_due - self.paid_amount)

    @property
    def progress_pct(self) -> float:
        return round(min(self.paid_amount / self.total_due, 1.0) * 100, 1) if self.total_due else 100.0

    def apply_trip_income(self, trip_income: int) -> int:
        """
        Reys tushumidan lizing ulushini ushlaydi. Ushlangan summani qaytaradi.
        Qarz to'liq yopilsa, status PAID bo'ladi va mashina lizingdan chiqadi.
        """
        if self.status == LoanStatus.PAID or trip_income <= 0:
            return 0
        deduction = min(self.remaining, trip_income * self.deduction_pct // 100)
        self.paid_amount += deduction
        self.trips_paid += 1
        if self.remaining == 0:
            self.status = LoanStatus.PAID
            self.closed_at = utcnow()
            if self.user_car is not None:
                self.user_car.is_leased = False
        return deduction

    def pay_manual(self, amount: int) -> int:
        """Muddatidan oldin qo'lda to'lash. Haqiqatda to'langan summani qaytaradi."""
        if self.status == LoanStatus.PAID or amount <= 0:
            return 0
        paid = min(amount, self.remaining)
        self.paid_amount += paid
        if self.remaining == 0:
            self.status = LoanStatus.PAID
            self.closed_at = utcnow()
            if self.user_car is not None:
                self.user_car.is_leased = False
        return paid


class ShopProduct(TimestampMixin, Base):
    """Real pulga sotiladigan mahsulotlar (Click/Payme orqali)."""

    __tablename__ = "shop_products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sku: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)  # "diamonds_100"
    title: Mapped[str] = mapped_column(String(96), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    product_type: Mapped[ProductType] = mapped_column(str_enum(ProductType), nullable=False)
    price_uzs: Mapped[int] = mapped_column(BigInteger, nullable=False)  # haqiqiy so'm (tiyinsiz)

    # Mahsulot nima beradi:
    diamonds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    coins: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    vip_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    car_id: Mapped[int | None] = mapped_column(ForeignKey("cars.id", ondelete="SET NULL"), nullable=True)

    badge: Mapped[str | None] = mapped_column(String(24), nullable=True)  # "Xit!", "-30%"
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    car: Mapped[Car | None] = relationship(lazy="joined")


class Payment(TimestampMixin, Base):
    """
    To'lov tranzaksiyasi. Click (prepare/complete) va Payme (Merchant API:
    CheckPerformTransaction / CreateTransaction / PerformTransaction / CancelTransaction)
    oqimlariga mos maydonlar.
    """

    __tablename__ = "payments"
    __table_args__ = (CheckConstraint("amount_uzs > 0", name="amount_positive"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("shop_products.id", ondelete="SET NULL"), nullable=True
    )
    provider: Mapped[PaymentProvider] = mapped_column(str_enum(PaymentProvider), nullable=False)
    status: Mapped[PaymentStatus] = mapped_column(
        str_enum(PaymentStatus), default=PaymentStatus.PENDING, index=True, nullable=False
    )
    amount_uzs: Mapped[int] = mapped_column(BigInteger, nullable=False)

    provider_transaction_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    provider_state: Mapped[int | None] = mapped_column(Integer, nullable=True)  # Payme: 1, 2, -1, -2
    cancel_reason: Mapped[int | None] = mapped_column(Integer, nullable=True)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    performed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # mahsulot berildimi

    user: Mapped[User] = relationship(back_populates="payments")
    product: Mapped[ShopProduct | None] = relationship(lazy="joined")

    @property
    def amount_tiyin(self) -> int:
        """Payme summani tiyinda qabul qiladi."""
        return self.amount_uzs * 100
