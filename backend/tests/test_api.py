"""API tests: authentication, role separation and ownership.

These run against the seeded local database. They are read-only except for a
single self-report that is idempotent.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app

PASSWORD = "Compass@2026"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def token(client: TestClient, email: str) -> str:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth(token_value: str) -> dict:
    return {"Authorization": f"Bearer {token_value}"}


def test_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["database"] == "ok"


def test_login_rejects_wrong_password(client):
    response = client.post("/api/v1/auth/login", json={"email": "student@compass.demo", "password": "wrongpass1"})
    assert response.status_code == 401


def test_protected_route_requires_token(client):
    assert client.get("/api/v1/students/me/dashboard").status_code == 401


def test_student_cannot_read_faculty_analytics(client):
    student = token(client, "student@compass.demo")
    response = client.get("/api/v1/faculty/overview", headers=auth(student))
    assert response.status_code == 403


def test_faculty_cannot_read_student_dashboard(client):
    faculty = token(client, "faculty@compass.demo")
    response = client.get("/api/v1/students/me/dashboard", headers=auth(faculty))
    assert response.status_code == 403


def test_placement_cannot_create_student_evidence(client):
    placement = token(client, "placement@compass.demo")
    response = client.post("/api/v1/skills/me/self-report", json={"skill_slug": "sql"}, headers=auth(placement))
    assert response.status_code == 403


def test_student_dashboard_shape(client):
    student = token(client, "student@compass.demo")
    response = client.get("/api/v1/students/me/dashboard", headers=auth(student))
    assert response.status_code == 200
    body = response.json()
    assert "readiness" in body and "skills" in body
    assert body["note"]


def test_readiness_is_explainable(client):
    student = token(client, "student@compass.demo")
    response = client.get("/api/v1/careers/matches", headers=auth(student))
    assert response.status_code == 200
    matches = response.json()["matches"]
    assert matches
    first = matches[0]
    assert 0 <= first["readiness"] <= 100
    assert first["skills"]
    assert all("classification" in skill for skill in first["skills"])


def test_opportunity_recommendations_have_eligibility(client):
    student = token(client, "student@compass.demo")
    response = client.get("/api/v1/opportunities/recommended?limit=5", headers=auth(student))
    assert response.status_code == 200
    rows = response.json()["opportunities"]
    assert rows
    assert all(row["eligibility"] in {"eligible", "potential", "unknown", "not_eligible"} for row in rows)


def test_campus_drive_eligibility_is_rule_based(client):
    placement = token(client, "placement@compass.demo")
    drives = client.get("/api/v1/placement/drives", headers=auth(placement)).json()
    assert drives
    eligible = client.get(f"/api/v1/placement/drives/{drives[0]['id']}/eligible", headers=auth(placement))
    assert eligible.status_code == 200
    assert "students" in eligible.json()


def test_self_report_is_weak_evidence(client):
    student = token(client, "student@compass.demo")
    response = client.post("/api/v1/skills/me/self-report", json={"skill_slug": "kubernetes"}, headers=auth(student))
    assert response.status_code == 200
    body = response.json()
    assert body["status"] in {"self_reported", "learning", "assessed", "demonstrated", "verified"}
    assert "weak evidence" in body["note"]


def test_resume_export_is_a_pdf(client):
    student = token(client, "student@compass.demo")
    response = client.get("/api/v1/resume/me/export.pdf", headers=auth(student))
    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")


def test_curriculum_is_labelled_unverified(client):
    student = token(client, "student@compass.demo")
    subjects = client.get("/api/v1/catalog/subjects", headers=auth(student)).json()
    assert subjects
    assert all(subject["verification_status"] in {"unverified", "faculty_reviewed"} for subject in subjects)


def test_unknown_opportunity_returns_404(client):
    student = token(client, "student@compass.demo")
    assert client.get("/api/v1/opportunities/999999", headers=auth(student)).status_code == 404


def test_retired_assessment_routes_are_gone(client):
    student = token(client, "student@compass.demo")
    for method, path in (
        ("get", "/api/v1/assessments"),
        ("get", "/api/v1/assessments/1"),
        ("get", "/api/v1/assessments/me/attempts"),
        ("post", "/api/v1/assessments/1/submit"),
        ("post", "/api/v1/assessments/generate"),
    ):
        response = getattr(client, method)(path, headers=auth(student))
        assert response.status_code == 404, (path, response.status_code)


def test_dashboard_has_no_active_assessment_metrics(client):
    student = token(client, "student@compass.demo")
    body = client.get("/api/v1/students/me/dashboard", headers=auth(student)).json()
    assert "assessments" not in body
    assert all(action["kind"] != "assessment" for action in body["next_actions"])
    faculty = token(client, "faculty@compass.demo")
    overview = client.get("/api/v1/faculty/overview", headers=auth(faculty)).json()
    assert "assessment_stats" not in overview
    assert "evidence_stats" in overview


def test_studio_quality_aliases_are_normalised(client):
    student = token(client, "student@compass.demo")
    current = client.get("/api/v1/students/me/studio", headers=auth(student)).json()
    assert current["quality"] in {"performance", "high", "ultra"}
    # Legacy value maps to the new mode name; restore the original value afterwards.
    response = client.patch("/api/v1/students/me/studio", json={"quality": "low"}, headers=auth(student))
    assert response.status_code == 200
    assert response.json()["quality"] == "performance"
    restore = client.patch("/api/v1/students/me/studio", json={"quality": current["quality"]}, headers=auth(student))
    assert restore.status_code == 200
