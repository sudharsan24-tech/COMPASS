# Feature Matrix

Statuses: **Tested** (exercised end-to-end with a recorded result), **Implemented** (code
complete, not exercised in this session), **Partial**, **Blocked**, **Deferred**.

"Tested" means the API returned the expected data in `scripts/smoke.py` (16 checks),
`scripts/journey_check.py` (11 steps) or `backend/tests` (37 tests). A page that renders is
not by itself evidence that a feature works.

## Student

| ID | Feature | Role | Frontend | Backend | Data | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Sign in, session, role-aware navigation | all | `Login.tsx`, `Shell.tsx`, `stores/auth.ts` | `routes/auth.py`, `core/security.py` | `users` | **Tested** (login, 401, 403 tests) |
| S2 | Profile: department, semester, CGPA, backlogs, target role | S | `Profile.tsx` | `GET/PATCH /students/me/profile` | `student_profiles` | **Tested** (smoke) |
| S3 | Curriculum browse: subject → unit → concept | S | `Curriculum.tsx`, `SubjectView.tsx`, `ConceptView.tsx` | `routes/catalog.py` | `subjects`, `units`, `concepts` | **Tested** (smoke: subjects) |
| S4 | Concept page with industry skills and resources | S | `ConceptView.tsx` | `GET /concepts/{id}` | `concept_skills`, `learning_resources` | **Tested** (smoke) |
| S5 | AI tutor with RAG and citations | S | `Tutor.tsx` | `POST /tutor/chat`, `ai/tutor.py`, `rag/*` | `knowledge_chunks`, `ai_messages` | **Tested** (3 calls, grounded, 0 reasoning leaks) |
| S6 | Tutor from Studio | S | `Studio.tsx` workstation | same endpoint | same | **Tested** (panel opens, same data) |
| S7 | Concept assessments (MCQ + short answer, generated practice) | S | — | — | historical `assessments`, `assessment_questions`, `assessment_attempts` (read-only) | **Removed in V2** (routes return 404; tables and rows kept for history; `test_retired_assessment_routes_are_gone`) |
| S7b | Interactive globe as Studio entry | S | `Globe.tsx`, `Login.tsx`, `Dashboard.tsx` | — | — | **Implemented** (click/Enter gated by sign-in) |
| S9 | Coding exercises with isolated execution | S | — | — | — | **Blocked** (no sandbox; execution disabled by design) |
| S10 | Project submission + faculty rubric review | S/F | `Skills.tsx`, `FacultyReviews.tsx` | `POST /projects`, `/projects/{id}/review` | `project_submissions` | **Implemented** |
| S11 | GitHub repository evidence | S | `Profile.tsx` link field | `POST /projects` (URL stored, not fetched) | `project_submissions` | **Partial** (no GitHub API call; stars/commits deliberately not scored) |
| S12 | Skill profile with level, status, confidence | S | `Skills.tsx` | `GET /skills/me`, `POST /skills/me/self-report` | `student_skills`, `competency_evidence` | **Tested** (self-report capped, weak-evidence note) |
| S13 | Career role exploration (15 roles) | S | `Careers.tsx` | `GET /roles`, `/roles/{slug}` | `career_roles` | **Tested** (smoke: roles) |
| S14 | Readiness per role with explainable breakdown | S | `Careers.tsx` | `GET /careers/matches` | computed | **Tested** (32.8 → 38.7 → 39.4) |
| S15 | Skill-gap analysis with priorities | S | `Gaps.tsx` | `GET /careers/gaps` | computed | **Tested** (smoke: 10 gaps) |
| S16 | Interactive roadmap (React Flow) | S | `RoadmapPage.tsx` | `GET /careers/roadmap` | `skill_prerequisites` | **Tested** (smoke: roadmap nodes) |
| S17 | Learning resources with progress | S | `Gaps.tsx`, `ConceptView.tsx` | `GET /resources` | `learning_resources`, `resource_progress` | **Tested** (smoke: sources) |
| S18 | Opportunity discovery and recommendation | S | `Opportunities.tsx`, `OpportunityView.tsx` | `GET /opportunities/recommended` | `opportunities` | **Tested** (921 listings, eligibility labels) |
| S19 | Bookmark and application tracking | S | `Opportunities.tsx` | `POST /opportunities/{id}/bookmark`, `/application` | `opportunity_bookmarks`, `opportunity_applications` | **Tested** (smoke) |
| S20 | Deadline reminders (in-app) | S | `Dashboard.tsx` | `services/notifications.py` | `notifications` | **Tested** (42 rows) |
| S21 | Resume: content, ATS score, versions | S | `ResumePage.tsx` | `GET/PUT /resume/me` | `resume_profiles`, `resume_versions` | **Tested** (smoke) |
| S22 | Evidence-driven resume suggestions with approval | S | `ResumePage.tsx` | `POST /resume/me/suggestions/{id}` | `resume_suggestions` | **Tested** (approved 200 after guard fix) |
| S23 | Resume PDF and DOCX export | S | `ResumePage.tsx` | `GET /resume/me/export.pdf/.docx` | — | **Tested** (PDF 3.4 kB, `%PDF` header) |
| S24 | Resume upload and parsing | S | `ResumePage.tsx` | `POST /resume/me/upload` | — | **Implemented** |
| S25 | Interview simulation with rubric feedback | S | `InterviewPage.tsx` | `POST /interviews/start`, `/{id}/answer` | `interview_sessions`, `interview_turns` | **Implemented** (not exercised in this session) |
| S26 | Student analytics (Recharts) | S | `Analytics.tsx` | `GET /students/me/dashboard` | computed | **Tested** (smoke) |
| S27 | Achievements and milestones | S | `Dashboard.tsx`, Studio trophy cabinet | `GET /students/me/milestones` | `student_milestones` | **Tested** (smoke) |
| S28 | Notifications | S | `Shell.tsx` | `GET /students/me/notifications` | `notifications` | **Tested** |

