# Reference Repository Audit

Audit date: 2026-12-14
Location: `reference/` in the COMPASS project root
Method: repository structure, README, license files, dependency manifests and
key source files were read on disk. No repository was executed.

## Summary

Fourteen repositories are present. Twelve are application references, one
(`ats-job-apis`) is a documentation reference for public ATS job board APIs, and
one (`reference/lumen/lumen-saas-landing-page-template`) is the V2 visual design
reference. Five carry an explicit MIT license. The remaining eight have **no license
file**, so under default copyright they are readable for architectural study
only. COMPASS does not copy code or assets from any unlicensed repository. Where a
technique informed a design, `docs/ALGORITHMS.md` documents the independent
implementation; the MIT-licensed Lumen adaptations are recorded in
`THIRD_PARTY_NOTICES.md`.

| # | Repository | License | Reuse decision |
| --- | --- | --- | --- |
| 1 | 3D-Portfolio | MIT | Architecture study only; STUDIO geometry is original |
| 2 | AI-POWERED-CAREER-GUIDANCE-SYSTEM | None | Study only |
| 3 | EduPath-AI-Tutor | MIT | Study only |
| 4 | EduPath | None | Study only |
| 5 | Skill-Route-India | MIT | Study only |
| 6 | SkillBridge-AI | None | Study only |
| 7 | ai-skill-gap-analyzer | None | Study only |
| 8 | ats-job-apis | MIT | Endpoint documentation used, MIT attribution given |
| 9 | careergraph-ai | None | Study only |
| 10 | internship-guidance-agent | None | Study only |
| 11 | pathforge | None | Study only |
| 12 | (directory only, see each entry) | — | — |
| 13 | lumen/lumen-saas-landing-page-template | MIT | Visual language adapted; original 3D model integrated in `frontend/src/components/LumenScene.tsx` (V3); attribution in `THIRD_PARTY_NOTICES.md` |

Note: `pathforge` last commit is titled "bypass authentication locks and enable
offline demo data for deployment". COMPASS does not repeat that pattern. All
authentication in COMPASS is enforced on the server.

---

## 1. 3D-Portfolio

- **Source**: `github.com/trevsm/3D-Portfolio`, commit `690c184`, 2026-04-01.
- **License**: MIT, Copyright (c) 2022 Trevor Smith.
- **Purpose**: isometric bedroom portfolio. Click objects to open content.
- **Stack**: React 18, React Three Fiber 8, drei 9, react-spring 9,
  `@react-three/postprocessing`, `react-scripts`.
- **Implemented functionality**: single `iso-poly.gltf` scene (164 KB glTF plus
  478 KB bin) split into sub-components per object (`Computer`, `Books`,
  `Chair`, `Lamp`, `Clock`, `WallArt`, `Garbage`, `Glasses`, `Blinds`); a
  `CustomCamera` component that moves the camera to a preset when an object is
  selected; an `Overlay` modal that receives the content items from the clicked
  object; `useDetectGPU` to enable a noise effect only on higher GPU tiers.
- **Algorithms**: none beyond raycast picking through mesh `onClick` handlers.
- **Strengths**: clean split of one GLB into typed sub-components; simple
  "selected object sets camera target and overlay content" mechanism; GPU tier
  gate before post-processing; low asset weight.
- **Weaknesses**: CRA build, no keyboard access, no focus management, no
  reduced-motion handling, no asset disposal on unmount, single `pixelRatio`
  equal to the device ratio with no cap, model is one monolithic glTF.
- **Assets**: the glTF is authored by the repository owner and covered by the
  MIT code license; it is still a personal bedroom scene.
- **Reuse decision**: none. COMPASS Studio uses original procedural geometry
  because a bedroom does not match a student workspace, and because the scene
  composition (single isometric view, no modular room) does not scale to twelve
  interactive stations. Ideas adopted independently: GPU tier gating, camera
  focus on selection, overlay opened from a selected object, and a single
  grouped scene. See `docs/COMPASS_STUDIO.md`.

