"""End-to-end journey check against the running API.

Covers: tutor (local model), assessment submit and evidence propagation,
readiness change, resume suggestion approval, PDF export, placement eligibility,
faculty verification and analytics.

Usage: .venv/Scripts/python.exe scripts/journey_check.py
"""

from __future__ import annotations

import sys

import httpx

BASE = "http://127.0.0.1:8000/api/v1"
PASSWORD = "Compass@2026"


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

        assessments = client.get(f"{BASE}/assessments", headers=student).json()
        target = next((item for item in assessments if "SQL" in item["title"]), assessments[0])
        detail = client.get(f"{BASE}/assessments/{target['id']}", headers=student).json()
        answers = {}
        for question in detail["questions"]:
            if question["kind"] == "mcq" and question["options"]:
                answers[str(question["id"])] = question["options"][0]
            else:
                answers[str(question["id"])] = (
                    "A left join keeps every customer and fills missing values with null. "
                    "For example, count rows with COUNT(*) and non-null values with COUNT(column). "
                    "Use COALESCE and GROUP BY to total orders per customer."
                )
        result = client.post(f"{BASE}/assessments/{target['id']}/submit", json={"answers": answers}, headers=student)
        if result.status_code != 200:
            print("FAIL assessment submit", result.status_code, result.text[:300])
            failures += 1
        else:
            payload = result.json()
            print(f"assessment score: {payload['score']} status: {payload['status']} awarded: {payload['awarded_skills']}")

        after = client.get(f"{BASE}/careers/gaps", headers=student).json()
        print(f"readiness after: {after['readiness']}")

        resume = client.get(f"{BASE}/resume/me", headers=student).json()
        pending = [item for item in resume["suggestions"] if item["status"] == "pending"]
        print(f"pending resume suggestions: {len(pending)}")
        if pending:
            decision = client.post(
                f"{BASE}/resume/me/suggestions/{pending[0]['id']}", json={"action": "approve"}, headers=student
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
        print("faculty overview:", overview.status_code, "cohort", data.get("cohort_size"), "suppressed", data.get("suppressed"))
        if overview.status_code != 200:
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
