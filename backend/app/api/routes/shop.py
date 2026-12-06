"""
Do'kon: mahsulotlar ro'yxati, olmosni o'yin so'miga almashtirish va TEST rejimida xarid.

Haqiqiy Click / Payme integratsiyasi (merchant callback'lari) hali ulanmagan —
buning uchun merchant kalitlari kerak. Hozircha faqat PAYME_TEST_MODE=true va
DEBUG=true bo'lganda "test" provayderi orqali mahsulotni sinab olish mumkin.
"""
from datetime import timedelta

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core.config import settings
from app.core.deps import DB, CurrentUser
from app.db.base import utcnow
from app.models import Payment, PaymentProvider, PaymentStatus, ProductType, ShopProduct, User, UserCar
from app.services.economy import _aware, generate_plate
from app.services.serializers import product_dict, user_dict

router = APIRouter(prefix="/shop", tags=["shop"])

DIAMOND_TO_COINS = 10_000


class ExchangeIn(BaseModel):
    diamonds: int = Field(gt=0, le=100_000)


@router.get("/products")
async def products(user: CurrentUser, db: DB):
    rows = (await db.scalars(select(ShopProduct).where(ShopProduct.is_active).order_by(ShopProduct.sort_order))).all()
    return {"products": [product_dict(p) for p in rows], "test_mode": _test_mode(),
            "diamond_to_coins": DIAMOND_TO_COINS}


def _test_mode() -> bool:
    return settings.PAYME_TEST_MODE and settings.DEBUG


async def deliver(db, user: User, product: ShopProduct) -> str:
    """To'langan mahsulotni o'yinchiga beradi. Natija matnini qaytaradi."""
    if product.product_type == ProductType.DIAMONDS:
        user.diamonds += product.diamonds
        return f"+{product.diamonds} olmos"
    if product.product_type == ProductType.COINS:
        user.balance += product.coins
        return f"+{product.coins:,} so'm".replace(",", " ")
    if product.product_type == ProductType.VIP_LICENSE:
        now = utcnow()
        start = _aware(user.vip_until) if user.vip_active and user.vip_until else now
        user.is_vip = True
        user.vip_until = start + timedelta(days=product.vip_days)
        return f"VIP {product.vip_days} kun"
    if product.product_type == ProductType.EXCLUSIVE_CAR and product.car:
        if any(c.car_id == product.car_id for c in user.cars):
            user.diamonds += product.car.diamond_price or 0
            return "Mashina allaqachon bor — olmos qaytarildi"
        car = product.car
        plate_code = user.current_region.plate_code if user.current_region else "01"
        uc = UserCar(user_id=user.id, car_id=car.id, car=car, plate_number=await generate_plate(db, plate_code),
                     color=car.default_color, fuel_level=car.fuel_capacity, purchase_price=0, loans=[])
        user.cars.append(uc)
        return f"{car.name} garajingizda!"
    return "Berildi"


@router.post("/test-purchase/{sku}")
async def test_purchase(sku: str, user: CurrentUser, db: DB):
    if not _test_mode():
        raise HTTPException(403, "Test xaridlar o'chirilgan")
    product = await db.scalar(select(ShopProduct).where(ShopProduct.sku == sku, ShopProduct.is_active))
    if product is None:
        raise HTTPException(404, "Mahsulot topilmadi")
    payment = Payment(user_id=user.id, product_id=product.id, provider=PaymentProvider.TEST,
                      status=PaymentStatus.PAID, amount_uzs=product.price_uzs, performed_at=utcnow(),
                      raw_payload={"note": "test mode"}, delivered=True)
    db.add(payment)
    message = await deliver(db, user, product)
    await db.commit()
    return {"ok": True, "message": message, "user": user_dict(user)}


@router.post("/exchange")
async def exchange(data: ExchangeIn, user: CurrentUser, db: DB):
    if user.diamonds < data.diamonds:
        raise HTTPException(400, "Olmos yetarli emas")
    user.diamonds -= data.diamonds
    coins = data.diamonds * DIAMOND_TO_COINS
    user.balance += coins
    await db.commit()
    return {"ok": True, "coins": coins, "user": user_dict(user)}
