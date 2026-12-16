# Known Limitations

Grouped by severity. Each item states the impact and what would fix it.

## Blocking for production

| # | Limitation | Impact | Fix |
| --- | --- | --- | --- |
| 1 | PostgreSQL + pgvector path is written but **never executed** | The production database is unproven. SQLite is what actually ran. | Run `alembic upgrade head` on a PostgreSQL 16 instance, seed, and compare retrieval results. |
| 2 | Tokens in `localStorage` | Any XSS on the origin can read the session token. | httpOnly refresh cookie + in-memory access token. |
| 3 | No CSRF protection | Low risk while auth is header-based; becomes real with cookies. | Add CSRF tokens together with the cookie change. |
| 4 | Coding exercises are not executed | The practical-competency path is limited to quizzes, scenarios and faculty-reviewed projects. | Add an isolated runner (separate process, container, CPU/memory/time limits, no network) or keep the review workflow. |
| 5 | Scanned curriculum PDFs are not processed | OCR pathway stops at `ocr_required`; a human must type the text. | Add Tesseract/OCRmyPDF with confidence checks and a review queue. |

## Functional gaps

| # | Limitation | Impact | Fix |
| --- | --- | --- | --- |
| 6 | Python tests only at unit and API level | No browser E2E, no component tests. | Add Playwright and React Testing Library suites. |
| 7 | Interview module not exercised end to end | Routes exist, sessions persist, but the full loop was not run in this session. | Run a session and record scores in `TEST_REPORT.md`. |
| 8 | GitHub evidence is a stored URL | The GitHub API is not called; stars and commit counts are deliberately not scored. | Fetch repo metadata and README with a token, then rubric the contents. |
| 9 | Only three Greenhouse boards | 921 listings, all from Stripe, Vercel and Figma. | Add verified boards per employer; no scraping of platforms without an API. |
| 10 | No live LinkedIn, Naukri, Unstop or Internshala data | Students may expect those listings. | Manual curation by the placement cell, or official partner APIs. |
| 11 | Curriculum is illustrative | Four subjects for semester 5 only; not the official Anna University Regulation 2025. | Import and verify the official document with faculty sign-off. |
| 12 | AI-generated practice assessments are unvalidated | Fine for practice, not for scoring. | Require faculty validation before an item can award evidence. |
| 13 | Skill-matching thresholds are hand-calibrated | Precision on real resumes is unknown. | Build a labelled gold set and tune. |
| 14 | Interview rubric is keyword-based | Correct paraphrases can be under-scored. | Add an embedding-based similarity term or human review. |
| 15 | Retention job documented, not scheduled | Old conversations are kept indefinitely. | Add a scheduled retention task with a policy window. |
| 16 | No email or push notifications | Reminders are in-app only. | Add an SMTP adapter behind the same notification service. |

## Visual and experience

| # | Limitation | Impact | Fix |
| --- | --- | --- | --- |
| 17 | Studio is procedural geometry, no textures or PBR assets | Clean and original, but not "8K cinematic" as the directive asks. | License or commission a glTF room; add an asset pipeline with texture compression. |
| 18 | Studio has ~40 meshes, no LOD or instancing | Fine at this scale; not a pattern for a large scene. | Add LOD and instancing when the asset count grows. |
| 19 | No post-processing (bloom, AO) | Shadows and fills only. | Add a tiered post chain behind the quality setting. |
| 20 | Motion is CSS + GSAP only, no page-transition library | Page changes are instant rather than choreographed. | Add a route transition layer with reduced-motion support. |
| 21 | Accessibility audited by design review only | WCAG 2.2 AA is the target, not a measured result. | Run axe-core and a screen-reader pass on the six main pages. |
| 22 | Mobile verified by resizing to 560 px | No real device test. | Test on a phone and fix any touch-target issues. |

## AI quality

| # | Limitation | Impact | Fix |
| --- | --- | --- | --- |
| 23 | Qwen3 4B sometimes emits planning text | Mitigated by stripping plus one repair pass; not eliminated. | A larger local model, or structured output with a grammar. |
| 24 | Tutor latency 9-30 s | Slow for a chat interface. | Cap context, stream tokens, or use a smaller quantisation. |
| 25 | Knowledge base is 6 documents / 33 chunks | Many legitimate questions have no source. | Grow the corpus with licensed material; add a "no source" UX that suggests a faculty topic. |
| 26 | Retrieval is brute-force over all chunks | Fine at 33 chunks, not at scale. | pgvector ANN + BM25 with a reranker. |
| 27 | Prompt injection is mitigated, not solved | A 4B model can still be steered. | Keep the no-tool design; add output classifiers. |
| 28 | Embedding model is general-purpose | Domain terms can embed weakly. | Evaluate a domain model; fine-tune only if measurements justify it. |

## Data and process

| # | Limitation | Impact | Fix |
| --- | --- | --- | --- |
| 29 | No git repository in the project root | No change history to audit. | `git init` and commit before further work. |
| 30 | Single-machine demo, no CI | Regressions are caught only by manual runs. | Add a CI job running pytest, tsc and build. |
| 31 | SQLAlchemy pinned to 1.4.54 | Misses 2.x features. | Upgrade when Application Control policy allows the 2.x wheel. |
| 32 | No penetration test | Security claims rest on design review and unit tests. | Commission a review before real student data. |
| 33 | Legal compliance is not assessed | DPDP-aligned by design, not certified. | Obtain qualified legal review. |
