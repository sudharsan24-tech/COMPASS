# API Contracts

Base path: `/api/v1`. Interactive OpenAPI: `http://127.0.0.1:8000/docs`.

## Conventions

- **Auth**: `Authorization: Bearer <JWT>`. HS256, 8-hour expiry, `sub` = user id, `role` claim.
- **Errors**: `{"detail": "message"}` with 400 (validation), 401 (missing/expired token),
  403 (role or ownership), 404 (not found), 409 (state conflict), 422 (schema), 429 (rate
  limit), 503 (AI or source unavailable).
- **Pagination**: `?limit=&offset=` on list endpoints; responses carry `total` when the
  count is cheap.
- **Timestamps**: ISO-8601 UTC.
- **Roles**: `S` student, `F` faculty, `P` placement, `A` admin.

## Authentication

| Method | Path | Role | Body / notes |
| --- | --- | --- | --- |
| POST | `/auth/login` | — | `{email, password}` → `{access_token, token_type, user}` |
| POST | `/auth/register` | — | `{email, password, full_name, role, department_id?}` → 201 |
| GET | `/auth/me` | any | current user + profile summary |

## Catalog (read-only reference data)

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/institutions` | any | |
| GET | `/departments` | any | `?institution_id=` |
| GET | `/regulations` | any | `?department_id=` |
| GET | `/subjects` | any | `?semester=&department_id=`; includes `verification_status` |
| GET | `/subjects/{id}` | any | units + concepts + linked skills |
| GET | `/concepts/{id}` | any | description, prerequisites, industry skills, resources |
| GET | `/roles` | any | 15 roles with skill requirements |
| GET | `/roles/{slug}` | any | responsibilities, tools, projects, interview topics |
| GET | `/skills` | any | `?category=&q=` |
| GET | `/resources` | any | `?skill=&free=true` |

## Student

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/students/me/profile` | S | profile, department, target role |
| PATCH | `/students/me/profile` | S | semester, cgpa, backlogs, target role, interests, links |
| GET | `/students/me/dashboard` | S | readiness, skills, evidence count, resume score, applications, deadlines, next moves |
| GET | `/students/me/notifications` | S | |
| POST | `/students/me/notifications/{id}/read` | S | |
| GET | `/students/me/milestones` | S | achievements with evidence links |
| GET | `/students/me/studio` | S | Studio personalisation payload (same data as dashboard) |
| PATCH | `/students/me/studio` | S | quality mode, last station |
| GET | `/students/me/concepts` | S | concepts for the student's semester |

## Tutoring

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | `/tutor/chat` | S | `{question, subject_id?, concept_id?, difficulty}` → `{answer, sources[], grounded, latency_ms, degraded, conversation_id}` |
| POST | `/tutor/industry-application/{concept_id}` | S | industry framing for one concept |
| GET | `/tutor/conversations` | S | own conversations only |
| GET | `/tutor/conversations/{id}` | S | ownership enforced |

## Assessment, skills, projects

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/assessments` | S | `?subject_id=&concept_id=` |
| GET | `/assessments/{id}` | S | questions without answer keys |
| POST | `/assessments/{id}/submit` | S | `{answers: {question_id: value}}` → score, per-question result, awarded skills, new readiness |
| POST | `/assessments/generate` | S | Qwen3 draft, `validated = false`, for practice only |
| GET | `/assessments/me/attempts` | S | history |
| GET | `/skills/me` | S | level, status, confidence, evidence count per skill |
| POST | `/skills/me/self-report` | S | `{skill_slug}` → weak evidence, capped at level 2 |
| GET | `/skills/me/evidence` | S | provenance list |
| GET | `/projects/me` | S | |
| POST | `/projects` | S | `{title, repo_url, summary, skills[]}` → 201, status `pending` |
| GET | `/projects/rubric` | S | rubric definition |
| POST | `/projects/{id}/review` | F | rubric scores → evidence |

## Career

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/careers/matches` | S | all roles ranked by readiness with per-skill classification |
| GET | `/careers/readiness/{role_id}` | S | full breakdown for one role |
| GET | `/careers/gaps` | S | prioritised gaps + next actions |
| GET | `/careers/roadmap` | S | `{nodes, edges, next, milestones}` for React Flow |

## Opportunities

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/opportunities/recommended` | S | `?limit=&kind=`; each row has `eligibility`, `score`, `reasons[]`, `missing_skills[]` |
| GET | `/opportunities/{id}` | S | detail + eligibility explanation |
| GET | `/opportunities/sources` | any | health, last success, last error |
| GET | `/opportunities/sync/runs` | F/P/A | sync history |
| POST | `/opportunities/sync` | F/P/A | manual sync (rate-limited) |
| POST | `/opportunities/{id}/bookmark` | S | toggle |
| GET | `/opportunities/me/bookmarks` | S | |
| POST | `/opportunities/{id}/application` | S | `{status}`; never submits externally |
| GET | `/opportunities/me/applications` | S | |

## Resume

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/resume/me` | S | content, ats_score, issues, suggestions |
| PUT | `/resume/me` | S | replace content (validated) |
| POST | `/resume/me/suggestions/{id}` | S | `{action: "approve" \| "reject"}`; approve runs the unsupported-claim guard |
| POST | `/resume/me/version` | S | snapshot |
| POST | `/resume/me/upload` | S | PDF/DOCX ≤ 5 MB, parsed with PyMuPDF / python-docx |
| GET | `/resume/me/export.pdf` | S | `application/pdf` |
| GET | `/resume/me/export.docx` | S | DOCX |

## Interviews

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | `/interviews/start` | S | `{role_id, kind}` → session + first question |
| POST | `/interviews/{id}/answer` | S | `{answer}` → rubric score, feedback, next question |
| GET | `/interviews/{id}` | S | transcript |
| GET | `/interviews/me/history` | S | |

## Institution

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/faculty/overview` | F | aggregates, `cohort_size`, `suppressed`, `method` |
| GET | `/faculty/subjects` | F | subject-level trends |
| POST | `/faculty/curriculum/import` | F | JSON import |
| POST | `/faculty/curriculum/upload` | F | PDF/DOCX upload → extraction → review queue |
| GET | `/faculty/documents` | F | ingestion history with OCR confidence |
| POST | `/faculty/subjects/{id}/verify` | F | mark `faculty_reviewed` |
| GET | `/faculty/projects/pending` | F | review queue |
| POST | `/faculty/students/{id}/verify-skill` | F | verified evidence |
| GET | `/placement/drives` | P | all drives |
| POST | `/placement/drives` | P | create draft → 201 |
| PATCH | `/placement/drives/{id}` | P | update |
| POST | `/placement/drives/{id}/publish` | P | draft → published |
| GET | `/placement/drives/{id}/eligible` | P | rule-based eligible list with reasons |

## System

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/health` | — | `{status, database, ollama, embeddings}` |
| GET | `/health/models` | — | model names, dims, latency probe |
| GET | `/admin/audit` | A | audit log, paginated |

## Example: assessment submission

```http
POST /api/v1/assessments/3/submit
Authorization: Bearer <token>
Content-Type: application/json

{"answers": {"11": "B", "12": "A left join keeps every customer and fills gaps with null..."}}
```

```json
{
  "score": 48.5,
  "status": "submitted",
  "awarded_skills": [{"skill": "database-design", "level": 3, "accuracy": 0.802}],
  "readiness": {"role": "Data Analyst", "before": 38.7, "after": 39.4},
  "resume_suggestion": {"id": 7, "status": "pending"}
}
```