## 2. AI-POWERED-CAREER-GUIDANCE-SYSTEM (CareerAI)

- **Source**: `github.com/CDAC-PROJECT-PGCP-AC-015/...`, commit `8a838c6`.
- **License**: none in the repository. Study only.
- **Purpose**: career guidance for engineering students with a trained ML model,
  LLM guidance, mentor and session workflow.
- **Stack**: FastAPI backend, React frontend, scikit-learn model service,
  PostgreSQL, Docker Compose, Caddy.
- **Implemented functionality**: conversational assessment, a classifier that
  predicts the top three of 31 technology roles, LLM-generated guidance, mentor
  and course catalog, sessions, JWT auth.
- **Algorithms**: supervised classification over assessment answers. The model
  is trained on synthetic or collected assessment data; the repository does not
  validate the labels.
- **Strengths**: end-to-end role prediction with a fallback path when the LLM is
  unavailable; clear separation of an ML service.
- **Weaknesses**: a 31-class classifier over a small dataset is an opaque
  mapping from questionnaire answers to roles; no explanation of why a role was
  predicted; no evidence of competency; the label set is not reproducible from
  the repository.
- **Reuse decision**: none. COMPASS deliberately does **not** use an opaque
  classifier for role matching. It uses transparent weighted competency
  coverage (see `docs/ALGORITHMS.md`, algorithm 9). The transparent fallback
  and health-check idea is adopted.

## 3. EduPath-AI-Tutor

- **Source**: `github.com/ojalp26/EduPath-AI-Tutor`, commit `17178ad`.
- **License**: MIT, Copyright (c) 2025 ojalp26.
- **Purpose**: AI tutoring assistant with adaptive quizzes.
- **Stack**: Python, FastAPI, Google ADK multi-agent, Streamlit/Web UI.
- **Implemented functionality**: two agents (tutor and data manager), tool based
  communication, personalised explanation generation, quiz generation and
  evaluation, session state.
- **Strengths**: separation of tutoring and state tools; clear tool contract for
  quiz generation.
- **Weaknesses**: depends on a hosted model provider and Google ADK; quiz
  correctness is not validated against an answer key; no curriculum grounding;
  no evidence records.
- **Reuse decision**: none. COMPASS keeps a single local model, grounds answers
  in retrieved curriculum chunks, and separates generated questions from
  deterministic scoring. The "tutor tool + state tool" split informed the
  service boundaries in `backend/app/services/tutor.py`.

## 4. EduPath

- **Source**: `github.com/Shivendra1230/EduPath`, commit `df6b11e`.
- **License**: none. Study only.
- **Purpose**: adaptive multi-agent career coach.
- **Stack**: Streamlit, Python, multiple agents, services and data modules,
  tests.
- **Implemented functionality**: gap identification, resource selection,
  project suggestions, plan adaptation when the learner struggles.
- **Strengths**: explicit "what is missing, what to learn next" flow; separates
  agents by concern; includes tests.
- **Weaknesses**: Streamlit only, no role separation, no data persistence for
  evidence, no API surface.
- **Reuse decision**: none. The gating idea "regenerate the plan when evidence
  changes" is implemented as roadmap recomputation on every evidence event.

## 5. Skill-Route-India

- **Source**: `github.com/nikhil-kumarrr/Skill-Route-India`, commit `8a9bcee`.
- **License**: MIT, Copyright (c) 2026 Nikhil Kumar and contributors.
- **Purpose**: career navigator with a prerequisite graph, India focused.
- **Stack**: FastAPI, React 19 + TypeScript, Neo4j AuraDB, Gemini.
- **Implemented functionality**: role/skill/`DEPENDS_ON`/`REQUIRES`/`TEACHES`
  graph; skill gap calculation; roadmap generation; topological sort of skills;
  an explicit in-memory fallback store that reports `is_demo_mode` and the reason
  instead of silently pretending to be live; tests for graph and route guards.
