"""Validated request and response schemas."""

from __future__ import annotations

import datetime as dt
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    institution_id: Optional[int] = None
    department_id: Optional[int] = None
    current_semester: int = Field(default=1, ge=1, le=8)

    @field_validator("password")
    @classmethod
    def _password_strength(cls, value: str) -> str:
        if value.isalpha() or value.isdigit():
            raise ValueError("Use at least one letter and one number")
        return value


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Dict[str, Any]


class ProfileUpdate(BaseModel):
    current_semester: Optional[int] = Field(default=None, ge=1, le=12)
    graduation_year: Optional[int] = Field(default=None, ge=2000, le=2100)
    cgpa: Optional[float] = Field(default=None, ge=0, le=10)
    backlog_count: Optional[int] = Field(default=None, ge=0, le=40)
    target_role_id: Optional[int] = None
    github_url: Optional[str] = Field(default=None, max_length=300)
    linkedin_url: Optional[str] = Field(default=None, max_length=300)
    location_preference: Optional[str] = Field(default=None, max_length=120)
    interests: Optional[List[str]] = None
    preferred_difficulty: Optional[Literal["beginner", "intermediate", "advanced"]] = None
    department_id: Optional[int] = None
    regulation_id: Optional[int] = None


class TutorRequest(BaseModel):
    question: str = Field(min_length=3, max_length=4000)
    concept_id: Optional[int] = None
    subject_id: Optional[int] = None
    conversation_id: Optional[int] = None
    difficulty: Optional[Literal["beginner", "intermediate", "advanced"]] = None


class AssessmentSubmit(BaseModel):
    answers: Dict[str, str]


class GenerateAssessmentRequest(BaseModel):
    concept_id: int
    kind: Literal["quiz", "short", "scenario"] = "quiz"
    difficulty: Literal["beginner", "intermediate", "advanced"] = "beginner"
    count: int = Field(default=4, ge=2, le=8)


class SelfReportRequest(BaseModel):
    skill_slug: str


class ProjectCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=4000)
    github_url: Optional[str] = Field(default=None, max_length=400)
    live_url: Optional[str] = Field(default=None, max_length=400)
    tech_tags: List[str] = []
    skill_slugs: List[str] = []


class ProjectReview(BaseModel):
    rubric: Dict[str, float]
    note: Optional[str] = None
    approve: bool = True


class ApplicationUpdate(BaseModel):
    status: Literal["interested", "applied", "screening", "interview", "selected", "rejected", "withdrawn"]
    note: Optional[str] = Field(default=None, max_length=1000)


class CampusDriveCreate(BaseModel):
    company_name: str = Field(min_length=2, max_length=200)
    company_description: Optional[str] = None
    role_title: str = Field(min_length=2, max_length=200)
    description: Optional[str] = None
    location: Optional[str] = None
    ctc: Optional[str] = Field(default=None, max_length=80)
    vacancies: Optional[int] = Field(default=None, ge=1, le=100000)
    eligible_departments: List[str] = []
    min_cgpa: Optional[float] = Field(default=None, ge=0, le=10)
    max_backlogs: Optional[int] = Field(default=None, ge=0, le=40)
    graduation_year: Optional[int] = Field(default=None, ge=2000, le=2100)
    required_skills: List[str] = []
    preferred_skills: List[str] = []
    deadline: Optional[dt.datetime] = None
    drive_date: Optional[dt.datetime] = None
    registration_url: Optional[str] = Field(default=None, max_length=600)
    rounds: List[Dict[str, Any]] = []
    notes: Optional[str] = None
    status: Literal["draft", "published", "closed", "archived"] = "draft"


class CampusDriveUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    ctc: Optional[str] = None
    vacancies: Optional[int] = None
    eligible_departments: Optional[List[str]] = None
    min_cgpa: Optional[float] = None
    max_backlogs: Optional[int] = None
    graduation_year: Optional[int] = None
    deadline: Optional[dt.datetime] = None
    drive_date: Optional[dt.datetime] = None
    registration_url: Optional[str] = None
    rounds: Optional[List[Dict[str, Any]]] = None
    required_skills: Optional[List[str]] = None
    preferred_skills: Optional[List[str]] = None
    notes: Optional[str] = None
    status: Optional[Literal["draft", "published", "closed", "archived"]] = None


class ResumeContentUpdate(BaseModel):
    headline: Optional[str] = Field(default=None, max_length=240)
    summary: Optional[str] = Field(default=None, max_length=2000)
    content: Dict[str, Any]


class SuggestionDecision(BaseModel):
    action: Literal["approve", "reject"]
    edited_text: Optional[str] = Field(default=None, max_length=600)


class InterviewStart(BaseModel):
    role_id: Optional[int] = None
    mode: Literal["technical", "hr", "behavioral", "mixed"] = "technical"
    count: int = Field(default=4, ge=2, le=8)


class InterviewAnswer(BaseModel):
    answer: str = Field(min_length=1, max_length=6000)


class StudioStateUpdate(BaseModel):
    quality: Optional[Literal["high", "balanced", "low"]] = None
    last_object: Optional[str] = Field(default=None, max_length=40)
    visited: bool = False


class CurriculumImportRequest(BaseModel):
    subject: Dict[str, Any]
