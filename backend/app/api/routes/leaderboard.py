"""
"Usta Taksichi" reyting jadvali.
"""
from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from app.core.deps import DB, CurrentUser
from app.models import Leaderboard, LeaderboardPeriod, User, period_key_for
from app.services.serializers import leaderboard_dict

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


@router.get("")
async def leaderboard(user: CurrentUser, db: DB, period: str = "all_time", limit: int = 50):
    try:
        p = LeaderboardPeriod(period)
    except ValueError:
        raise HTTPException(400, "period: all_time | monthly | weekly") from None
    key = period_key_for(p)
    base = select(Leaderboard).join(User).where(Leaderboard.period == p, Leaderboard.period_key == key,
                                                User.is_banned.is_(False))
    rows = (await db.scalars(base.order_by(Leaderboard.score.desc(), Leaderboard.id).limit(min(limit, 100)))).all()
    top = [leaderboard_dict(e, i + 1) for i, e in enumerate(rows)]

    mine = await db.scalar(select(Leaderboard).where(Leaderboard.user_id == user.id, Leaderboard.period == p,
                                                     Leaderboard.period_key == key))
    me = None
    if mine:
        higher = await db.scalar(select(func.count(Leaderboard.id)).join(User).where(
            Leaderboard.period == p, Leaderboard.period_key == key, User.is_banned.is_(False),
            Leaderboard.score > mine.score))
        me = leaderboard_dict(mine, (higher or 0) + 1)
    return {"period": p.value, "period_key": key, "top": top, "me": me}