- **Algorithms**: graph retrieval, skill gap over completed skill IDs,
  topological ordering (`store.topological_sort`), prerequisite path expansion
  (`DEPENDS_ON*1..20`).
- **Strengths**: the most honest fallback design in the set; it reports the data
  source and the reason for a fallback. Good graph vocabulary.
- **Weaknesses**: completion is self-reported (`selfReportedCompletion: true`),
  so gaps are optimistic; requires Neo4j and a hosted LLM; no evidence
  confidence.
- **Reuse decision**: none. COMPASS implements its own prerequisite graph over a
  relational schema (no Neo4j dependency) with cycle detection and topological
  prioritisation, and requires evidence rather than self-report. The
  "report the source and the reason" pattern is adopted for data-source
  transparency in the API responses.

## 6. SkillBridge-AI

- **Source**: `github.com/A-VISHAL/SkillBridge-AI`, commit `c0d4b90`.
- **License**: none. Study only.
- **Purpose**: skill bridge between students and roles.
- **Stack**: separate `backend` and `frontend` folders, `.bat` start scripts.
- **Implemented functionality**: role and skill matching, resume upload to an
  `uploads` folder.
- **Weaknesses**: uploaded files are stored on disk with no described validation
  or ownership check; no license; no tests.
- **Reuse decision**: none. COMPASS validates uploaded documents by size, MIME
  and magic bytes and never serves them back as static files.

## 7. ai-skill-gap-analyzer

- **Source**: `github.com/Ashi2806/ai-skill-gap-analyzer`, commit `16002b5`.
- **License**: none. Study only.
- **Purpose**: resume skill gap analysis and resume builder.
- **Stack**: Streamlit, pandas, sentence-transformers, OpenAI client, tenacity.
- **Implemented functionality**: `skills_links.py` role to skill catalog from
  `roles.csv`; `skill_matcher.py` word-boundary keyword fallback plus MiniLM
  cosine similarity with a hand-written `SKILL_ALIASES` map; `resume_builder.py`;
  `section_extractor.py`.
- **Algorithms**: regex word-boundary skill detection; MiniLM embedding
  similarity with `util.cos_sim`; alias expansion.
- **Strengths**: the alias approach is simple and effective; the fallback when
  the model is unavailable is deterministic.
- **Weaknesses**: alias collisions ("ml" vs "html"), no normalisation of the
  resume text before matching, no confidence, no evidence, OpenAI dependency.
- **Reuse decision**: none. COMPASS's matcher uses the same idea (canonical name,
  aliases, embeddings) with token-boundary rules, an alias precedence order and
  explicit confidence. See `docs/ALGORITHMS.md`, algorithms 6 and 7.

## 8. ats-job-apis

- **Source**: `github.com/jobspipe/ats-job-apis`, commit `80ebba0`.
- **License**: MIT, Copyright (c) 2026 JobsPipe.
- **Purpose**: documentation of public ATS job board endpoints.
- **Implemented content**: endpoints and quirks for Greenhouse, Lever, Ashby,
  SmartRecruiters, Workable, Recruitee, Personio and Workday, each called on
  2026-11-02. Notes that Greenhouse omits descriptions unless `?content=true`,
  that SmartRecruiters returns `200` with `totalFound: 0` for unknown companies,
  and that Workday needs a POST body.
- **Reuse decision**: endpoint facts used to implement COMPASS's Greenhouse
  adapter (`backend/app/services/opportunities/greenhouse.py`). MIT attribution
  recorded in `THIRD_PARTY_NOTICES.md`. No code copied.

## 9. careergraph-ai

- **Source**: `github.com/divyashishsingh211-max/careergraph-ai`, commit `b734420`.
- **License**: none. Study only.
- **Purpose**: career intelligence platform with assessments, GitHub evidence,
  mentorship, opportunities.
- **Stack**: FastAPI, SQLAlchemy, Alembic, PostgreSQL, Next.js frontend, Neo4j,
  MCP server, pytest including an end-to-end journey test.
