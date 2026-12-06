"""
Barcha modellarni bitta joydan eksport qilish.
Bu modul import qilinganda `Base.metadata` barcha jadvallarni biladi
(create_all va Alembic autogenerate uchun muhim).
"""
from app.db.base import Base
from app.models.billboard import Billboard
from app.models.car import FUEL_PRICES, FUEL_UNITS, Car
from app.models.enums import (
    CarCategory,
    FactCategory,
    FuelType,
    LeaderboardPeriod,
    LoanStatus,
    PaymentProvider,
    PaymentStatus,
    ProductType,
    QuestionCategory,
    RoadType,
    TripStatus,
    UserRole,
    Weather,
)
from app.models.finance import Loan, Payment, ShopProduct
from app.models.leaderboard import TITLES, Leaderboard, period_key_for
from app.models.question import Question
from app.models.region import Region, RegionFact
from app.models.route import Route
from app.models.trip import TripLog
from app.models.user import User, UserRegionLicense
from app.models.user_car import MOTOR_OIL_INTERVAL_KM, UserCar, normalize_plate, plate_price

__all__ = [
    "Base",
    # modellar
    "User",
    "UserRegionLicense",
    "Car",
    "UserCar",
    "Region",
    "RegionFact",
    "Route",
    "Question",
    "Leaderboard",
    "Loan",
    "ShopProduct",
    "Payment",
    "Billboard",
    "TripLog",
    # enumlar
    "CarCategory",
    "FactCategory",
    "FuelType",
    "LeaderboardPeriod",
    "LoanStatus",
    "PaymentProvider",
    "PaymentStatus",
    "ProductType",
    "QuestionCategory",
    "RoadType",
    "TripStatus",
    "UserRole",
    "Weather",
    # yordamchilar
    "FUEL_PRICES",
    "FUEL_UNITS",
    "MOTOR_OIL_INTERVAL_KM",
    "TITLES",
    "normalize_plate",
    "period_key_for",
    "plate_price",
]
