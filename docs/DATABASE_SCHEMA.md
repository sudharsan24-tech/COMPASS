# COMPASS Database Schema

47 tables, defined in `backend/app/db/models.py`, created by Alembic
(`backend/alembic/versions/ade50ca70db1_initial_compass_schema.py`).

- Development: SQLite at `data/compass.db`.
- Production target: PostgreSQL 16 with `pgvector`. Migration `0002_pgvector` adds
  `vector(384)` columns and ivfflat indexes next to the JSON embedding columns.
- Embeddings are 384-dimensional (all-MiniLM-L6-v2).

## 1. Identity and institution

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | `id`, `email` (unique), `password_hash`, `role`, `is_active` | `role` ∈ student, faculty, placement, admin |
| `institutions` | `id`, `name`, `code` | |
| `departments` | `id`, `institution_id`, `name`, `code` | |
| `regulations` | `id`, `department_id`, `name`, `year` | e.g. "Regulation 2025" |
| `student_profiles` | `id`, `user_id` (unique), `department_id`, `semester`, `cgpa`, `backlogs`, `graduation_year`, `target_role_id`, `is_demo` | |
| `faculty_profiles` | `id`, `user_id`, `department_id`, `designation` | |
| `placement_profiles` | `id`, `user_id`, `institution_id`, `designation` | |

## 2. Curriculum

| Table | Key columns |
| --- | --- |
| `subjects` | `id`, `department_id`, `regulation_id`, `code`, `name`, `semester`, `credits`, `verification_status` |
| `units` | `id`, `subject_id`, `number`, `title` |
| `concepts` | `id`, `unit_id`, `name`, `slug`, `description`, `learning_outcomes` (JSON), `embedding` (JSON) |
| `concept_prerequisites` | `concept_id`, `prerequisite_id` |
| `curriculum_documents` | `id`, `department_id`, `regulation_id`, `title`, `file_name`, `page_count`, `extraction_method` (`text`/`ocr_required`/`manual`), `status` (`imported`/`reviewed`), `source_note`, `raw_text_path` |

`verification_status` is `unverified` or `faculty_reviewed`. The seeded curriculum is
illustrative and labelled `unverified` everywhere it is displayed.

## 3. Skills and competency

| Table | Key columns |
| --- | --- |
| `skills` | `id`, `slug` (unique), `name`, `category`, `description`, `verification_methods` (JSON), `embedding` (JSON) |
| `skill_aliases` | `skill_id`, `alias` |
| `skill_prerequisites` | `skill_id`, `prerequisite_id` |
| `concept_skills` | `concept_id`, `skill_id`, `weight` |
| `student_skills` | `id`, `student_id`, `skill_id`, `level` (0-4), `status`, `confidence`, `updated_at` — unique (`student_id`, `skill_id`) |
| `competency_evidence` | `id`, `student_id`, `skill_id`, `source_type`, `source_ref`, `level`, `confidence`, `rubric` (JSON), `verified_by`, `created_at` |

`status` ∈ `exposed`, `learning`, `self_reported`, `assessed`, `demonstrated`, `verified`.
`source_type` ∈ `assessment`, `project`, `github`, `faculty_review`, `self_report`,
`interview`.

## 4. Career

| Table | Key columns |
| --- | --- |
| `career_roles` | `id`, `slug`, `title`, `description`, `responsibilities` (JSON), `typical_tools` (JSON), `project_ideas` (JSON), `interview_topics` (JSON), `related_concepts` (JSON), `embedding` (JSON), `source` |
| `career_role_skills` | `role_id`, `skill_id`, `required_level`, `weight`, `is_core` |
| `career_roadmaps` | `id`, `student_id`, `role_id`, `payload` (JSON), `generated_at` |
| `student_milestones` | `id`, `student_id`, `slug`, `title`, `status`, `evidence_id`, `completed_at` |

## 5. Assessment and projects

| Table | Key columns |
| --- | --- |
| `assessments` | `id`, `subject_id`, `concept_id`, `title`, `kind`, `difficulty`, `rubric` (JSON), `generated_by`, `validated` |
| `assessment_questions` | `id`, `assessment_id`, `kind`, `prompt`, `options` (JSON), `answer_key`, `max_score`, `skills` (JSON) |
| `assessment_attempts` | `id`, `assessment_id`, `student_id`, `answers` (JSON), `score`, `status`, `feedback`, `started_at`, `submitted_at` |
| `project_submissions` | `id`, `student_id`, `title`, `repo_url`, `summary`, `skills` (JSON), `status`, `reviewed_by`, `rubric` (JSON) |