## Faculty

| ID | Feature | Frontend | Backend | Status |
| --- | --- | --- | --- | --- |
| F1 | Department overview with cohort suppression | `Faculty.tsx` | `GET /faculty/overview` | **Tested** (cohort 6, not suppressed) |
| F2 | Subject-level trends | `FacultyCurriculum.tsx` | `GET /faculty/subjects` | **Tested** (smoke) |
| F3 | Curriculum import (JSON) | `FacultyCurriculum.tsx` | `POST /faculty/curriculum/import` | **Implemented** |
| F4 | Curriculum upload (PDF/DOCX) with review queue | `FacultyCurriculum.tsx` | `POST /faculty/curriculum/upload` | **Implemented** (text extraction; scanned PDFs flagged `ocr_required`) |
| F5 | OCR for scanned documents | — | — | **Blocked** (no OCR engine installed; manual entry path) |
| F6 | Subject verification | `FacultyCurriculum.tsx` | `POST /faculty/subjects/{id}/verify` | **Implemented** |
| F7 | Project review queue and rubric scoring | `FacultyReviews.tsx` | `GET /faculty/projects/pending`, `POST /projects/{id}/review` | **Implemented** |
| F8 | Verify a student skill | `FacultyReviews.tsx` | `POST /faculty/students/{id}/verify-skill` | **Implemented** |
| F9 | Privacy: no access to student AI conversations | — | role guard | **Tested** (403 tests) |

## Placement officer

| ID | Feature | Frontend | Backend | Status |
| --- | --- | --- | --- | --- |
| P1 | Create campus drive (company, role, CTC, vacancies, criteria, rounds, deadline) | `NewDrive.tsx` | `POST /placement/drives` | **Tested** (smoke) |
| P2 | Draft → published → closed → archived | `Placement.tsx` | `PATCH`, `POST /publish` | **Implemented** |
| P3 | Rule-based eligible student list with reasons | `Placement.tsx` | `GET /placement/drives/{id}/eligible` | **Tested** (6 students) |
| P4 | Drive appears in student recommendations | `Opportunities.tsx` | `recommend.py` | **Tested** (smoke: drive listed) |
| P5 | Aggregate readiness gaps for a drive | `Placement.tsx` | same endpoint | **Implemented** |

## Platform

| ID | Feature | Status |
| --- | --- | --- |
| X1 | JWT auth, bcrypt hashing, role guards, ownership checks | **Tested** |
| X2 | Alembic migrations (47 tables, pgvector migration) | **Tested** (`upgrade head` on a fresh DB) |
| X3 | Greenhouse sync every 30 min with lock file, retries, health | **Tested** (921 listings, run log) |
| X4 | Health and model health endpoints | **Tested** |
| X5 | Audit log | **Implemented** |
| X6 | Rate limiting | **Implemented** (in-process limiter on auth and AI routes) |
| X7 | PostgreSQL + pgvector in production | **Blocked** (no server on this machine; migration written and reviewed, not executed) |
| X8 | Playwright end-to-end suite | **Deferred** (API-level journey check used instead) |
| X9 | Frontend component tests | **Deferred** |
| X10 | COMPASS Studio room, 12 stations, camera focus, quality modes | **Tested** (144 fps, panel opens, shared data) |
| X11 | Studio WebGL fallback | **Implemented** (message + link to standard interface) |
| X12 | Reduced-motion and keyboard access | **Implemented** (station buttons, `prefers-reduced-motion`) |
| X13 | 8K-grade textures and PBR asset pipeline | **Partial** (procedural geometry, no textures; honest limitation) |
