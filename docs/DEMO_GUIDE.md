# Demonstration Guide

A 12-minute script that only uses features verified in `TEST_REPORT.md`.

## 0. Start

```bash
.venv/Scripts/python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
cd frontend && npm run dev
```

Open `http://127.0.0.1:5173`.

**Say this first:** "The student accounts are synthetic and labelled as demo. The job
listings are real, fetched from public Greenhouse boards. The curriculum is illustrative and
labelled unverified."

## 1. Sign in (30 s)

`student@compass.demo` / `Compass@2026`. Click **Student** to fill the form.

Point out the "Demo account" badge in the top bar. That badge is the honesty contract.

## 2. Dashboard (1 min)

Arjun Mehta, semester 5, CSE, target role Data Analyst.

- "33 % readiness" — label it as **coverage of role competencies with evidence**, not a
  chance of employment.
- Roles table: SQL partially demonstrated, Communication partially demonstrated.
- "Next moves": verify a skill, run a first mock interview.
- "Deadlines and notices": Northwind Technologies campus drive, application close date.
- Evidence feed: 10 records, each with a source.

## 3. Curriculum → concept (1.5 min)

Sidebar → Curriculum → a semester-5 subject → a unit → a concept (e.g. Normalisation or
Joins). Show:
- the concept description,
- the industry skills it maps to,
- the "Unverified curriculum" badge (say why),
- the concept-level tutor entry.

## 4. AI tutor with RAG (2 min)

Ask: **"Where is SQL used in industry analytics and what should I build to prove it?"**

While it runs (8-12 s), say: "Qwen3 4B runs locally through Ollama. Retrieval happens first:
MiniLM embeds the question, the knowledge base is searched, and only four chunks reach the
model. The answer cites [S1]."

Show the source chips under the answer. Then ask an unanswerable question:
**"What is the exact attendance rule in Anna University Regulation 2025?"**
The answer says the knowledge base has no such document. That is the failure mode working.

## 5. Evidence → competency (2 min)

Open **Skills → Projects**. Submit a project (title, repo link, summary, skills), then
sign in as faculty → **Evidence records** and submit the rubric review. Or show the already
seeded evidence list and explain provenance: each verified skill has an evidence record
with source, weight and confidence; self-reports stay weak and capped.

Then go back to the dashboard: readiness reflects the stored evidence and a **pending
resume suggestion** appears. (Dedicated assessments were removed in V2; the historical
records stay in the database and `/assessments*` returns 404.)

This is the core claim of the product: one piece of evidence updates every dependent view.

## 6. Roadmap and gaps (1 min)

Roadmap: nodes are prerequisites, completed ones are mint, recommended is violet, blocked is
grey. Gaps page: prioritised list with reason and next action.

## 7. Opportunities (1 min)

Opportunities: filter to internships or India. Each card shows source (Stripe / Vercel /
Figma), freshness, eligibility (eligible / potential / unknown) and missing skills.

Open one: the apply button goes to the employer's own URL. Bookmark it; the dashboard
deadline updates.

## 8. Resume (1 min)

Resume → show the ATS score, then the pending suggestion from step 5. Approve it. The
experience section updates and a version is recorded. Download the PDF.

Mention the guard: an approval is rejected if the text names a technology the student has no
evidence for.

## 9. COMPASS Studio (2 min)

Dashboard → drag the **globe** to rotate it → click it (**Enter COMPASS Studio**). Wait
for the transition. (On `/login` the globe says "Sign in to enter your workspace".)

- Hover the desk: label "Study workstation · Open". Click: camera eases in, the monitor
  shows a bounded 640 × 360 desktop with the live tutor, and the panel opens with the
  student's real data and an **Open** button to the tutor.
- Click the Bookshelf: curriculum panel. The trophy cabinet shows only earned achievements.
- Show the quality selector (Performance / High / Ultra), the drawing-buffer readout and
  the Project workbench (projects and practical evidence; there is no assessment station).
- Press Escape / Close: the camera returns to the room.
- **Exit Studio**: back to the same dashboard, same numbers. Say: "One database, two
  interfaces."

## 10. Faculty (1 min)

Sign out → `faculty@compass.demo` / `Compass@2026`.

Faculty overview: department readiness, common gaps, subject trends, cohort size 6 (not
suppressed). Point out that student conversations and resumes are not visible here.

## 11. Placement officer (1 min)

`placement@compass.demo` / `Compass@2026`.

Placement → Northwind Technologies drive → view eligible students with reasons
("CSE, CGPA 8.2 ≥ 7.0, 0 backlogs"). Create a new drive as a draft if time allows.

## 12. Close (30 s)

"Every number came from stored evidence. Missing evidence is shown as unknown, not as
failure. The AI writes prose, never scores. And the 3D room is not a separate app."

## Recovery lines

| Problem | What to say |
| --- | --- |
| Tutor takes 30 s | "Qwen3 shares the GPU with the 3D scene. Close Studio and it returns to about 9 s." |
| Tutor says the model did not answer | "Ollama is not running. `ollama serve`, then retry. No data left the machine." |
| No opportunities | "The last sync failed; the existing listings are kept. Trigger a sync from the sources panel." |
| Readiness looks low | "That is the point: 7 evidenced skills against 14 required. The gaps list is the product." |
