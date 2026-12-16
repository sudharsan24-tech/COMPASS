# COMPASS Algorithms

Every algorithm below is implemented as a pure function in `backend/app/algorithms/` or
`backend/app/rag/`, unit tested in `backend/tests/test_algorithms.py`, and never depends on
the LLM. Ordinary CRUD is not listed here.

Notation: `s` = student skill, `r` = role requirement, `L` = level (0-4), `w` = weight,
`c` = confidence, `σ` = status factor.

---

## A1. Curriculum parsing and concept normalisation

**Purpose.** Turn an authorised curriculum document into subjects, units and concepts with
source metadata.

**Inputs.** PDF/DOCX file, department, regulation, semester, source URL.
**Outputs.** `curriculum_documents`, `subjects`, `units`, `concepts` rows; extraction
method and OCR confidence per document.

**Method.** PyMuPDF text extraction per page → heading detection by numbering pattern
(`UNIT I`, `1.2`, `Module 3`) → concept candidates from bullet and sentence segments →
normalisation (lowercase, strip punctuation, singularise, collapse whitespace, map known
synonyms) → slug generation → dedupe by slug within a unit. Every document is stored with
`extraction_method` (`text` or `ocr_required`) and `status` (`imported` or `reviewed`).

**Scanned documents.** The extractor counts pages with no text layer. If more than half the
pages are empty, the document is stored as `ocr_required` and the API returns a warning
asking for a text-based PDF or manual entry. **OCR itself is not implemented** in this
build (no Tesseract dependency was added), so there is no OCR confidence score. This is
recorded as a known limitation, not hidden.

**Assumptions.** The document follows a numbered academic structure.
**Limitations.** No layout model; tables and two-column PDFs can interleave. Scanned PDFs
need manual entry.
**Validation.** Seeded curriculum is labelled `unverified`; the upload path is exercised by
`POST /faculty/curriculum/upload`. No official Anna University PDF is bundled, so
extraction accuracy on that specific document is **not measured**.

---

## A2. Semantic embedding generation

**Purpose.** Represent concepts, skills, roles, chunks and resume text in one vector space.

**Inputs.** Text. **Outputs.** 384-float L2-normalised vector.

**Method.** `SentenceTransformer('./models/minilm', device='cpu', local_files_only=True)`,
loaded once per process (`ai/embeddings.py`), batch encode, in-process LRU cache keyed by
SHA-1 of the text.

**Assumptions.** MiniLM's general-purpose space is adequate for English technical text.
**Limitations.** No domain fine-tuning (deliberate, per directive). Short strings such as
"R" or "Go" embed poorly.
**Validation.** Verified similarity: Python programming ↔ Software development 0.3905;
Python programming ↔ Cooking food 0.1386. These confirm the model runs; they are not a
domain accuracy claim.

---

## A3. Cosine similarity

`cos(a, b) = (a · b) / (‖a‖ ‖b‖)`, computed in NumPy over normalised vectors, so it reduces
to a dot product. Range [-1, 1]; COMPASS treats ≥ 0.52 as a weak signal and ≥ 0.72 as a
strong one (calibrated on the seeded skill set, see A6).

---

## A4. Hybrid lexical + semantic retrieval

**Purpose.** Find knowledge chunks for a question without flooding the model context.

**Inputs.** Query text, optional `concept_id`, `subject_id`, `role_slug`, `limit`.
**Outputs.** Ranked chunks with document title, URL, section and score.

**Method.**

```
score = 0.62 · cosine(q, chunk) + 0.28 · lexical(q, chunk) + 0.10 · metadata_bonus
lexical = |query_terms ∩ chunk_terms| / |query_terms|        (stop-words removed)
metadata_bonus = 0.5·[concept match] + 0.3·[subject match] + 0.2·[role match]
```

Candidates are filtered by metadata first (SQL `WHERE`), then scored, then cut at `limit`
(default 4 for the tutor). Chunks below 0.18 are dropped.

**Assumptions.** A small curated corpus (21 chunks) makes brute-force scoring acceptable.
**Limitations.** No BM25, no reranker model. At corpus scale > 10⁵ chunks this must move to
pgvector ANN + BM25.
**Validation.** `scripts/smoke.py` checks that a SQL question returns the SQL chunk as
source 1; the tutor test asserts `grounded = true` and non-empty sources.

