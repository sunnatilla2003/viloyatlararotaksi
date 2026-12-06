"""
FastAPI ilova: API (/api/...), o'yin frontendi (/) va admin panel (/admin).

Ishga tushirish (backend/ papkasidan):
    uvicorn app.main:app --reload
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import admin, auth, game, garage, leaderboard, quiz, shop
from app.core.config import FRONTEND_DIR, settings
from app.db.init_db import init_db
from app.db.session import engine

logger = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Jadvallar va boshlang'ich ma'lumotlar (takroriy ishga tushirish xavfsiz)
    await init_db()
    yield
    await engine.dispose()


app = FastAPI(title=settings.APP_NAME, version="0.3.0", lifespan=lifespan,
              docs_url="/docs" if settings.DEBUG else None, redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (auth, game, quiz, garage, leaderboard, shop, admin):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health", tags=["system"])
async def health():
    return {"status": "ok", "app": settings.APP_NAME}


@app.exception_handler(404)
async def not_found(request, exc):
    if request.url.path.startswith("/api/"):
        detail = getattr(exc, "detail", "Topilmadi")
        return JSONResponse({"detail": detail}, status_code=404)
    index = FRONTEND_DIR / "index.html"
    if index.exists():
        return FileResponse(index)
    return JSONResponse({"detail": "Topilmadi"}, status_code=404)


if FRONTEND_DIR.exists():
    admin_dir = FRONTEND_DIR / "admin"

    @app.get("/admin", include_in_schema=False)
    async def admin_page():
        return FileResponse(admin_dir / "index.html")

    @app.get("/sw.js", include_in_schema=False)
    async def service_worker():
        # Service Worker butun saytni boshqarishi uchun ildizdan beriladi
        return FileResponse(FRONTEND_DIR / "sw.js", media_type="application/javascript",
                            headers={"Service-Worker-Allowed": "/", "Cache-Control": "no-cache"})

    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
else:
    logger.warning("frontend/ papkasi topilmadi: %s", FRONTEND_DIR)
