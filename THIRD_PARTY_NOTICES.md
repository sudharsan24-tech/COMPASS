# Third Party Notices

COMPASS — Student Industry Roadmap, by Team Forward Praxis.

COMPASS contains original source code. It does not include copied source or
assets from the reference repositories in `reference/`, except the MIT-licensed
Lumen template, whose original 3D scene is integrated in
`frontend/src/components/LumenScene.tsx`, and the MIT-licensed Particle
Manipulator, whose particle engine is integrated in
`frontend/src/components/ParticlePreloader.tsx`. Both are used with attribution
under their MIT licences. Other repositories were read for architectural
understanding. This file records the licenses of reference material and of the
runtime dependencies.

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
| MiddleSugar7000/lumen-saas-landing-page-template (`reference/lumen/lumen-saas-landing-page-template`, by Vantle) | MIT (c) 2026 MiddleSugar7000 | Design reference for floating pill nav, serif-italic display type, telemetry strip and pill buttons. The original Lumen 3D scene from `js/scene.js` (liquid chrome core with simplex-noise displacement, glass halo ring shader, chrome orbits and beads, 11,000-point halo/globe/fabric particle field, six-softbox PMREM environment, bloom post-processing, adaptive quality and pointer-driven motion) is integrated into `frontend/src/components/LumenScene.tsx` and uses the original dark backdrop `#07080b` and ember accent `#ff6a2b`. Only the container sizing and pointer-coordinate mapping were adapted. MIT notice below. No Lumen branding, copy, fonts-as-assets or imagery are used. |
| kvik0802/particle-manipulator (`reference/particle-manipulator`, by Naini Vivekanand) | MIT (c) 2026 Naini Vivekanand | Cinematic 3D particle preloader. The original engine from `frontend/index.html` is integrated into `frontend/src/components/ParticlePreloader.tsx`: 150,000-point (80,000 on compact/touch) single-draw-call `THREE.Points`, cloud/sphere/text geometry generators, GLSL particle and background shaders, spring morph with per-particle delays, canvas pixel text sampling, view-plane raycast cursor repulsion, click burst, auto-rotation, adaptive quality and its 2–3 phase timing structure. Presentation is adapted to the COMPASS 50:40:10 palette and white stage: premultiplied alpha blending replaces additive blending, starfield/bloom/motion trails are omitted, colours are indigo/ember/teal for the sphere and near-black for the wordmark, and an exit dispersion, reduced-motion fallback and resource cleanup are added. MIT notice below. |

Lumen template MIT licence text (retained as required):

```
MIT License

Copyright (c) 2026 MiddleSugar7000 (https://middlesugar7000.xyz)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Particle Manipulator MIT licence text (retained as required):

```
MIT License

Copyright (c) 2026 Naini Vivekanand

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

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
