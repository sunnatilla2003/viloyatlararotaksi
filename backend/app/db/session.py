"""
Async SQLAlchemy dvijogi va sessiya fabrikasi.

SQLite (aiosqlite) va PostgreSQL (asyncpg) bilan bir xil ishlaydi.
"""
from collections.abc import AsyncGenerator

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

_engine_kwargs: dict = {"echo": False, "future": True}


def _normalize_url(url: str) -> tuple[str, dict]:
    """Neon/Render bergan `postgresql://...?sslmode=require` manzilini asyncpg formatiga o'tkazadi."""
    connect_args: dict = {}
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://"):]
    if url.startswith("postgresql+asyncpg://") and "?" in url:
        base, query = url.split("?", 1)
        keep = []
        for part in query.split("&"):
            key, _, val = part.partition("=")
            if key == "sslmode":
                if val in ("require", "verify-ca", "verify-full", "prefer"):
                    connect_args["ssl"] = "require"
            elif key == "channel_binding":
                continue  # asyncpg bu parametrni qabul qilmaydi
            else:
                keep.append(part)
        url = base + ("?" + "&".join(keep) if keep else "")
    return url, connect_args


_db_url, _pg_connect_args = _normalize_url(settings.DATABASE_URL)

if settings.is_sqlite:
    # SQLite bitta faylga bir nechta oqimdan murojaat qilishi uchun
    _engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    _engine_kwargs.update(pool_size=5, max_overflow=5, pool_pre_ping=True, pool_recycle=300)
    if _pg_connect_args:
        _engine_kwargs["connect_args"] = _pg_connect_args

engine = create_async_engine(_db_url, **_engine_kwargs)

if settings.is_sqlite:

    @event.listens_for(engine.sync_engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _connection_record):
        """SQLite da tashqi kalitlarni (ON DELETE CASCADE) yoqish va WAL rejimi."""
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency: har bir so'rov uchun alohida sessiya."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