- **Implemented functionality**: 17 services including `assessment_service`,
  `career_intelligence_service`, `github_service`, `matching_service`,
  `occupation_recommender`, `opportunity_service`, `resume_service`,
  `roadmap_service`, `skill_extractor`, `skill_gap_service`, `text_extractor`;
  import scripts for O*NET IT occupations and ESCO; an evaluation script for the
  recommender; rate limiting middleware; a broad test suite with a journey test.
- **Strengths**: the most complete architecture in the set; O*NET import; a
  recommender evaluation script; tests that cover the whole journey.
- **Weaknesses**: no license; requires Neo4j and hosted LLM keys; the breadth of
  services is greater than the documented test evidence for some of them.
- **Reuse decision**: none. The service boundaries informed COMPASS's layout, and
  the idea of an O*NET import script is reflected in `data/career_roles` source
  metadata. COMPASS's schema, algorithms and tests are written from scratch.

## 10. internship-guidance-agent

- **Source**: `github.com/R51052/internship-guidance-agent`, commit `39f97f6`.
- **License**: none. Study only.
- **Purpose**: internship discovery with a bounded AI assistant.
- **Stack**: FastAPI, MongoDB Atlas, JWT, React + Vite, agent tools.
- **Implemented functionality**: deterministic matching plus a bounded agent
  with tools `search_internships`, `compare_internships`,
  `explain_recommendations`, `skill_analysis`, `internship_details`; favorites;
  applications; sync command with timestamps.
- **Strengths**: tool-limited assistant (a good pattern against prompt
  injection); explicit deterministic matching before the LLM.
- **Weaknesses**: MongoDB with no license; the AI assistant can describe
  listings, which risks stale claims; no source health.
- **Reuse decision**: none. COMPASS keeps the AI out of eligibility decisions and
  uses a typed tool boundary for the tutor.

## 11. pathforge

- **Source**: `github.com/kratos0718/pathforge`, commit `4c3b72f`.
- **License**: none. Study only.
- **Purpose**: placement preparation platform for CSE students in India.
- **Stack**: Next.js 14, TypeScript, Supabase, Tailwind, FastAPI backend with
  `eval/` harness, RAG router, score router.
- **Implemented functionality**: readiness score from DSA progress, CGPA, course
  completion, projects and aptitude with per-role weights; a 60-entry curated
  resource list; a retrieval router; evaluation harness with `results_k3.json`;
  DSA and challenge seeding.
- **Algorithms**: weighted readiness score; RAG retrieval evaluation with
  `retriever` variants and metrics.
- **Strengths**: the readiness formula is explicit and per role; the eval harness
  reports k=3 results rather than claiming accuracy.
- **Weaknesses**: project score is a documented placeholder; readiness mixes
  CGPA (an academic mark) into a competency score; auth was disabled for a
  deployment, which COMPASS will not do.
- **Reuse decision**: none. COMPASS separates academic progress from competency
  readiness and does not include CGPA in role readiness. The evaluation harness
  structure informed `backend/app/scripts/evaluate.py`.

---

## 12. Lumen — SaaS landing page template (V3 model integration)

- **Source**: `reference/lumen/lumen-saas-landing-page-template`
  (`github.com/MiddleSugar7000/lumen-saas-landing-page-template`, by MiddleSugar7000 /
  Vantle).
- **License**: MIT, Copyright (c) 2026 MiddleSugar7000 (`LICENSE` read on disk).
- **Purpose**: free SaaS / AI landing page template for a fictional AI inference cloud.
- **Stack**: plain HTML, CSS, JS (no build), Three.js r170, GSAP + ScrollTrigger, Lenis.
- **Components studied**:
  - `index.html` — section order, floating pill nav, launch badge, hero typography,
    telemetry strip, footer wordmark.
  - `css/style.css` — tokens, serif-italic accent in headings, hairline cards,
    specular pill buttons, grain overlay, spacing and radii.
  - `js/main.js` — GSAP reveal, counters, Lenis smooth scroll (scroll motion itself
    was not copied; COMPASS pages are task views).
  - `js/scene.js` — particle landmask generation, fresnel glass ring, orbit rings,
    halo, PMREM environment probe, adaptive quality gate.
  - `README.md`, `LICENSE`.
