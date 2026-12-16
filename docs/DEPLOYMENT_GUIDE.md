# Deployment Guide

## 1. What runs where

| Component | Development (this machine) | Production target |
| --- | --- | --- |
| API | uvicorn on `127.0.0.1:8000` | uvicorn behind nginx, 2 workers |
| Frontend | Vite dev server `127.0.0.1:5173` | static `frontend/dist` served by nginx |
| Database | SQLite `data/compass.db` | PostgreSQL 16 + pgvector |
| Embeddings | MiniLM on CPU, `./models/minilm` | same |
| Generation | Ollama `qwen3:4b` on `127.0.0.1:11434` | same, not exposed |
| Scheduler | APScheduler inside the API process | one dedicated worker or a cron call to the sync endpoint |

## 2. Local setup (reproducible)

```bash
cd /d/sudharsan/innovathon/COMPASS

# Python
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt

# Environment
cp .env.example .env          # then edit JWT_SECRET

# Database (SQLite default) + demo data
.venv/Scripts/python.exe -m backend.scripts.seed_all

# API
.venv/Scripts/python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000

# Frontend (second terminal)
cd frontend && npm install && npm run dev
```

Open `http://127.0.0.1:5173`, sign in with `student@compass.demo` / `Compass@2026`.

Prerequisites: Python 3.12, Node 20+, Ollama with `qwen3:4b` pulled, `models/minilm`
present.

## 3. PostgreSQL + pgvector

```bash
# 1. Create the database and extension (as a database administrator)
psql -c "CREATE DATABASE compass;"
psql -d compass -c "CREATE EXTENSION IF NOT EXISTS vector;"

# 2. Point COMPASS at it
#    .env
DATABASE_URL=postgresql+psycopg2://compass:compass@localhost:5432/compass

# 3. Create the schema with migrations (not create_all)
.venv/Scripts/python.exe -m alembic upgrade head

# 4. Seed
.venv/Scripts/python.exe -m backend.scripts.seed_all
```

`alembic upgrade head` creates 47 tables, then `0002_pgvector` adds `vector(384)` columns,
backfills them from the JSON embeddings and creates ivfflat cosine indexes.

**Status:** this path is written and reviewed but **not executed**, because no PostgreSQL
server or Docker is available on the development machine. Treat it as untested until it runs
on a real instance.

## 4. Production topology

```nginx
server {
  listen 443 ssl;
  server_name compass.example.edu;

  root /srv/compass/frontend/dist;
  location / { try_files $uri /index.html; }

  location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 300s;   # tutor calls can take 30 s
  }
}
```

- Bind uvicorn to `127.0.0.1` only.
- Keep Ollama on `127.0.0.1:11434`; never proxy it.
- Set `CORS_ORIGINS=https://compass.example.edu`.
- Set a strong `JWT_SECRET` (32+ random bytes) and rotate it on staff changes.

## 5. Scheduler

The sync runs every 30 minutes from the API process, guarded by `data/.sync.lock`. With more
than one worker, replace the lock with a PostgreSQL advisory lock, or disable the in-process
scheduler (`SCHEDULER_ENABLED=false`) and call `POST /api/v1/opportunities/sync` from cron
with a service token.

## 6. Backups

- PostgreSQL: nightly `pg_dump -Fc`, 14-day retention.
- `data/knowledge/` and `data/*.json`: versioned in git.
- `models/minilm`: re-downloadable; not backed up.

## 7. Health checks

| Check | Expected |
| --- | --- |
| `GET /api/v1/health` | `{"status":"ok","database":"ok","ollama":"up"}` |
| `GET /api/v1/health/models` | `qwen3:4b`, `all-MiniLM-L6-v2`, 384 dims |
| `GET /api/v1/opportunities/sources` | `health: healthy`, recent `last_success_at` |

If `ollama` is down, every non-AI feature still works; the tutor returns 503.

## 8. Resource notes

- Qwen3 4B uses ~3.2 GB of VRAM. The Studio scene needs ~300 MB. Running both is fine on
  8 GB, but tutor latency rises (measured 9.1 s → 28.4 s).
- MiniLM on CPU adds ~50 ms per query embedding.
- The first tutor call after a restart takes ~87 s while the model loads.

## 9. Rollback

1. `alembic downgrade -1` for the last migration (the pgvector migration is reversible).
2. Restore the previous `frontend/dist` build.
3. Restart uvicorn.

## 10. What is not production-ready

- SQLite is a development database; do not run the demo on it with real student data.
- No TLS termination inside the app.
- No container image is provided (Docker is unavailable on the development machine).
- No CI pipeline.
