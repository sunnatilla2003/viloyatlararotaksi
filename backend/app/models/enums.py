"""
Modellar uchun umumiy Enum turlari.

Barcha enumlar `str` dan meros oladi — JSON ga to'g'ridan-to'g'ri chiqadi va
bazada VARCHAR sifatida saqlanadi (native_enum=False), shu sababli SQLite va
PostgreSQL o'rtasida ko'chirish muammosiz.
"""
import enum

from sqlalchemy import Enum as SAEnum


def str_enum(enum_cls: type[enum.Enum], length: int = 24) -> SAEnum:
    """Portativ Enum ustuni: qiymatlar (value) VARCHAR sifatida saqlanadi."""
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        values_callable=lambda cls: [member.value for member in cls],
        validate_strings=True,
    )


class UserRole(str, enum.Enum):
    PLAYER = "player"
    ADMIN = "admin"


class FuelType(str, enum.Enum):
    METAN = "metan"
    PROPAN = "propan"
    BENZIN = "benzin"
    ELEKTR = "elektr"


class CarCategory(str, enum.Enum):
    EKONOM = "ekonom"
    KOMFORT = "komfort"
    BIZNES = "biznes"
    VIP = "vip"
    YUK = "yuk"  # Damas kabi yuk-yo'lovchi


class RoadType(str, enum.Enum):
    ODDIY = "oddiy"        # oddiy asfalt trassa
    DOVON = "dovon"        # Qamchiq dovoni kabi tog' yo'li
    CHOL = "chol"          # Qizilqum cho'l trassasi
    TOG = "tog"            # Surxondaryo tomondagi tog'li yo'llar (Taxtaqoracha, Sariosiyo)
    SHAHAR = "shahar"      # shahar ichi


class Weather(str, enum.Enum):
    OCHIQ = "ochiq"        # quyoshli, ochiq havo
    YOMGIR = "yomgir"
    QOR = "qor"
    MUZLAMA = "muzlama"
    JAZIRAMA = "jazirama"  # +45°C issiq
    TUMAN = "tuman"
    CHANG = "chang"        # cho'l bo'roni


class QuestionCategory(str, enum.Enum):
    TEZLIK = "tezlik"
    BELGILAR = "belgilar"
    CHORRAHA = "chorraha"
    QUVIB_OTISH = "quvib_otish"
    PIYODALAR = "piyodalar"
    XAVFSIZLIK = "xavfsizlik"
    BIRINCHI_YORDAM = "birinchi_yordam"
    TEXNIK_HOLAT = "texnik_holat"
    UMUMIY = "umumiy"


class LeaderboardPeriod(str, enum.Enum):
    ALL_TIME = "all_time"
    MONTHLY = "monthly"
    WEEKLY = "weekly"


class LoanStatus(str, enum.Enum):
    ACTIVE = "active"
    PAID = "paid"
    OVERDUE = "overdue"


class TripStatus(str, enum.Enum):
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    FAILED = "failed"        # avariya / yoqilg'i tugadi
    CANCELLED = "cancelled"


class PaymentProvider(str, enum.Enum):
    CLICK = "click"
    PAYME = "payme"
    TEST = "test"


class PaymentStatus(str, enum.Enum):
    PENDING = "pending"
    PREPARED = "prepared"    # Click "prepare" / Payme "CreateTransaction"
    PAID = "paid"
    CANCELLED = "cancelled"
    FAILED = "failed"


class ProductType(str, enum.Enum):
    DIAMONDS = "diamonds"            # premium valyuta paketi
    VIP_LICENSE = "vip_license"      # VIP litsenziya (muddatli)
    EXCLUSIVE_CAR = "exclusive_car"  # eksklyuziv mashina
    PLATE = "plate"                  # chiroyli davlat raqami
    COINS = "coins"                  # o'yin so'mi paketi


class FactCategory(str, enum.Enum):
    TARIX = "tarix"
    OBIDA = "obida"
    GEOGRAFIYA = "geografiya"
    MADANIYAT = "madaniyat"
    IQTISOD = "iqtisod"