- **What COMPASS adapted**: the light-theme visual language (pill nav, launch
  badge, Geist + Instrument Serif italic display type, telemetry strip, specular
  pill buttons, hairline cards, grain overlay, giant footer wordmark) on the
  landing page, app shell, dashboard and sign-in; and, from `js/scene.js`, the
  particle-globe landmask, glass-ring shader and PMREM studio environment, with a
  lightened palette, rewritten shaders and new drag/click/Enter interaction as the
  Studio entry. Attribution is in `THIRD_PARTY_NOTICES.md`.
- **V3 integration**: the original `js/scene.js` 3D scene is now integrated
  directly in `frontend/src/components/LumenScene.tsx` (MIT, licence text in
  `THIRD_PARTY_NOTICES.md`). It keeps the original geometry (simplex-displaced
  chrome sphere, glass halo torus, chrome orbits and beads, 11,000/6,000-point
  halo/globe/fabric field), shaders, PMREM softbox environment, `EffectComposer`
  + `UnrealBloomPass` + `OutputPass` pipeline, ACES tone mapping, dark `#07080b`
  backdrop, ember `#ff6a2b` accent, adaptive quality gate and pointer-driven
  motion. Embedding changes only: the scene renders into its own canvas, the
  camera distance fits the whole model into its panel, pointer coordinates are
  relative to the canvas and the pointer returning to idle on leave; a
  fixed seed (20261216) makes the particle layout stable. No scroll-driven
  morph states are used; both pages show the original hero pose.
- **What COMPASS did not take**: Lumen branding, product copy, imagery, logos,
  ScrollTrigger story, Lenis smooth scroll or font files. The Studio room is
  original procedural geometry.
- **Reuse decision**: visual language adapted + MIT-licensed 3D model integrated
  with its licence notice retained.

---

## 13. Particle Manipulator — cinematic 3D preloader

- **Source**: `reference/particle-manipulator`
  (`github.com/kvik0802/particle-manipulator`, by Naini Vivekanand).
- **License**: MIT, Copyright (c) 2026 Naini Vivekanand (`LICENSE` read on disk).
  The reference checkout was left unchanged.
- **Stack**: one HTML file with Three.js 0.164.1, GLSL, OrbitControls, lil-gui;
  optional Flask backend for metadata only.
- **Actual implementation inspected** (`frontend/index.html`):
  - **GPU particle rendering**: `THREE.Points` with 150,000 vertices and a
    `ShaderMaterial`; the geometry stores positions in `aStart`/`aEnd`, the
    built-in `position` attribute is unused. One draw call per frame.
  - **Distribution**: `cloud()` (filled spherical cloud, cube-root radial
    falloff), `sphere()` (Fibonacci sphere, radius 4.2) and shape generators;
    the initial page load starts on the cloud and morphs to the sphere.
  - **GLSL shaders**: vertex shader with spring interpolation, 3D value-noise
    arc flight, idle sine wobble, slow global drift, cursor repulsion and
    twinkle; fragment shader draws a soft core/specular/halo Gaussian point;
    additive blending, no depth write.
  - **Morphing**: per-particle `aDelay` stage offset, `spring(t)` overshoot,
    `uProgress` 0→1; before each morph the current interpolated positions are
    baked into `aStart`.
  - **Text transformation**: `textPts()` draws the word into a hidden 1024×512
    canvas, samples alpha > 120 every 2 px, and scatters particles across the
    filled glyph pixels with 3D thickness. There is no HTML text swap.
  - **Cursor interaction**: pointer normalized over the window, raycast onto a
    camera-facing plane through the origin, `uMouse3D` lerped at 0.1 per frame,
    inverse-square repulsion within radius 5, plus a decaying click burst.
  - **Camera and rendering**: perspective camera FOV 60 at z = 11, OrbitControls
    auto-rotate with damping, 150,000 particles, pixel ratio capped at 2,
    antialiasing on, Reinhard tone mapping, EffectComposer with RenderPass →
    UnrealBloomPass → AfterimagePass (damp 0.92) → OutputPass, and an 8,000-point
    starfield.
  - **Performance controls**: after 60 slow frames (>33 ms) pixel ratio is set
    to 1 and trails are disabled. There is no GPU simulation shader: all physics
    are analytic in the vertex shader; the CPU only runs a 150k bake loop per
    morph.
