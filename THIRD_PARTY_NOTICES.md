# Third Party Notices

COMPASS — Student Industry Roadmap, by Team Forward Praxis.

COMPASS contains original source code. It does not include copied source or
assets from the reference repositories in `reference/`, except the MIT-licensed
Lumen template, whose particle-globe shatter/landmask and glass-ring shader
ideas were adapted with attribution under its MIT licence. Other repositories
were read for architectural understanding. This file records the licenses of
reference material and of the runtime dependencies.

## Reference repositories consulted

| Repository | License | What was used |
| --- | --- | --- |
| trevsm/3D-Portfolio | MIT (c) 2022 Trevor Smith | Architecture study of a React Three Fiber room with object selection and camera focus. No code or assets copied. |
| CDAC-PROJECT-PGCP-AC-015/AI-POWERED-CAREER-GUIDANCE-SYSTEM | No license file | Architecture study only. |
| ojalp26/EduPath-AI-Tutor | MIT (c) 2025 ojalp26 | Architecture study only. |
| Shivendra1230/EduPath | No license file | Architecture study only. |
| nikhil-kumarrr/Skill-Route-India | MIT (c) 2026 Nikhil Kumar and contributors | Architecture study of prerequisite graph vocabulary. No code copied. |
| A-VISHAL/SkillBridge-AI | No license file | Architecture study only. |
| Ashi2806/ai-skill-gap-analyzer | No license file | Architecture study of alias based skill matching. No code copied. |
| jobspipe/ats-job-apis | MIT (c) 2026 JobsPipe | Public ATS endpoint facts (Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio, Workday) used to write the Greenhouse adapter. No code copied. |
| divyashishsingh211-max/careergraph-ai | No license file | Architecture study only. |
| R51052/internship-guidance-agent | No license file | Architecture study only. |
| kratos0718/pathforge | No license file | Architecture study only. |
| MiddleSugar7000/lumen-saas-landing-page-template (`reference/lumen/lumen-saas-landing-page-template`, by Vantle) | MIT (c) 2026 MiddleSugar7000 | Design reference for the COMPASS V2 light theme: floating pill nav, serif-italic display type, telemetry strip, specular pill buttons. The interactive globe's particle landmask, fresnel glass ring and PMREM studio environment are adapted (light palette, new shaders, pointer drag/click semantics) from `js/scene.js`. MIT notice retained here. No Lumen branding, copy, fonts-as-assets, or imagery are used. |

Full audit: `docs/REFERENCE_AUDIT.md`.

## AI models

| Component | License | Use |
| --- | --- | --- |
| sentence-transformers/all-MiniLM-L6-v2 | Apache-2.0 | Local sentence embeddings, 384 dimensions |
| Qwen3 4B (GGUF, Q4_K_M) via Ollama | Apache-2.0 (Qwen3 model licence) | Local text generation, tutoring, drafting |
| Ollama | MIT | Local model runtime |

Model weights are not redistributed in this repository. They are downloaded by
the operator into `models/minilm` and the Ollama store.

## Runtime libraries

Backend (installed in `.venv`):

- FastAPI, Starlette, Uvicorn — MIT
- SQLAlchemy 1.4.54 — MIT
- Alembic — MIT
- Pydantic, pydantic-settings — MIT
- PyJWT — MIT
- bcrypt — Apache-2.0
- PyMuPDF (fitz) — AGPL-3.0 or commercial. **See note below.**
- python-docx — MIT
- APScheduler — MIT
- httpx — BSD-3-Clause
- sentence-transformers, transformers, torch — Apache-2.0 / BSD-3-Clause
- NumPy — BSD-3-Clause
- scikit-learn 1.7.2 — BSD-3-Clause
- pytest — MIT

Frontend:

- React, React DOM — MIT
- React Router — MIT
- Three.js — MIT
- @react-three/fiber, @react-three/drei — MIT
- GSAP — standard "no charge" licence for this use, see gsap.com/licensing
- motion — MIT
- React Flow — MIT
- Recharts — MIT
- Zustand — MIT
- TanStack Query — MIT
- Vite, TypeScript — MIT / Apache-2.0

### PyMuPDF note

PyMuPDF is AGPL-3.0. It is used locally as a document parser for curriculum and
resume PDFs. If COMPASS is distributed as a network service to third parties,
the AGPL obligations apply to the combined work, or a commercial PyMuPDF licence
is required. This is recorded in `docs/KNOWN_LIMITATIONS.md`. The PDF extraction
layer is isolated in `backend/app/services/documents.py` so it can be replaced.

## Data sources

| Source | Terms | Use |
| --- | --- | --- |
| Greenhouse public job board API (`boards-api.greenhouse.io`) | Public, no key, subject to Greenhouse terms | Live external job listings, fetched with source attribution and timestamps |
| O*NET occupation data | CC BY 4.0 (US Department of Labor) | Reference for role competencies, cited as O*NET derived where used |

O*NET reflects the United States occupational framework. COMPASS does not claim
it represents the Indian job market. Role requirements in `data/career_roles`
are authored for COMPASS, informed by O*NET and public role descriptions, and
marked with a source note.

## Fonts and imagery

COMPASS loads Geist, Geist Mono and Instrument Serif (SIL Open Font License)
from Google Fonts with system fallbacks; no font files are bundled. No third-party
illustration or photographic asset is bundled. The Studio environment and all its
textures are built procedurally in code. The Studio room composition follows the
reference photograph supplied by the project owner.