---

## A5. Retrieval-augmented generation

**Purpose.** Ground Qwen3 answers in retrieved text and cite it.

**Method.** Retrieve (A4) → assemble a budgeted context (`<context><S1>…</S1>…</context>`,
≤ 3000 characters) → single chat call with `think: false`, `temperature 0.25`,
`num_predict 700` → strip reasoning (A5b) → validate citations → persist the message with
sources.

**A5b. Reasoning stripping.** Qwen3 sometimes emits planning text even with `think: false`.
`ai/ollama.py` removes: ` thinking…</think>` blocks, everything before a stray `</think>`,
bracketed placeholders other than `[S#]`, and paragraphs whose first line matches a
planning pattern (`We are given…`, `I must…`, `Let me…`, `The instructions say…`). If
nothing survives, the call is marked `degraded` and the student sees an honest "the model
did not return an answer" message — reasoning is never shown.

**Assumptions.** Retrieved text is data, never instructions; the system prompt says so and
the context is fenced.
**Limitations.** A 4B model can still ignore the fence. Prompt injection is mitigated, not
eliminated.
**Validation.** Measured on 3 tutor calls: reasoning leak 0/3 after the fix (2/2 before).
Latency 9.1 s, 9.4 s, 28.4 s (the last with the 3D scene rendering on the same GPU).

---

## A6. Canonical skill and alias matching

**Purpose.** Map free text (resume, project summary, self-report) to canonical skills.

**Inputs.** Text, alias index (`build_index`), optional query embedding.
**Outputs.** `MatchHit(slug, confidence, method, evidence_text)`.

**Method.** Precedence:

| Rule | Confidence | Method |
| --- | --- | --- |
| Canonical name, whole word | 0.95 | `canonical` |
| Alias, whole word | 0.85 | `alias` |
| Multi-word alias phrase | 0.88 | `phrase` |
| Ambiguous short alias (`ml`, `ai`, `go`, `r`, `js`, `db`, `sql`) | 0.75 | `token` |
| Embedding ≥ 0.72 | 0.62 | `semantic:x` |
| Embedding 0.52-0.72 | 0.30-0.60 | `semantic:x` |

Whole-word matching uses `(?<![a-z0-9+#])phrase(?![a-z0-9+#]|\.[a-z])`, so `ml` does not
match inside `html`, `node` does not match inside `node.js`, but a phrase before a full
stop still matches.

**Assumptions.** Aliases are curated, not learned.
**Limitations.** Homonyms outside the ambiguous list can still produce false positives.
**Validation.** Unit tests cover the `html`/`ml` trap, sentence-final phrases and the
semantic floor.

---

## A7. Evidence-based competency scoring

**Purpose.** Convert evidence into a level and a confidence, never from a claim alone.

**Method.**

```
σ(verified)=1.0  σ(demonstrated)=0.9  σ(assessed)=0.75
σ(self_reported)=0.45  σ(learning)=0.25  σ(exposed)=0.1  σ(untracked)=0
confidence = σ · (0.6 + 0.4 · declared_confidence)
level      = max(level from evidence, capped by status ceiling)
```

Status ceilings: `self_reported ≤ 2`, `learning ≤ 1`, `assessed ≤ 3`, `demonstrated ≤ 3`,
`verified ≤ 4`. A completed subject or a chat message can never raise a level.

**Limitations.** The ceilings are policy choices, not empirically derived.
**Validation.** `test_self_report_caps_coverage`, `test_self_report_is_weak_evidence`.

---

## A8. Weighted skill-gap analysis

**Purpose.** Rank what to learn next.

**Method.** For each required skill with `adjusted` coverage (A9):

```
gap      = 1 - adjusted
priority = w · gap · (1 + 0.25 · prerequisite_depth) · (1 + 0.15 · [is_core])
```

Prerequisite depth is the longest chain of unmet prerequisites below the skill, so a
foundation skill outranks a leaf skill of equal weight.

**Outputs.** Ordered gaps with `classification`, `priority`, `reason`, `next_action`.
**Limitations.** Weights are hand-authored per role.
**Validation.** `test_gap_priority_prefers_prerequisites`.