- **What COMPASS reused directly**: the particle count, single-draw-call points
  system, geometry generators, cloud → sphere → text sequence, spring/delay
  morph, GLSL helper noise, particle sprites, text pixel sampler, raycast cursor
  physics, click burst, auto-rotation camera, adaptive DPR idea and timing
  structure. See `frontend/src/components/ParticlePreloader.tsx`.
- **What COMPASS adapted**: particles use premultiplied alpha on a white stage
  instead of additive glow on black; starfield, bloom and motion trails are
  omitted because they depend on a dark background; the palette is COMPASS
  indigo `#4b44d6`, ember `#ff6a2b`, teal `#0f8f83` for the sphere and
  near-black `#111111` for the COMPASS wordmark; at most 150,000 particles are
  used on desktop and 80,000 on compact/touch screens; the drawing buffer is
  budgeted to true 4K (not a CSS upscale); camera distance is fitted to the
  viewport for both sphere and word; wordmark wobble is reduced and cursor
  force softened so the letters stay sharp; pointer tilt and leave-to-idle are
  added; seeded randomness (20261217) keeps layouts stable; timings are
  blink-free stages (emerge, orbit, brand, hold, exit dispersion); boot gating,
  reduced-motion fallback, WebGL-failure fallback and full GPU cleanup are added.
- **What COMPASS did not take**: lil-gui controls, Flask metadata API, shape
  buttons, text input bar, neon shape palette, starfield, bloom, trails,
  Space Grotesk font or any branding.
- **Reuse decision**: original engine integrated directly with its MIT notice
  retained in `THIRD_PARTY_NOTICES.md`.

---

## Environment verification

| Check | Result |
| --- | --- |
| Python | 3.12.0 in `.venv` |
| Key packages | sentence-transformers 6.3.0, torch 2.15.0, numpy 2.5.5, scikit-learn 1.7.2 (preserved), transformers 5.27.1 |
| SQLAlchemy | 1.4.54 (2.x C extension blocked by Application Control) |
| MiniLM | `models/minilm` complete, loads with `local_files_only=True`, 384 dimensions |
| Ollama | reachable on `:11434`, `qwen3:4b` present (Q4_K_M, 4.0B) |
| Node / npm | 26.13.0 / 11.20.0 |
| PostgreSQL | **not installed**; no `psql`, no Docker |
| GPU | not queried by this audit; Ollama reports GPU model in use |

## Compatibility decisions taken

1. **No Neo4j.** The skill graph lives in relational tables with adjacency lists
   and is traversed in Python. This removes a hosted service and keeps one
   source of truth.
2. **No hosted LLM or embedding API.** MiniLM runs locally, Qwen3 runs through
   local Ollama.
3. **SQLAlchemy 1.4.54.** Forced by Windows Application Control blocking the 2.x
   compiled extension. Pure Python, no security policy change.
4. **SQLite default, PostgreSQL target.** No PostgreSQL server exists on the
   machine. The schema and migrations target PostgreSQL with pgvector; SQLite is
   the local runtime so the product is demonstrable. Cosine search is
   implemented identically in both paths. This is documented, not silent. See
   `docs/KNOWN_LIMITATIONS.md`.
5. **Original Studio geometry.** No third-party 3D asset is redistributed.
