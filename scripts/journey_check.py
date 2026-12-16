"""End-to-end journey check against the running API (COMPASS V2).

Covers: profile, project submission and faculty rubric review as competency
evidence, skill profile update, readiness recalculation, roadmap, opportunity
recommendation, resume suggestion approval, PDF export, placement eligibility,
faculty verification and tutor answer quality.

Usage: .venv/Scripts/python.exe scripts/journey_check.py
"""

from __future__ import annotations

import httpx

BASE = "http://127.0.0.1:8000/api/v1"
PASSWORD = "Compass@2026"
PROJECT_TITLE = "Journey check: student analytics dashboard"


def login(client: httpx.Client, email: str) -> dict:
    response = client.post(f"{BASE}/auth/login", json={"email": email, "password": PASSWORD})
    response.raise_for_status()
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def main() -> int:
    failures = 0
    with httpx.Client(timeout=240) as client:
        student = login(client, "student@compass.demo")
        faculty = login(client, "faculty@compass.demo")
        placement = login(client, "placement@compass.demo")

        before = client.get(f"{BASE}/careers/gaps", headers=student).json()
        print(f"readiness before: {before['readiness']}")

        # The dedicated assessment feature is retired: the API must not serve it.
        retired = client.get(f"{BASE}/assessments", headers=student)
        print(f"retired /assessments route: {retired.status_code}")
        if retired.status_code != 404:
            failures += 1

        # Reuse the journey project when it exists so repeated runs stay clean.
        mine = client.get(f"{BASE}/projects/me", headers=student).json()
        existing = next((item for item in mine if item["title"] == PROJECT_TITLE), None)
        if existing is None:
            created = client.post(
                f"{BASE}/projects",
                json={
                    "title": PROJECT_TITLE,
                    "description": "A dashboard that visualises evidence over time and explains each readiness value.",
                    "github_url": "https://github.com/example/student-analytics-dashboard",
                    "tech_tags": ["python", "sql", "react"],
                    "skill_slugs": ["python", "sql", "data-visualization"],
                },
                headers=student,
            )
            if created.status_code != 201:
                print("FAIL project submit", created.status_code, created.text[:300])
                failures += 1
                project_id = None
            else:
                project_id = created.json()["id"]
        else:
            project_id = existing["id"]
            if existing["status"] != "reviewed":
                # Already submitted by an earlier run; review it now.
                pass

        if project_id is not None:
            pending = client.get(f"{BASE}/faculty/projects/pending", headers=faculty).json()
            needs_review = any(item["id"] == project_id for item in pending)
            if needs_review:
                reviewed = client.post(
                    f"{BASE}/projects/{project_id}/review",
                    json={
                        "rubric": {
                            "correctness": 3.5,
                            "depth": 3.5,
                            "clarity": 4,
                            "testing": 3,
                            "impact": 3.5,
                        },
                        "note": "Journey check: clear evidence of Python and SQL skills.",
                        "approve": True,
                    },
                    headers=faculty,
                )
                if reviewed.status_code != 200:
                    print("FAIL project review", reviewed.status_code, reviewed.text[:300])
                    failures += 1
                else:
                    payload = reviewed.json()
                    print(f"project review: score {payload['score']} awarded {payload['awarded_skills']}")
            else:
                print("project already reviewed in an earlier run")

        skills = client.get(f"{BASE}/skills/me", headers=student).json()
        first = next((item for item in skills if item["slug"] == "sql"), None)
        print(f"skill profile after evidence: sql -> {first['status'] if first else 'missing'} level {first['level'] if first else 0}")

        after = client.get(f"{BASE}/careers/gaps", headers=student).json()
        print(f"readiness after: {after['readiness']}")

        roadmap = client.get(f"{BASE}/careers/roadmap", headers=student).json()
        print(f"roadmap nodes: {len(roadmap['nodes'])}, next: {roadmap.get('next', [])[:3]}, cycle-free: {len(roadmap.get('cycles', [])) == 0}")

        recommended = client.get(f"{BASE}/opportunities/recommended?limit=3", headers=student).json()
        print(f"opportunity recommendations: {len(recommended['opportunities'])}")

        resume = client.get(f"{BASE}/resume/me", headers=student).json()
        pending_suggestions = [item for item in resume["suggestions"] if item["status"] == "pending"]
        print(f"pending resume suggestions: {len(pending_suggestions)}")
        if pending_suggestions:
            decision = client.post(
                f"{BASE}/resume/me/suggestions/{pending_suggestions[0]['id']}", json={"action": "approve"}, headers=student
            )
            print("approve suggestion:", decision.status_code, decision.json().get("status"))
            if decision.status_code != 200:
                failures += 1

        pdf = client.get(f"{BASE}/resume/me/export.pdf", headers=student)
        print(f"pdf export: {pdf.status_code} {len(pdf.content)} bytes {pdf.headers.get('content-type')}")
        if pdf.status_code != 200 or not pdf.content.startswith(b"%PDF"):
            failures += 1

        drives = client.get(f"{BASE}/placement/drives", headers=placement).json()
        if drives:
            eligible = client.get(f"{BASE}/placement/drives/{drives[0]['id']}/eligible", headers=placement)
            print("eligible students:", eligible.status_code, eligible.json().get("count"))
            if eligible.status_code != 200:
                failures += 1

        overview = client.get(f"{BASE}/faculty/overview", headers=faculty)
        data = overview.json()
        print(
            "faculty overview:", overview.status_code, "cohort", data.get("cohort_size"),
            "suppressed", data.get("suppressed"), "evidence", data.get("evidence_stats"),
        )
        if overview.status_code != 200 or "assessment_stats" in data:
            failures += 1

        tutor = client.post(
            f"{BASE}/tutor/chat",
            json={"question": "Where is SQL used in industry analytics and what should I build to prove it?", "difficulty": "beginner"},
            headers=student,
        )
        if tutor.status_code != 200:
            print("FAIL tutor", tutor.status_code, tutor.text[:300])
            failures += 1
        else:
            answer = tutor.json()
            text = answer["answer"]
            leaked = any(marker in text for marker in ("</think>", "We are given", "I must cite", "The instructions say"))
            print(f"tutor: {answer['latency_ms']} ms, grounded={answer['grounded']}, sources={len(answer['sources'])}, reasoning_leak={leaked}")
            print("answer preview:", text[:260].replace("\n", " "))
            if leaked or not text.strip():
                failures += 1

    print(f"\n{'PASS' if failures == 0 else 'FAIL'} ({failures} failure(s))")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