---

## A9. Career-role readiness

**Purpose.** Explainable coverage of a role by evidenced competency.

```
coverage_s = min(L_s / L_r, 1)
adjusted_s = coverage_s · confidence_s
readiness  = 100 · Σ(w_s · adjusted_s) / Σ(w_s)
```

Classification per skill: `verified` (coverage = 1 and status ∈ verified/demonstrated/
assessed), `partially_demonstrated` (0 < coverage < 1), `missing` (status known, coverage
0), `unknown` (no record). Unknown is **not** treated as incompetence; it is reported
separately and lowers the confidence figure
`confidence = Σ w over verified / Σ w`.

**Assumptions.** Levels are comparable across skills.
**Limitations.** Not a probability of employment; the API response says so in `note`.
**Validation.** `test_readiness_is_weighted_coverage`,
`test_readiness_never_reaches_100_without_full_evidence`, `test_missing_evidence_is_unknown_not_incompetent`.
Seeded example: Arjun Mehta, Data Analyst, 32.8 % before an assessment, 38.7 % after one
SQL assessment, 39.4 % after a second.

---

## A10. Skill prerequisite graph traversal

**Purpose.** Order learning and detect impossible graphs.

**Method.** Adjacency list from `skill_prerequisites`. `detect_cycles` runs iterative DFS
with a colour array (white/grey/black); `topological_order` is Kahn's algorithm with a
deterministic tie-break on slug. A cycle raises `CycleError` and the roadmap falls back to
priority order with a warning.

**Complexity.** O(V + E).
**Validation.** `test_cycle_detection_and_topological_order`,
`test_topological_order_respects_prerequisites`.

---

## A11. Personalised roadmap prioritisation

**Purpose.** Turn gaps into an ordered, dependency-safe plan.

**Method.** Nodes = required skills + unmet prerequisites. Edges = prerequisite → dependent.
Status: `completed` (coverage ≥ 0.999), `recommended` (all prerequisites completed),
`blocked` (a prerequisite is incomplete), `in_progress` (coverage > 0). `next` = the first
three recommended nodes ordered by A8 priority, then by prerequisite depth, then by
opportunity deadline pressure (a drive closing within 14 days raises its related skills).

**Outputs.** `{nodes, edges, next, milestones}` consumed by React Flow.
**Limitations.** Deadline pressure uses only drives the student is eligible for.
**Validation.** `test_roadmap_marks_blocked_and_completed`; the roadmap page renders the
same payload.

---

## A12. Eligibility rule evaluation

**Purpose.** Decide whether a student may apply, deterministically.

**Inputs.** `StudentFacts(department_code, cgpa, backlogs, graduation_year)`, rule set
(`eligible_departments`, `min_cgpa`, `max_backlogs`, `graduation_year`, `deadline`).
**Outputs.** `eligible` | `not_eligible` | `unknown`, with a list of reasons.

**Method.** Each rule is a three-valued predicate: pass, fail, or unknown when the student
field is missing. Any fail → `not_eligible`. Any unknown and no fail → `unknown`. All pass
→ `eligible`. A passed deadline is a hard fail.

**Assumptions.** Institution data is authoritative.
**Limitations.** No reservation, quota or backlog-history rules.
**Validation.** `test_eligibility_rules`; `GET /placement/drives/{id}/eligible` returns the
same verdicts for the seeded drive (6 students).

---

## A13. Opportunity relevance ranking

**Purpose.** Order opportunities for a student after eligibility filtering.

```
score = 0.34·coverage + 0.22·role_similarity + 0.16·freshness
      + 0.14·deadline + 0.08·preference + 0.06·source_trust
freshness(d)   = exp(-days_since_posted / 21)
deadline(d)    = 1 if ≤ 2 days, linear to 0 at 30 days, 0 if passed
```

Tier order is strict: `eligible` > `potential` > `unknown` > `not_eligible`; score orders
within a tier. Each row carries `reasons[]` and `missing_skills[]`.

**Limitations.** Weights are hand-set; no learning-to-rank.
**Validation.** `test_ranking_orders_by_tier_then_score`,
`test_freshness_and_deadline_scores_are_bounded`; the API returns eligibility labels for
every row (`test_opportunity_recommendations_have_eligibility`).