`assessments.generated_by` records `seed`, `faculty` or `qwen3`; `validated` is false for
model-generated items until a human confirms them.

## 6. Learning resources

| Table | Key columns |
| --- | --- |
| `learning_resources` | `id`, `title`, `url`, `provider`, `kind`, `level`, `skills` (JSON), `is_free`, `license_note` |
| `resource_progress` | `student_id`, `resource_id`, `status`, `started_at`, `completed_at` — unique pair |

Completing a resource sets `status = completed` and creates a **learning** signal, never a
competency level.

## 7. Opportunities and placement

| Table | Key columns |
| --- | --- |
| `opportunity_sources` | `id`, `slug`, `kind`, `board_token`, `last_success_at`, `last_error`, `health` |
| `opportunities` | `id`, `source_id`, `external_id`, `company`, `title`, `location`, `description`, `employment_type`, `apply_url`, `posted_at`, `updated_at`, `fingerprint`, `is_active`, `kind` — unique (`source_id`, `external_id`) |
| `opportunity_sync_runs` | `id`, `source_id`, `started_at`, `finished_at`, `fetched`, `created`, `updated`, `unchanged`, `deactivated`, `error` |
| `opportunity_bookmarks` | `student_id`, `opportunity_id` |
| `opportunity_applications` | `id`, `student_id`, `opportunity_id`, `status`, `applied_at`, `notes` |
| `companies` | `id`, `name`, `description`, `website` |
| `notifications` | `id`, `user_id`, `kind`, `title`, `body`, `read_at`, `link` |

Campus drives reuse `opportunities` with `kind = campus_drive` and `source_id` pointing to
the institution source, so one recommendation pipeline serves both.

## 8. Resume, interview, AI

| Table | Key columns |
| --- | --- |
| `resume_profiles` | `id`, `student_id` (unique), `headline`, `content` (JSON), `ats_score`, `updated_at` |
| `resume_versions` | `id`, `profile_id`, `content` (JSON), `reason`, `created_at` |
| `resume_suggestions` | `id`, `profile_id`, `evidence_id`, `proposed_text`, `status`, `created_at`, `decided_at` |
| `interview_sessions` | `id`, `student_id`, `role_id`, `kind`, `status`, `score`, `started_at`, `finished_at` |
| `interview_turns` | `id`, `session_id`, `question`, `answer`, `feedback`, `rubric` (JSON) |
| `ai_conversations` | `id`, `student_id`, `subject_id`, `concept_id`, `title`, `created_at` |
| `ai_messages` | `id`, `conversation_id`, `role`, `content`, `sources` (JSON), `latency_ms`, `degraded` |
| `knowledge_documents` | `id`, `title`, `source_url`, `content_type`, `version`, `ingested_at`, `license_note` |
| `knowledge_chunks` | `id`, `document_id`, `ordinal`, `text`, `tokens`, `embedding` (JSON), `subject_id`, `concept_id`, `role_slug`, `metadata` (JSON) |
| `audit_logs` | `id`, `actor_id`, `action`, `entity`, `entity_id`, `detail` (JSON), `created_at` |
| `studio_states` | `id`, `student_id` (unique), `quality`, `last_station`, `payload` (JSON) |

## 9. Indexes and constraints

- Unique: `users.email`, `skills.slug`, `career_roles.slug`, `student_skills(student_id, skill_id)`,
  `resource_progress(student_id, resource_id)`, `opportunities(source_id, external_id)`,
  `resume_profiles.student_id`, `studio_states.student_id`.
- Indexes on every foreign key used in list queries, plus
  `opportunities(is_active, posted_at)`, `knowledge_chunks(role_slug)`,
  `competency_evidence(student_id, created_at)`.
- `ON DELETE CASCADE` from `users` to profile rows; evidence is retained when a skill is
  deleted (skill deletion is blocked while evidence exists).

## 10. Lifecycle rules

- Opportunities are never deleted by a sync. A failed fetch leaves rows untouched; a
  successful fetch that no longer lists a posting marks `is_active = false` after the
  expiry window (30 h).
- Resume suggestions are append-only; approval writes a `resume_versions` row.
- `audit_logs` records role changes, evidence verification, placement publication and
  resume approvals.
- Deleting a student account removes profile, evidence, resume, conversations and Studio
  state (cascade), and anonymises `audit_logs.actor_id`.
