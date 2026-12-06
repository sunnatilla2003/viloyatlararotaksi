# 🚕 Viloyatlararo Taksi: O'zbekiston Yo'llari

O'zbek mashinalari ishtirokidagi 2D taksi haydash, ta'limiy va biznes simulyator (PWA).

## Loyiha tuzilmasi

```
viloyatlararo-taksi/
├── README.md
├── .gitignore
├── backend/                         # Python FastAPI + SQLAlchemy (async)
│   ├── requirements.txt             # ✅ 1-qadam
│   ├── .env.example                 # ✅ 1-qadam
│   ├── pytest.ini                   # ✅ 1-qadam
│   ├── app/
│   │   ├── main.py                  # ⏳ 3-qadam: FastAPI ilova, statik fayllar, /admin
│   │   ├── core/
│   │   │   ├── config.py            # ✅ sozlamalar (.env, SQLite/PostgreSQL)
│   │   │   ├── security.py          # ✅ bcrypt + JWT
│   │   │   └── deps.py              # ⏳ 3-qadam: get_current_user, require_admin
│   │   ├── db/
│   │   │   ├── base.py              # ✅ DeclarativeBase, TimestampMixin
│   │   │   ├── session.py           # ✅ async engine, get_db
│   │   │   ├── seed_data.py         # ✅ 13 hudud, 26 fakt, 25 marshrut, 12 mashina, 30 YHQ savoli
│   │   │   └── init_db.py           # ✅ jadvallarni yaratish + seed
│   │   ├── models/                  # ✅ 2-qadam
│   │   │   ├── enums.py             # yoqilg'i, yo'l turi, ob-havo, to'lov holatlari...
│   │   │   ├── user.py              # User, UserRegionLicense
│   │   │   ├── car.py               # Car (avtosalon katalogi)
│   │   │   ├── user_car.py          # UserCar (tyuning, raqam, yollangan haydovchi)
│   │   │   ├── region.py            # Region, RegionFact (ta'limiy faktlar)
│   │   │   ├── route.py             # Route (masofa, tarif, dovon/cho'l, radarlar)
│   │   │   ├── question.py          # Question (YHQ viktorinasi)
│   │   │   ├── leaderboard.py       # Leaderboard ("Usta Taksichi" reytingi)
│   │   │   ├── finance.py           # Loan (lizing), ShopProduct, Payment (Click/Payme)
│   │   │   ├── billboard.py         # Billboard (yo'l chetidagi reklama)
│   │   │   └── trip.py              # TripLog (reys jurnali)
│   │   ├── schemas/                 # ⏳ 3-qadam: Pydantic sxemalar
│   │   ├── services/                # ⏳ 3-qadam: o'yin iqtisodi, passiv daromad, to'lovlar
│   │   └── api/routes/              # ⏳ 3-qadam: auth, game, garage, pitak, quiz, leaderboard, shop, payments, admin
│   └── tests/
│       └── test_models.py           # ✅ modellar testi
└── frontend/                        # ⏳ 4–5-qadam: HTML5 Canvas + Vanilla JS + Tailwind
    ├── index.html                   # o'yin, menyular, xarita, pitak, garaj
    ├── manifest.json                # PWA manifest
    ├── sw.js                        # Service Worker (oflayn kesh)
    ├── css/
    ├── js/engine/                   # Canvas dvijogi: trassa, fizika, trafik, radar, YPX
    ├── js/ui/                       # pitak, garaj, xarita, viktorina oynalari
    ├── js/data/                     # oflayn rejim uchun lokal ma'lumotlar
    ├── icons/                       # PWA ikonkalar
    ├── assets/{sprites,sounds}/
    └── admin/                       # /admin panel
```

## Holat

- ✅ Backend: FastAPI API (auth, pitak/reyslar, YHQ testlari, garaj, lizing, reyting, do'kon, admin), 11 test
- ✅ Frontend: PWA, Three.js 3D trassa (ob-havo, radar, YPX, zapravka, choyxona, dovonlar)
- ✅ 17 ta mashina: Matiz, Nexia 1/3, Spark, Cobalt, Gentra, Lacetti, Onix, Monza, Malibu, Kia K5, Sonata, BYD...
- ⏳ Click/Payme haqiqiy to'lovlari ulanmagan (faqat test rejim)

## Lokal ishga tushirish

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
pytest -q                       # testlar
uvicorn app.main:app --reload   # server (baza avtomatik yaratiladi)
```

Brauzerda: http://localhost:8000 — o'yin, http://localhost:8000/admin — admin panel
(standart admin: `admin` / `Admin12345!` — ishlab chiqarishda albatta o'zgartiring).

PostgreSQL uchun `.env` da `DATABASE_URL=postgresql+asyncpg://user:parol@localhost:5432/taksi_db` qiling.
