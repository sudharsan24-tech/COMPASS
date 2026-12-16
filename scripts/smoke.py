"""Smoke test the running API for all three roles.

Usage: .venv/Scripts/python.exe scripts/smoke.py [base_url]
"""

from __future__ import annotations

import json
import sys

import httpx

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://127.0.0.1:8000/api/v1"
PASSWORD = "Compass@2026"

CHECKS = [
    ("student@compass.demo", "students/me/dashboard"),
    ("student@compass.demo", "careers/matches"),
    ("student@compass.demo", "careers/gaps"),
    ("student@compass.demo", "careers/roadmap"),
    ("student@compass.demo", "opportunities/recommended?limit=3"),
    ("student@compass.demo", "opportunities/sources"),
    ("student@compass.demo", "skills/me"),
    ("student@compass.demo", "resume/me"),
    ("student@compass.demo", "students/me/studio"),
    ("student@compass.demo", "catalog/roles"),
    ("student@compass.demo", "catalog/subjects"),
    ("student@compass.demo", "projects/me"),
    ("student@compass.demo", "students/me/studio"),
    ("faculty@compass.demo", "faculty/overview"),
    ("faculty@compass.demo", "faculty/subjects"),
    ("placement@compass.demo", "placement/drives"),
]


def main() -> int:
    failures = 0
    tokens: dict[str, str] = {}
    with httpx.Client(timeout=60) as client:
        for email, path in CHECKS:
            if email not in tokens:
                response = client.post(f"{BASE}/auth/login", json={"email": email, "password": PASSWORD})
                if response.status_code != 200:
                    print(f"LOGIN FAIL {email}: {response.status_code} {response.text[:200]}")
                    failures += 1
                    continue
                tokens[email] = response.json()["access_token"]
            response = client.get(f"{BASE}/{path}", headers={"Authorization": f"Bearer {tokens[email]}"})
            body = response.text
            ok = response.status_code == 200
            failures += 0 if ok else 1
            print(f"{'OK  ' if ok else 'FAIL'} {path:45s} {response.status_code} {len(body):6d} bytes")
            if not ok:
                print("     ", body[:300])
            elif path == "careers/gaps":
                data = response.json()
                print("      readiness", data.get("readiness"), "gaps", len(data.get("gaps", [])))
            elif path == "opportunities/recommended?limit=3":
                data = response.json()
                for row in data.get("opportunities", []):
                    print("      ", row["eligibility"], row["score"], row["company"], "-", row["title"][:50])
    print(f"\n{'PASS' if failures == 0 else 'FAIL'}: {len(CHECKS) - failures}/{len(CHECKS)} checks")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
