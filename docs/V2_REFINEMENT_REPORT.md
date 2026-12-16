# COMPASS V2 Refinement Report

Date: 2026-12-16. The V2 code was committed by the workspace as `58699c6
"Initial commit"` after `380aeb6 "Baseline before COMPASS V2 refinement"`; the doc
updates + deletions listed below are uncommitted on top of `58699c6`.

## 1. Design reference

- **Reference repository**: `reference/lumen/lumen-saas-landing-page-template`
  (`github.com/MiddleSugar7000/lumen-saas-landing-page-template`, by
  MiddleSugar7000 / Vantle), plain HTML/CSS/JS + Three.js r170 + GSAP + Lenis.
- **Licence check**: `LICENSE` read on disk — MIT, Copyright (c) 2026
  MiddleSugar7000. Attribution added to `THIRD_PARTY_NOTICES.md`; fonts note and
  procedural-texture note also updated. No unlicensed repository was used.
- **Components studied**: `index.html` (section order, floating pill nav, launch
  badge, hero, telemetry strip, footer wordmark), `css/style.css` (tokens,
  serif-italic accent, hairline cards, specular pill buttons, grain, radii),
  `js/main.js` (GSAP reveals/counters, Lenis — motion not copied), `js/scene.js`
  (particle landmask, fresnel glass ring, orbit rings, halo, PMREM environment,
  adaptive quality), `README.md`, `LICENSE`.
- **Not taken**: Lumen branding, copy, images, logos, ScrollTrigger story, Lenis
  smooth scroll, font files.

## 2. Design and colour changes

- Light theme tokens in `frontend/src/styles/tokens.css`: bg `#F7F9FC`, bg-2
  `#EDF2F8`, text `#14213D`, text-2 `#526078`, accent `#635BFF`, teal `#14B8A6`,
  warm `#FF805D`, surface `#FFFFFF`, hairline borders. AA contrast checked for
  text and primary buttons.
- Typography: Geist (headings/body), Instrument Serif italic accent inside
  headings, Geist Mono for labels/telemetry. Loaded via Google Fonts with system
  fallbacks in `index.html`; no font files bundled.
- Lumen patterns: `.lumen-nav` floating pill nav, `.launch` badge, serif-italic
  hero, `.telemetry` strip, specular pill buttons, hairline cards, `.grain`
  overlay, giant `.wordmark` footer, `.route-hero` for app pages.
- `Login.tsx` rebuilt as the Lumen-style landing (pill nav, launch badge, hero
  "Your education has a *destination.*", globe, telemetry strip, sign-in card,
  three principle cards, wordmark footer; no dark panels).
- `Shell.tsx` restyled light; old sidebar/topbar/dashboard Studio buttons removed.
- Dashboard and the other pages updated to light `.route-hero` surfaces; Analytics
  shows Projects + Interview practice instead of assessments; Roadmap CTA and
  Faculty views updated for the evidence workflow.

## 3. Globe integration

- New `frontend/src/components/Globe.tsx`: particle landmask sphere, fresnel
  glass ring, orbit rings, halo and PMREM environment adapted from Lumen
  `js/scene.js` (MIT), lightened palette, rewritten shaders.
- **Entry behaviour**: on `/` (signed-in student) the globe is the only Studio
  entry. Drag rotates; click or Enter/Space opens `/studio` with a short
  transition. Visitors who are not signed in are sent to the sign-in card. On
  `/login` the globe is decorative and states "Sign in to enter your workspace".
- Accessibility: `role="button"`, `tabIndex=0`, `aria-label`, pointer threshold
  so drags do not trigger clicks; GPU resources disposed on unmount (geometries,
  materials, points, PMREM render target).
- Measured layout check: landing at 1440×900 rendered the hero, telemetry strip
  and sign-in section; dashboard at 720 px stacked the hero as designed.

## 4. Studio camera

- **Root causes of the old mis-framing**: camera positions were hand-tuned
  presets relative to object origins and ignored the object's real world-space
  bounds, its front direction, viewport aspect, and whether a tween was still
  running; the spring interpolation was not killed on re-selection; nothing
  clamped the camera to the room; narrow viewports cropped stations.
