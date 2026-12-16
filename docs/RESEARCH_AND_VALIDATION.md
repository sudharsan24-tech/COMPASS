# Research and Validation

This document records what COMPASS relies on, what was measured, and what is **not** claimed.
No survey statistic, government report or industry percentage is cited, because none was
verified for this build.

## 1. Problem framing

The gap between academic coverage and demonstrated industry competency is the premise of the
product. COMPASS does not assert a numeric size for that gap. Instead it makes the gap
inspectable for one student: which required competencies have evidence, which do not, and
what to do next.

## 2. Technical sources

| Topic | Source | How COMPASS uses it |
| --- | --- | --- |
| Sentence embeddings | Sentence-Transformers documentation, `sbert.net` | MiniLM loading, normalisation, cosine similarity |
| MiniLM model card | `huggingface.co/sentence-transformers/all-MiniLM-L6-v2` | 384 dimensions, CPU inference |
| Qwen3 | Ollama model library, `ollama.com/library/qwen3` | `qwen3:4b`, `/api/chat`, `think` flag |
| Greenhouse job board API | `developers.greenhouse.io/job-board.html` | public listing endpoint, field mapping |
| PostgreSQL full-text and query docs | `postgresql.org/docs/current/` | SQL knowledge document, query-plan guidance |
| pgvector | `github.com/pgvector/pgvector` | `vector(384)`, ivfflat cosine index |
| O*NET | `onetcenter.org`, CC BY 4.0 | considered, **not imported** (see below) |
| WCAG 2.2 | W3C Recommendation | accessibility targets |
| DPDP Act 2023 (India) | Ministry of Electronics and IT | privacy principles, no compliance claim |

### O*NET decision

O*NET is licensed CC BY 4.0 and would be usable with attribution. It was not imported
because its US SOC structure does not map cleanly onto Indian entry-level software roles, and
presenting it as the authority for Indian hiring would overstate the data. The 15 role
definitions are COMPASS-authored and labelled as engineering judgement. A future import
would need: a pinned O*NET release, attribution in `THIRD_PARTY_NOTICES.md`, a reviewed
SOC-to-role mapping, and a clear "US occupational framework" label in the UI.

## 3. What was measured

| Measurement | Result | Method |
| --- | --- | --- |
| MiniLM loads from `./models/minilm` | yes, 384 dims, CPU | `ai/embeddings.py` startup log |
| Similarity sanity check | Python↔Software 0.3905; Python↔Cooking 0.1386 | direct call, recorded in the directive and re-run |
| Qwen3 availability | `qwen3:4b`, 4.0 B params, Q4_K_M | `GET /health/models` |
| Tutor latency, GPU idle | 9.1 s / 9.4 s | `scripts/journey_check.py` |
| Tutor latency, Studio open | 28.4 s | same script |
| Tutor cold start | 86.9 s | first call after model load |
| Reasoning leakage | 0 of 3 answers after the fix (2 of 2 before) | marker scan |
| Grounded answers | 3 of 3 for in-corpus questions | `grounded` flag |
| RAG regression cases | see `docs/eval_results.json` | `scripts/eval_rag.py` |
| API smoke checks | 15 / 15 | `scripts/smoke.py` |
| Journey checks | 9 / 9 | `scripts/journey_check.py` |
| Unit and API tests | 34 / 34 | `pytest backend/tests` |
| Greenhouse listings | 921 active (Stripe 730, Vercel 77, Figma 150 fetched) | sync run log |
| Studio frame rate | 144 fps at 1440×900, High quality | in-scene FPS meter |
| Frontend build | 10.9 s, largest chunk 832 kB (225 kB gzip) | `npm run build` |
| Readiness propagation | 32.8 → 38.7 → 39.4 after two assessments | `journey_check.py` |

## 4. What was not measured

- Accuracy of skill matching against a labelled gold set. The alias rules are unit tested,
  but precision and recall on real resumes are unknown.
- Retrieval precision at scale. The corpus is 6 documents / ~30 chunks; results at 10⁵ chunks
  are unknown.
- Curriculum extraction accuracy on an official Anna University PDF. No such PDF is bundled.
- Interview rubric validity against human raters.
- Accessibility conformance: the design targets WCAG 2.2 AA, but no audit tool or manual
  screen-reader pass was run.
- Load behaviour with more than one concurrent user.
- PostgreSQL + pgvector performance: the migration exists, the server does not.

## 5. Validation approach going forward

1. Build a 100-resume gold set with human-labelled skills; measure precision/recall of
   `match_skills` and tune the thresholds.
2. Expand `data/evaluation/rag_cases.json` to 30 cases including conflicting sources, then
   report per-category pass rates.
3. Have two faculty members score 20 interview answers; compare with the rubric score.
4. Run axe-core and one screen-reader pass on the six main pages.
5. Run the pgvector path on a PostgreSQL instance and compare retrieval results with the
   NumPy path for the same corpus.

## 6. Honesty rules applied in the product

- No percentage is displayed unless it is computed from stored rows.
- Readiness is labelled "coverage", never "chance of a job".
- Demo students carry a visible "Demo account" badge.
- The seeded curriculum is labelled "Unverified curriculum" on every page that shows it.
- Opportunities show their source board and last sync time.
- The tutor says when the knowledge base has no matching source.
