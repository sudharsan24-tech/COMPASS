# COMPASS — Student Industry Roadmap

**From Education to Industry.**

COMPASS is a student-to-industry intelligence platform. It connects academic
learning, practical competency, career roles, live opportunities and placement
readiness in one continuous journey.

Built by **Team Forward Praxis**.

---

## What works today

| Area | Status | Evidence |
| --- | --- | --- |
| Authentication with student / faculty / placement officer roles | Tested | 14 API tests, role 403 checks |
| Curriculum structure (institution → department → regulation → semester → subject → unit → concept) | Tested | smoke, catalog API |
| AI study companion (local Qwen3 through Ollama, RAG over the knowledge base) | Tested | 6/6 RAG cases, 9-30 s latency |
| Evidence records (projects, GitHub links, faculty rubric reviews), provenance and confidence | Tested | ready evidence, self-reports capped, 37 tests |
| Dedicated concept assessments | Removed in V2 | historical tables/rows kept read-only; `/assessments*` returns 404; evidence records replace them |
| Skill profile with evidence levels and recency | Tested | self-report capped, weak-evidence note |
| Career role readiness with explainable weighted skill coverage | Tested | per-skill classification in the API |
| Skill-gap analysis and prerequisite-aware roadmap graph | Tested | gap priority and cycle tests |
| Opportunity sync from Greenhouse public job board API, 30 minute scheduler | Tested | 921 active listings, sync run log |
| Campus placement drives with eligibility rules | Tested | 6 eligible students with reasons |
| Evidence-supported resume with approval workflow, PDF export | Tested | approval 200, 3.4 kB PDF |
| DOCX export | Implemented | route present, not exercised |
| Interview practice with rubric evaluation | Implemented | routes and rubric tests; full session not run |
| Student analytics, faculty aggregate analytics | Tested | cohort 6, suppression flag |
| COMPASS Studio 3D workspace entered from the interactive globe, connected to the same data | Tested | globe entry, station panels with live data, High mode 2880×1800 buffer at 1440×900 |
| Light, Lumen-inspired design language (landing, shell, dashboard) | Implemented | landing + dashboard checked in Chromium; see `docs/V2_REFINEMENT_REPORT.md` |
| PostgreSQL + pgvector | Blocked | migration written, never executed |

Detailed status and known limits: `docs/FEATURE_MATRIX.md` and
`docs/KNOWN_LIMITATIONS.md`.

---

## Requirements

- Python 3.12 with the project virtual environment in `.venv`
- Node.js 20 or newer
- Ollama with the `qwen3:4b` model pulled
- MiniLM model in `models/minilm` (already present)
- PostgreSQL 16 with pgvector **for production** (see below)

## Setup

### 1. Python environment

Dependencies are already installed in `.venv`. To rebuild:

```bash
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
```

> SQLAlchemy is pinned to 1.4.54. The 2.x wheels ship a compiled extension that
> Windows Application Control blocks on this machine. 1.4.54 runs fully in pure
> Python with no security policy change. See `docs/KNOWN_LIMITATIONS.md`.

### 2. Configuration

```bash
cp .env.example .env
```

Edit `.env` if needed. Defaults work for a local run.

### 3. Database

The default `DATABASE_URL` is SQLite (`sqlite:///./data/compass.db`) so the app
runs without a server. The PostgreSQL schema, including 384 dimension pgvector
columns, is the production target:

```bash
# after installing PostgreSQL 16 and the vector extension
psql -d compass -c 'CREATE EXTENSION IF NOT EXISTS vector;'
# set DATABASE_URL=postgresql+psycopg2://user:pass@localhost:5432/compass
.venv/Scripts/python.exe -m alembic upgrade head
```

Migration `0002_pgvector` adds `vector(384)` columns and ivfflat indexes. Note
that retrieval in the running application scores embeddings in NumPy, so the
pgvector columns are available for SQL-side search but are not yet the query
path. This is stated in `docs/KNOWN_LIMITATIONS.md`; the PostgreSQL path has not
been executed on this machine.

### 4. Seed

```bash
.venv/Scripts/python.exe -m backend.scripts.seed_all
```

This loads skills, 15 career roles, learning resources, a labeled sample
curriculum, demo students, faculty and placement officer accounts, and runs one
Greenhouse sync if the network is available.

Demo accounts (password `Compass@2026`):

| Role | Email |
| --- | --- |
| Student | `student@compass.demo` |
| Student | `priya@compass.demo` |
| Faculty | `faculty@compass.demo` |
| Placement officer | `placement@compass.demo` |

All demo student records are labeled `is_demo = true`. Greenhouse listings are
real listings from the public API.

### 5. Run

```bash
# backend
.venv/Scripts/python.exe -m uvicorn backend.app.main:app --port 8000

# frontend (separate shell)
cd frontend && npm run dev
```

Open `http://127.0.0.1:5173`. API docs: `http://127.0.0.1:8000/docs`.

### 6. Tests

```bash
# unit and API tests (37); disable the in-process scheduler so it does not
# hold the SQLite file during the run
RUN_SCHEDULER_IN_API=false .venv/Scripts/python.exe -m pytest backend/tests -q

# live checks; the API must be running on 127.0.0.1:8000
.venv/Scripts/python.exe scripts/smoke.py          # 16 API checks
.venv/Scripts/python.exe scripts/journey_check.py  # evidence/project -> resume -> PDF, retired assessments = 404
.venv/Scripts/python.exe scripts/eval_rag.py       # 6 RAG cases (needs Ollama)

# frontend
cd frontend && npx tsc -b && npm run build
```

---

## Project layout

```
COMPASS/
  backend/          FastAPI application, algorithms, AI, jobs, tests
  frontend/         React + TypeScript + Vite, standard UI and Studio
  data/             Curriculum, knowledge, career roles, resources, seed
  docs/             Architecture, algorithms, audit, design system, test report
  models/minilm/    Local MiniLM embedding model
  reference/        Third-party reference repositories (not part of the app)
  scripts/          Utility scripts
```

## Documentation

- `docs/V2_REFINEMENT_REPORT.md` — V2 redesign report (reference, changes, verification, limits)
- `docs/REFERENCE_AUDIT.md` — audit of every reference repository (including Lumen)
- `docs/ARCHITECTURE.md` — system design and deliberate deviations
- `docs/DATABASE_SCHEMA.md` — 47 tables and relationships
- `docs/ALGORITHMS.md` — every algorithm with inputs, outputs and limits
- `docs/FEATURE_MATRIX.md` — feature-by-feature status
- `docs/AI_RAG_PIPELINE.md` — retrieval pipeline and evaluation cases
- `docs/API_CONTRACTS.md` — REST endpoints
- `docs/DATA_SOURCES.md` — live sources, authored data, what is not integrated
- `docs/UI_UX_DESIGN_SYSTEM.md` — visual language
- `docs/COMPASS_STUDIO.md` — 3D workspace
- `docs/SECURITY_AND_PRIVACY.md` — threat model and controls
- `docs/TEST_REPORT.md` — measured results
- `docs/RESEARCH_AND_VALIDATION.md` — sources and what was not measured
- `docs/DEPLOYMENT_GUIDE.md` — local and production setup
- `docs/DEMO_GUIDE.md` — 12-minute demonstration script
- `docs/KNOWN_LIMITATIONS.md` — honest gaps
- `THIRD_PARTY_NOTICES.md` — licenses and attribution

## License and attribution

Original code by Team Forward Praxis. Reference repositories are MIT licensed
where noted, and none of their code is copied into COMPASS. See
`THIRD_PARTY_NOTICES.md`.