- **Fix** (`Studio.tsx` `computeGoal` + `CameraRig`):
  - `goalBox.setFromObject(object)` gives the real centre and bounding sphere;
    `anchor` and optional `lookLift` adjust the target.
  - `distance = max(minDistance, max(radius/sin(vFov/2), radius/sin(hFov/2)) * 1.06 * zoom + 0.1)`,
    so horizontal and vertical framing both fit.
  - `goal = target + front * distance`, clamped to `ROOM_BOUNDS`; overview is
    `ROOM_VIEW` (`[1.15, 2.5, 6.35]` → `[-0.2, 1.45, -1.35]`).
  - GSAP tween 1.15 s to a station / 0.95 s back, previous tween killed,
    overwrite true; `prefers-reduced-motion` → 0.01 s.
- **Per-station configuration** (`studio/stations.ts`): 12 stations with
  `anchor`, `front`, `minDistance`, optional `zoom`/`lookLift`. Front-facing
  stations on the back wall use `front [0,0,1]`; left-wall `frame` `[1,0,0]`;
  right-wall `vision` and `trophy` `[-1,0,0]`; `computer` uses `zoom 0.68`.
  `bench` is now the Project workbench (projects and practical evidence).

## 5. Monitor desktop

- **Root cause**: the old `<Html transform distanceFactor={2.4}>` mapped 220 px of
  content to 1.32 m on a screen plane that is 1.0 m wide, and the content had no
  bounded layout, so it overflowed the monitor.
- **Fix** (`studio/DesktopScreen.tsx` + `.desktop-screen` CSS): fixed 640 × 360
  layout with `distanceFactor={0.625}` (640 px = 1.0 m, 360 px = 0.5625 m),
  `overflow: hidden`, internal scroll, live tutor chat.

## 6. Geometry and materials

- New `studio/Room.tsx` and `studio/textures.ts`: bright home-office benchmark —
  oak L-desk by a window with wooden blinds, monitor, white/grey chair, white
  floating shelves with plants and books, floor lamp, grey daybed, beige rug,
  dark floor; procedural normal/roughness textures, PBR materials, soft shadows.
- `StudioEnvironment` builds a PMREM probe from emissive panels (no HDRI, no
  `RoomEnvironment` import). ACES Filmic tone mapping, exposure 1.02.
- Quality modes Performance / High / Ultra with DPR bounds, shadow map sizes and
  MSAA; adaptive resolution scale; `frameloop` is `always` only during camera
  motion or hover, else `demand`.

## 7. Verification actually performed

| Check | Result |
| --- | --- |
| Backend tests | `RUN_SCHEDULER_IN_API=false .venv/Scripts/python.exe -m pytest backend/tests -q` → **37 passed**, 1 warning |
| Live smoke | `scripts/smoke.py` → **16 / 16** checks (includes retired assessments 404) |
| Frontend typecheck | `npx tsc --noEmit -p tsconfig.json` → exit 0 |
| Frontend build | `npm run build` → built in 11.6 s; `three-*.js` 840.1 kB (227.6 kB gzip), `Studio-*.js` 125.3 kB (42.6 kB gzip), CSS 33.2 kB (8.05 kB gzip) |
| Studio High mode, 1440 × 900 CSS, Chromium | drawing buffer **2880 × 1800 px**, DPR 2.0 (read from `gl.domElement` via the HUD/evaluate) |
| Landing in Chromium | pill nav, hero, telemetry strip, sign-in card rendered; fonts loaded |
| Studio panel in Chromium | Calendar station focused; panel showed live student data and **Open Deadlines** |

### Not verified
- **V2 fps and V2 concurrent tutor latency were not measured.** The preview tab
  became hidden (rendering paused) before those measurements. Historical V1
  numbers: 144 fps on the RTX 5050; tutor 28.4 s with Studio open vs 9.1 s closed.
- Full-viewport "after" screenshots at 1440 × 900 could not be captured
  reliably: the preview panel captured 556 px of the 1440 px viewport. Existing
  captures: `docs/assets/v2-dashboard.png` (globe entry at 720 px layout),
  `docs/assets/v2-studio-calendar.png` (Calendar station + panel, partial
  viewport). Before screenshots: `docs/assets/studio.png`,
  `docs/assets/studio-room.png`, `docs/assets/dashboard.png`.
- Studio visual quality of the full room overview was not reviewed at 1440 px in
  this session (only the calendar station crop and earlier runs).
- No accessibility audit (axe/screen reader), no mobile device test, no
  Playwright suite.
- PostgreSQL path not tested; SQLite unchanged.

## 8. Performance and AI contention

- Rendering is on-demand (`demand`) except while the camera moves or a station is
  hovered, which frees the GPU for Qwen3 between interactions.
