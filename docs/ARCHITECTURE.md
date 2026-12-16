# COMPASS Architecture

COMPASS is one application with two interaction modes: the standard web interface and
COMPASS Studio. Both read and write the same database through the same API. There is no
second data layer for the 3D room.

## 1. System overview

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Browser                                                                  │
│  React 18 + TypeScript + Vite                                            │
│  ├── Standard interface (React Router, TanStack Query, Recharts, React Flow)│
│  └── COMPASS Studio (React Three Fiber, Drei, GSAP)  ← lazy chunk         │
│  Zustand auth store · typed API client (src/services/api.ts)             │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │  /api/v1  (JSON, Bearer JWT)
┌───────────────────────────────▼──────────────────────────────────────────┐
│ FastAPI (backend/app)                                                    │
│  api/routes: auth, catalog, students, academics, career, institution     │
│  services:   skills, competency, careers, curriculum, assessment,        │
│              interview, resume, documents, analytics, placement,         │
│              notifications, opportunities/{greenhouse,sync,recommend}    │
│  algorithms: text, matching, readiness, gap, graph, eligibility,         │
│              ranking, dedupe, rubric, resume_quality                     │
│  ai:         embeddings (MiniLM), ollama (Qwen3 client), tutor (RAG)      │
│  rag:        ingest, retrieval                                           │
│  jobs:       APScheduler sync loop + lock file                           │
└──────┬──────────────────────────┬───────────────────────┬────────────────┘
       │ SQLAlchemy 1.4           │ HTTP                  │ HTTP
┌──────▼──────────────┐  ┌────────▼───────────┐  ┌────────▼────────────────┐
│ SQLite (dev)        │  │ Ollama             │  │ Greenhouse Job Board API│
│ PostgreSQL+pgvector │  │ qwen3:4b @11434    │  │ boards-api.greenhouse.io│
│ (production target) │  │ 4096 ctx, GPU      │  │ public, no key          │
└─────────────────────┘  └────────────────────┘  └─────────────────────────┘
       ▲
       │ sentence-transformers all-MiniLM-L6-v2 (./models/minilm, 384-d, CPU)
```

## 2. Backend layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| Configuration | `core/config.py` | Settings, absolute paths resolved from the project root, `DATABASE_URL`, Greenhouse board list, scheduler interval |
| Security | `core/security.py` | bcrypt password hashing, JWT issue/verify, token expiry |
| Dependencies | `core/deps.py` | `current_user`, `require_role(...)`, DB session |
| Models | `db/models.py` | 47 tables, one declarative `Base` |
| Schemas | `schemas.py` | Pydantic request/response models, strict typing |
| Algorithms | `algorithms/*` | Pure functions. No database, no network, no LLM. Unit tested. |
| AI | `ai/*` | MiniLM embeddings (loaded once), Ollama client with reasoning stripping, tutor orchestration |
| RAG | `rag/*` | Chunking, ingestion, hybrid retrieval with metadata filters |
| Services | `services/*` | Transactions and cross-module propagation |
| Routes | `api/routes/*` | HTTP surface, role checks, pagination |
| Jobs | `jobs/scheduler.py` | 30-minute opportunity sync, guarded by a lock file |

The dependency direction is one way: routes → services → algorithms/AI → models. Algorithms
never import services, so they stay testable in isolation.

## 3. Request lifecycle (example: assessment submission)

```
POST /api/v1/assessments/{id}/submit
  → deps: JWT → User → StudentProfile (ownership check)
  → services/assessment.submit()
      → algorithms/rubric.score_short_answer / MCQ check (deterministic)
      → services/competency.record_evidence()          # one transaction
          → student_skills upsert (level, status, confidence)
          → competency_evidence row (provenance)
          → services/resume.propose_update()           # pending suggestion
          → services/notifications.create()
      → commit
  → response: score, per-question result, awarded skills, new readiness
```

Readiness is never stored as a number that can drift. It is recomputed from
`student_skills` + `career_role_skills` on every read, so a change in evidence is visible
immediately in the dashboard, the roadmap, the opportunity ranking and Studio.

## 4. Frontend structure

```
frontend/src
├── App.tsx              routes + role guards + lazy Studio
├── components/Shell.tsx app frame, role-aware navigation
├── components/ui.tsx    design-system primitives (Card, Stat, Badge, Button, Field…)
├── pages/               20 route components
├── studio/              Studio.tsx (R3F room), stations.ts (object → feature map)
├── services/api.ts      typed fetch wrapper, token injection, error normalisation
├── stores/auth.ts       Zustand: token, user, role, login/logout
└── styles/              tokens.css, global.css
```

Server state lives in TanStack Query. Only authentication and the Studio panel selection
are client state. No business rule is duplicated in the frontend: eligibility, readiness
and ranking are computed by the API and rendered.

## 5. Data flow guarantees

1. **Single source of truth.** Every screen and every Studio object calls the same
   endpoints. Studio shows `dashboard`, `curriculum`, `opportunities`, `achievements`,
   `resume`, `roadmap` and `analytics` payloads.
2. **Evidence before proficiency.** `student_skills.status` moves
   `exposed → learning → self_reported → assessed → demonstrated → verified` only through
   a service that also writes `competency_evidence`.
3. **AI is advisory.** Qwen3 writes prose and feedback. It never writes a readiness score,
   an eligibility decision or a competency level. Those come from `algorithms/*`.
4. **Demo data is labelled.** Seeded students carry `is_demo = true` and the UI shows a
   "Demo account" badge.

## 6. Deployment topology (target)

```
nginx (TLS, static frontend)
  ├── /            → frontend/dist
  └── /api         → uvicorn (2 workers, 127.0.0.1:8000)
                       ├── PostgreSQL 16 + pgvector
                       └── Ollama (127.0.0.1:11434, not exposed)
```

The scheduler lock file (`data/.sync.lock`) prevents two workers from syncing at once.
For more than two workers, replace the lock with a PostgreSQL advisory lock (documented in
`DEPLOYMENT_GUIDE.md`).

## 7. Deliberate deviations from the directive

| Decision | Reason | Impact |
| --- | --- | --- |
| SQLite as the default local database | No PostgreSQL server or Docker on the development machine | Schema is portable; `alembic upgrade head` creates the same 47 tables on PostgreSQL. Cosine search runs in NumPy instead of pgvector. |
| SQLAlchemy 1.4.54 instead of 2.x | 2.x ships a native `_cache_key_cy` binary that Windows Application Control blocks | Pure-Python operation; no security setting changed. |
| No Neo4j | Not installed, not required | Skill graph is relational (`skill_prerequisites`) with Python traversal and cycle detection. |
| Procedural Studio geometry | No licensed room asset available | Original geometry, no third-party 3D assets, no licence risk. |