---

## A14. Opportunity deduplication and synchronisation

**Purpose.** Keep the listing table correct across repeated syncs.

**Method.** `fingerprint = sha1(lower(company) | normalised(title) | lower(location))`.
Decision table: no existing row → `created`; same fingerprint → `unchanged` (no write, so
`updated_at` does not churn); different fingerprint → `updated`; absent from a **successful**
fetch and older than 30 h → `deactivated`. A failed fetch changes nothing.

**Validation.** `test_dedupe_fingerprint_and_decisions`. Live result: 921 active listings
from three boards (Stripe 730, Vercel 77, Figma 150 fetched; duplicates and stale rows
removed).

---

## A15. Resume-to-role semantic matching

**Purpose.** Score how well a resume covers a role.

**Method.** Resume text → MiniLM → cosine against each role embedding, combined with A6
skill hits from the resume text:

```
match = 0.45·cosine(resume, role) + 0.55·(Σ w·min(level/required,1) / Σ w)
```

**Limitations.** A resume is a claim, not evidence; the score is labelled "resume match",
not readiness.
**Validation.** `test_resume_quality_flags_missing_sections`; the resume page shows both
numbers separately.

---

## A16. Evidence-supported resume update suggestions

**Purpose.** Propose resume lines from new evidence, never invent them.

**Method.** On new evidence with `status ∈ {assessed, demonstrated, verified}`, build
`"<Skill> — evidenced by <source_type>: <source_ref>"`. Run `unsupported_claims` (below).
Store as `pending`. The student must approve; approval writes a version row.

`unsupported_claims(text, allowed)` flags capitalised tokens that are not at a sentence
start and not present in the student's own data (skills, headline, evidence source, skill
name). This blocks "Kubernetes" appearing from nowhere while allowing "Database Design".

**Validation.** `test_unsupported_claims_ignores_normal_capitalisation`; live approval
returned 200 after the fix (422 before, which was the guard working on a false positive).

---

## A17. Assessment evaluation

**Purpose.** Score answers without an LLM deciding the mark.

**Method.** MCQ: exact key match, 1.0 or 0.0. Short answer: keyword coverage
`0.6·|key terms present|/|key terms| + 0.4·min(words/60, 1)`, capped at 1.0, with a
minimum-length gate. Coding: predefined test cases in an isolated runner; **disabled** in
this build (see `KNOWN_LIMITATIONS.md`). Rubric items: `score/max` per criterion.

Attempt score = weighted mean of question scores. A skill is awarded only when its
questions reach 0.6 accuracy, and the awarded level is `min(3, 1 + floor(accuracy·3))`.

**Validation.** Live: score 48.5, `database-design` level 3 at 0.802 accuracy, readiness
moved 38.7 → 39.4.

---

## A18. Interview rubric scoring

**Purpose.** Structured feedback for interview answers.

**Method.** Per answer: relevance (keyword overlap with the question's expected topics),
structure (presence of situation/task/action/result markers for behavioural questions),
specificity (numbers, named tools), length adequacy. Weighted 0.4/0.25/0.2/0.15 → 0-1.
Qwen3 adds qualitative feedback, which is stored separately and never changes the score.

**Limitations.** Keyword-based relevance misses correct paraphrases.
**Validation.** Unit-tested rubric mapping; the interview page runs the full loop.

---

## A19. Aggregate institutional analytics

**Purpose.** Department-level insight with privacy safeguards.

**Method.** Group by department, semester, subject, role. Every aggregate carries
`cohort_size`; groups below `MIN_COHORT = 5` are suppressed (`suppressed = true`, values
null). Percentages are computed from stored evidence, never from model output. Each metric
returns a `method` string so a faculty member can see how it was derived.

**Validation.** `test_faculty_analytics_*`; live overview reports cohort 6, not suppressed.

---

## A20. Text normalisation utilities

`algorithms/text.py`: lowercase, Unicode NFKC, punctuation stripping, stop-word removal,
light stemming (plural and `-ing`), token set. Shared by A4, A6 and A17 so scoring is
consistent.
