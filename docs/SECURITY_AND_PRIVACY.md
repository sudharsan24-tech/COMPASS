# Security and Privacy

## 1. Authentication

- Passwords hashed with bcrypt (cost 12) via `passlib`; plaintext is never stored or logged.
- JWT HS256, 8-hour expiry, `sub` = user id, `role` claim. The secret comes from
  `JWT_SECRET`; `.env.example` ships a placeholder and the app refuses to start in
  production mode with the default value.
- Tokens are held in `localStorage` for the demo build. **Known weakness:** this is readable
  by any script on the origin. The production plan is an httpOnly, SameSite=Lax refresh
  cookie plus a short-lived access token in memory. Recorded in `KNOWN_LIMITATIONS.md`.
- Login is rate-limited per IP and per email (in-process limiter, 10 attempts / 5 min).

## 2. Authorisation

- `require_role("student" | "faculty" | "placement" | "admin")` guards every route group.
- Ownership is checked in the service layer, not the route: a student can only read
  `student_id == current_user.student_profile.id` rows. A mismatched id returns 404, not 403,
  so the API does not confirm that another student's record exists.
- Faculty cannot read student AI conversations, resumes or evidence detail beyond the
  aggregate view. Placement officers see eligibility and readiness aggregates, not private
  conversations.
- Tests: `test_student_cannot_read_faculty_analytics`,
  `test_faculty_cannot_read_student_dashboard`,
  `test_placement_cannot_create_student_evidence`.

## 3. Input and output safety

- Pydantic validates every request body; unknown fields are rejected.
- SQLAlchemy parameterises all queries. No string-built SQL except the pgvector migration,
  which uses fixed table names from a constant tuple.
- React escapes by default; the tutor answer is rendered as text, never `dangerouslySetInnerHTML`.
- Uploads: PDF/DOCX only, 5 MB limit, page limit 80, parsed in memory with PyMuPDF /
  python-docx. No file is written to disk except the extracted text path.
- CORS allows only `http://127.0.0.1:5173` and `http://localhost:5173` in development, and
  the configured origin in production.

## 4. AI-specific risks

| Risk | Control |
| --- | --- |
| Prompt injection in a document or job description | Retrieved text is fenced and declared untrusted; the system prompt says so; the model has no tools, so it cannot act on an instruction |
| Reasoning leakage | `strip_reasoning` removes `think` blocks, stray closing tags and planning paragraphs; empty results are marked degraded and never shown |
| Fabricated citations | Only `[S#]` ids present in the context are returned as sources; a citation that does not exist is not displayed |
| Fabricated eligibility or scores | Eligibility, readiness and competency levels are computed by deterministic code; the LLM never writes them |
| Sensitive inference | No protected attribute (gender, caste, religion, disability, marital status) is collected or used in matching |
| Model data leaving the machine | Ollama and MiniLM run locally; no external AI API is called |

## 5. Data protection

- **Minimisation:** only fields needed for the journey are stored. No phone number, address,
  photograph or government id.
- **Consent:** the profile page states what is stored and why; GitHub and LinkedIn links are
  optional and student-supplied.
- **Correction:** students can edit their profile and resume at any time.
- **Deletion:** deleting an account cascades to profile, evidence, resume, conversations and
  Studio state, and anonymises audit log actor ids.
- **Retention:** AI conversations are kept for the student's own history; a retention job is
  documented but not scheduled in this build.
- **Indian DPDP Act 2023:** the design follows the principles of purpose limitation, data
  minimisation, consent and correction. **COMPASS does not claim legal compliance**; a
  qualified review is required before any real student data is processed.

## 6. Operational security

- Ollama listens on `127.0.0.1:11434` only and is never exposed by the reverse proxy.
- The API binds to `127.0.0.1` in development. Production uses a TLS-terminating proxy.
- Secrets live in `.env` (git-ignored). `.env.example` contains no real value.
- Audit log records role changes, evidence verification, drive publication and resume
  approvals.
- Dependency note: SQLAlchemy is pinned to 1.4.54 because Windows Application Control blocks
  a native module shipped with 2.x. No security control was disabled to work around it.

## 7. Not implemented (honest list)

- CSRF tokens (the API is token-based, not cookie-based, so the current risk is low; this
  changes when the refresh-cookie plan is adopted).
- Per-user rate limits on the tutor beyond the shared limiter.
- Encryption at rest (delegated to the database host).
- Penetration testing.
- Automated dependency vulnerability scanning.