- DPR bounds: Performance 0.7–1.0, High 1.0–2.0, Ultra 1.25–3.5 (targets 2160-px
  buffer height). Adaptive scale 0.55–1.0 in steps of ×0.85 down / ×1.1 up.
- Actual render resolution confirmed: **2880 × 1800** (High, 1440 × 900 CSS,
  DPR 2.0). Performance and Ultra buffers were not read in this session.
- Tutor latency under load: not re-measured in V2 (see section 7).

## 9. Assessment removal and preserved evidence

- Removed: `frontend/src/pages/Assess.tsx`, route and nav entry;
  `backend/app/services/assessment.py`; assessment routes in
  `backend/app/api/routes/academics.py`; `AssessmentSubmit` and
  `GenerateAssessmentRequest` schemas. `/assessments*` returns 404
  (`test_retired_assessment_routes_are_gone`).
- Analytics/dashboard: no `assessments` key, `evidence_stats` replaces
  `assessment_stats`, next action `project` replaces `assessment`
  (`test_dashboard_has_no_active_assessment_metrics`).
- Preserved: historical `assessments`, `assessment_questions`,
  `assessment_attempts` tables and rows are untouched (no migration drop, no
  reseed); existing `competency_evidence` rows remain and still count toward
  readiness. Self-reports remain weak evidence and capped. No evidence was
  invented or re-scored.
- Studio: the bench station now opens Projects and practical evidence.

## 10. Modified files

Backend/tests/scripts: `backend/app/api/routes/academics.py`,
`backend/app/api/routes/students.py`, `backend/app/db/models.py`,
`backend/app/schemas.py`, `backend/app/services/assessment.py` (deleted),
`backend/app/services/analytics.py`, `backend/app/services/competency.py`,
`backend/tests/test_api.py`, `scripts/journey_check.py`, `scripts/smoke.py`,
`data/scheduler.lock` (runtime artefact).

Frontend: `frontend/index.html`, `frontend/src/App.tsx`,
`frontend/src/components/Shell.tsx`, `frontend/src/pages/Analytics.tsx`,
`frontend/src/pages/Assess.tsx` (deleted), `frontend/src/pages/Dashboard.tsx`,
`frontend/src/pages/Faculty.tsx`, `frontend/src/pages/Login.tsx`,
`frontend/src/pages/RoadmapPage.tsx`, `frontend/src/pages/Skills.tsx`,
`frontend/src/studio/Studio.tsx`, `frontend/src/studio/stations.ts`,
`frontend/src/styles/global.css`, `frontend/src/styles/tokens.css`,
`frontend/src/types.ts`, new `frontend/src/components/Globe.tsx`,
`frontend/src/studio/DesktopScreen.tsx`, `frontend/src/studio/Room.tsx`,
`frontend/src/studio/textures.ts`.

Docs: `THIRD_PARTY_NOTICES.md`, `README.md`, `docs/REFERENCE_AUDIT.md`,
`docs/COMPASS_STUDIO.md`, `docs/UI_UX_DESIGN_SYSTEM.md`,
`docs/FEATURE_MATRIX.md`, `docs/DEMO_GUIDE.md`, `docs/API_CONTRACTS.md`,
`docs/TEST_REPORT.md`, `docs/V2_REFINEMENT_REPORT.md` (this file), plus
`docs/assets/v2-dashboard.png`, `docs/assets/v2-studio-calendar.png`.

## 11. Remaining defects and open decisions

- Stale docs not fully rewritten: `docs/ALGORITHMS.md` (A17 assessment
  evaluation),
  `docs/DATABASE_SCHEMA.md` (assessment tables are now historical),
  `docs/DATA_SOURCES.md` (assessment seed count), `docs/ARCHITECTURE.md`
  (request lifecycle example), `docs/KNOWN_LIMITATIONS.md` (assessment note).
- Non-Studio screens other than Login and Dashboard were compiled but not
  visually checked in V2; dark-panel regressions may remain on Faculty /
  Placement / Resume pages.
- Login page responsive layout below ~900 px was not fully checked after the
  last sign-in card width fix.
- V2 fps and V2 tutor-with-Studio latency need a visible browser run.
- `preserveDrawingBuffer: true` was enabled on the Studio canvas to allow pixel
  capture; it has a small memory/perf cost and can be removed if not needed.
- Decisions needing approval: keep Geist/Instrument Serif via Google Fonts
  (external request) or self-host; remove `preserveDrawingBuffer` after capture;
  rewrite remaining stale docs.
