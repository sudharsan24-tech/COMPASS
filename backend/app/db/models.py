"""Relational model for COMPASS.

SQLAlchemy 1.4 declarative style so the project runs on this Windows machine
where Application Control blocks the 2.x compiled extension.

Every table uses integer surrogate keys, explicit timestamps and foreign keys.
Vectors are stored as JSON arrays of 384 floats in `embedding`; PostgreSQL adds
a native pgvector column through the migration for indexed search.
"""

from __future__ import annotations

import datetime as dt
from typing import Optional

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .base import Base


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class TimestampMixin:
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


# ---------------------------------------------------------------------------
# Identity and institutions
# ---------------------------------------------------------------------------
class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(160), nullable=False)
    role = Column(String(20), nullable=False, index=True)  # student | faculty | placement
    is_active = Column(Boolean, default=True, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    last_login_at = Column(DateTime(timezone=True))

    student_profile = relationship("StudentProfile", back_populates="user", uselist=False)
    faculty_profile = relationship("FacultyProfile", back_populates="user", uselist=False)
    placement_profile = relationship("PlacementProfile", back_populates="user", uselist=False)


class Institution(Base):
    __tablename__ = "institutions"

    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    short_name = Column(String(40))
    city = Column(String(120))
    state = Column(String(120))


class Department(Base):
    __tablename__ = "departments"
    __table_args__ = (UniqueConstraint("institution_id", "code", name="uq_department_code"),)

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    name = Column(String(160), nullable=False)
    code = Column(String(20), nullable=False)
    degree = Column(String(120), default="B.E.")


class Regulation(Base):
    __tablename__ = "regulations"

    id = Column(Integer, primary_key=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    code = Column(String(40), nullable=False)  # e.g. "2025"
    year = Column(Integer, nullable=False)
    source_note = Column(Text)


class StudentProfile(Base, TimestampMixin):
    __tablename__ = "student_profiles"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    institution_id = Column(Integer, ForeignKey("institutions.id"))
    department_id = Column(Integer, ForeignKey("departments.id"))
    regulation_id = Column(Integer, ForeignKey("regulations.id"))
    current_semester = Column(Integer, default=1)
    graduation_year = Column(Integer)
    cgpa = Column(Float)
    backlog_count = Column(Integer, default=0)
    target_role_id = Column(Integer, ForeignKey("career_roles.id"))
    github_url = Column(String(300))
    linkedin_url = Column(String(300))
    location_preference = Column(String(120))
    interests = Column(JSON, default=list)
    preferred_difficulty = Column(String(20), default="beginner")
    is_demo = Column(Boolean, default=False, nullable=False)
    onboarding_complete = Column(Boolean, default=False, nullable=False)

    user = relationship("User", back_populates="student_profile")
    department = relationship("Department")
    institution = relationship("Institution")
    target_role = relationship("CareerRole")


class FacultyProfile(Base, TimestampMixin):
    __tablename__ = "faculty_profiles"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"))
    designation = Column(String(80))

    user = relationship("User", back_populates="faculty_profile")
    department = relationship("Department")


class PlacementProfile(Base, TimestampMixin):
    __tablename__ = "placement_profiles"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    institution_id = Column(Integer, ForeignKey("institutions.id"))
    office = Column(String(120))

    user = relationship("User", back_populates="placement_profile")
    institution = relationship("Institution")


# ---------------------------------------------------------------------------
# Curriculum
# ---------------------------------------------------------------------------
class CurriculumDocument(Base, TimestampMixin):
    __tablename__ = "curriculum_documents"

    id = Column(Integer, primary_key=True)
    department_id = Column(Integer, ForeignKey("departments.id"))
    regulation_id = Column(Integer, ForeignKey("regulations.id"))
    title = Column(String(240), nullable=False)
    file_name = Column(String(240))
    page_count = Column(Integer)
    extraction_method = Column(String(30), default="text")  # text | ocr | manual
    status = Column(String(20), default="imported")  # imported | reviewed
    source_note = Column(Text)
    imported_by = Column(Integer, ForeignKey("users.id"))
    raw_text_path = Column(String(400))


class Subject(Base, TimestampMixin):
    __tablename__ = "subjects"
    __table_args__ = (UniqueConstraint("department_id", "regulation_id", "semester", "code", name="uq_subject"),)

    id = Column(Integer, primary_key=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    regulation_id = Column(Integer, ForeignKey("regulations.id"))
    semester = Column(Integer, nullable=False, index=True)
    code = Column(String(40), nullable=False)
    title = Column(String(240), nullable=False)
    credits = Column(Float)
    description = Column(Text)
    learning_outcomes = Column(JSON, default=list)
    document_id = Column(Integer, ForeignKey("curriculum_documents.id"))
    verification_status = Column(String(20), default="unverified")  # unverified | faculty_reviewed
    source_ref = Column(String(300))

    units = relationship("Unit", back_populates="subject", cascade="all, delete-orphan", order_by="Unit.number")
    department = relationship("Department")


class Unit(Base, TimestampMixin):
    __tablename__ = "units"

    id = Column(Integer, primary_key=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False, index=True)
    number = Column(Integer, nullable=False)
    title = Column(String(240), nullable=False)
    hours = Column(Integer)

    subject = relationship("Subject", back_populates="units")
    concepts = relationship("Concept", back_populates="unit", cascade="all, delete-orphan")


class Concept(Base, TimestampMixin):
    __tablename__ = "concepts"

    id = Column(Integer, primary_key=True)
    unit_id = Column(Integer, ForeignKey("units.id"), nullable=False, index=True)
    name = Column(String(240), nullable=False)
    normalized_name = Column(String(240), nullable=False, index=True)
    description = Column(Text)
    learning_outcome = Column(Text)
    source_ref = Column(String(300))
    embedding = Column(JSON)
    industry_note = Column(Text)

    unit = relationship("Unit", back_populates="concepts")
    outgoing_prereqs = relationship(
        "ConceptPrerequisite", foreign_keys="ConceptPrerequisite.concept_id", cascade="all, delete-orphan"
    )


class ConceptPrerequisite(Base):
    __tablename__ = "concept_prerequisites"
    __table_args__ = (UniqueConstraint("concept_id", "prerequisite_id", name="uq_concept_prereq"),)

    id = Column(Integer, primary_key=True)
    concept_id = Column(Integer, ForeignKey("concepts.id"), nullable=False)
    prerequisite_id = Column(Integer, ForeignKey("concepts.id"), nullable=False)


# ---------------------------------------------------------------------------
# Skills and careers
# ---------------------------------------------------------------------------
class Skill(Base, TimestampMixin):
    __tablename__ = "skills"

    id = Column(Integer, primary_key=True)
    name = Column(String(120), unique=True, nullable=False)
    slug = Column(String(140), unique=True, nullable=False, index=True)
    category = Column(String(60), nullable=False)  # programming | data | cloud | ...
    description = Column(Text)
    verification_methods = Column(JSON, default=list)
    embedding = Column(JSON)
    source_note = Column(String(240))

    aliases = relationship("SkillAlias", back_populates="skill", cascade="all, delete-orphan")


class SkillAlias(Base):
    __tablename__ = "skill_aliases"
    __table_args__ = (UniqueConstraint("skill_id", "alias", name="uq_skill_alias"),)

    id = Column(Integer, primary_key=True)
    skill_id = Column(Integer, ForeignKey("skills.id"), nullable=False, index=True)
    alias = Column(String(120), nullable=False, index=True)

    skill = relationship("Skill", back_populates="aliases")


class SkillPrerequisite(Base):
    __tablename__ = "skill_prerequisites"
    __table_args__ = (UniqueConstraint("skill_id", "prerequisite_id", name="uq_skill_prereq"),)

    id = Column(Integer, primary_key=True)
    skill_id = Column(Integer, ForeignKey("skills.id"), nullable=False)
    prerequisite_id = Column(Integer, ForeignKey("skills.id"), nullable=False)


class ConceptSkill(Base):
    __tablename__ = "concept_skills"
    __table_args__ = (UniqueConstraint("concept_id", "skill_id", name="uq_concept_skill"),)

    id = Column(Integer, primary_key=True)
    concept_id = Column(Integer, ForeignKey("concepts.id"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id"), nullable=False, index=True)
    strength = Column(Float, default=1.0)
    method = Column(String(30), default="curated")  # curated | semantic


class CareerRole(Base, TimestampMixin):
    __tablename__ = "career_roles"

    id = Column(Integer, primary_key=True)
    title = Column(String(160), nullable=False)
    slug = Column(String(160), unique=True, nullable=False)
    description = Column(Text)
    responsibilities = Column(JSON, default=list)
    typical_tools = Column(JSON, default=list)
    project_ideas = Column(JSON, default=list)
    interview_topics = Column(JSON, default=list)
    related_concepts = Column(JSON, default=list)
    embedding = Column(JSON)
    source_note = Column(String(240))
    is_active = Column(Boolean, default=True, nullable=False)

    skills = relationship("CareerRoleSkill", back_populates="role", cascade="all, delete-orphan")


class CareerRoleSkill(Base):
    __tablename__ = "career_role_skills"
    __table_args__ = (UniqueConstraint("role_id", "skill_id", name="uq_role_skill"),)

    id = Column(Integer, primary_key=True)
    role_id = Column(Integer, ForeignKey("career_roles.id"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id"), nullable=False)
    weight = Column(Float, default=1.0, nullable=False)
    required_level = Column(Integer, default=3, nullable=False)  # 1..4
    is_core = Column(Boolean, default=True, nullable=False)

    role = relationship("CareerRole", back_populates="skills")
    skill = relationship("Skill")


# ---------------------------------------------------------------------------
# Student competency
# ---------------------------------------------------------------------------
class StudentSkill(Base, TimestampMixin):
    __tablename__ = "student_skills"
    __table_args__ = (UniqueConstraint("student_id", "skill_id", name="uq_student_skill"),)

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id"), nullable=False, index=True)
    level = Column(Integer, default=0, nullable=False)  # 0..4
    confidence = Column(Float, default=0.0, nullable=False)
    status = Column(String(24), default="untracked", nullable=False)
    # untracked | exposed | learning | self_reported | assessed | demonstrated | verified
    evidence_count = Column(Integer, default=0, nullable=False)
    last_evidence_at = Column(DateTime(timezone=True))

    skill = relationship("Skill")


class CompetencyEvidence(Base, TimestampMixin):
    __tablename__ = "competency_evidence"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id"), nullable=False, index=True)
    source_type = Column(String(30), nullable=False)  # assessment | project | github | faculty | certification
    source_ref = Column(String(400))
    level_awarded = Column(Integer, nullable=False)
    confidence = Column(Float, default=0.6, nullable=False)
    rubric = Column(JSON)
    note = Column(Text)
    verified_by = Column(Integer, ForeignKey("users.id"))
    is_verified = Column(Boolean, default=False, nullable=False)


# ---------------------------------------------------------------------------
# Deprecated assessment tables (COMPASS V2). Kept read-only for historical
# evidence provenance: competency_evidence rows may reference these records.
# No active route creates, scores or lists assessments.
# ---------------------------------------------------------------------------
class Assessment(Base, TimestampMixin):
    __tablename__ = "assessments"

    id = Column(Integer, primary_key=True)
    title = Column(String(240), nullable=False)
    kind = Column(String(24), default="quiz", nullable=False)  # quiz | descriptive | scenario | coding | rubric
    subject_id = Column(Integer, ForeignKey("subjects.id"))
    concept_id = Column(Integer, ForeignKey("concepts.id"))
    difficulty = Column(String(20), default="beginner")
    generated_by = Column(String(20), default="curated")  # curated | qwen3 | faculty
    status = Column(String(20), default="published")
    created_by = Column(Integer, ForeignKey("users.id"))
    time_limit_minutes = Column(Integer)

    questions = relationship("AssessmentQuestion", back_populates="assessment", cascade="all, delete-orphan", order_by="AssessmentQuestion.position")
    concept = relationship("Concept")
    subject = relationship("Subject")


class AssessmentQuestion(Base):
    __tablename__ = "assessment_questions"

    id = Column(Integer, primary_key=True)
    assessment_id = Column(Integer, ForeignKey("assessments.id"), nullable=False, index=True)
    position = Column(Integer, default=1)
    prompt = Column(Text, nullable=False)
    kind = Column(String(24), default="mcq", nullable=False)  # mcq | short | coding | scenario
    options = Column(JSON)
    answer_key = Column(Text)
    test_cases = Column(JSON)
    rubric = Column(JSON)
    skill_slugs = Column(JSON, default=list)
    explanation = Column(Text)
    points = Column(Float, default=1.0)

    assessment = relationship("Assessment", back_populates="questions")


class AssessmentAttempt(Base, TimestampMixin):
    __tablename__ = "assessment_attempts"

    id = Column(Integer, primary_key=True)
    assessment_id = Column(Integer, ForeignKey("assessments.id"), nullable=False, index=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    status = Column(String(20), default="in_progress", nullable=False)  # in_progress | submitted | reviewed
    score = Column(Float)
    max_score = Column(Float)
    answers = Column(JSON, default=dict)
    per_question = Column(JSON, default=dict)
    feedback = Column(Text)
    evaluated_by = Column(String(20), default="deterministic")
    submitted_at = Column(DateTime(timezone=True))
    started_at = Column(DateTime(timezone=True), default=utcnow)


class ProjectSubmission(Base, TimestampMixin):
    __tablename__ = "project_submissions"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    title = Column(String(240), nullable=False)
    description = Column(Text)
    github_url = Column(String(400))
    live_url = Column(String(400))
    tech_tags = Column(JSON, default=list)
    skill_slugs = Column(JSON, default=list)
    status = Column(String(24), default="submitted", nullable=False)  # submitted | reviewed | rejected
    rubric = Column(JSON)
    score = Column(Float)
    reviewer_id = Column(Integer, ForeignKey("users.id"))
    review_note = Column(Text)
    github_meta = Column(JSON)

    student = relationship("StudentProfile")


# ---------------------------------------------------------------------------
# Learning resources and roadmap
# ---------------------------------------------------------------------------
class LearningResource(Base, TimestampMixin):
    __tablename__ = "learning_resources"

    id = Column(Integer, primary_key=True)
    title = Column(String(240), nullable=False)
    url = Column(String(500), nullable=False)
    provider = Column(String(120))
    kind = Column(String(40), default="documentation")  # documentation | course | tutorial | practice | project
    description = Column(Text)
    cost = Column(String(20), default="free")  # free | paid | freemium
    level = Column(String(20), default="beginner")
    skill_id = Column(Integer, ForeignKey("skills.id"), index=True)
    source_note = Column(String(240))
    is_verified_url = Column(Boolean, default=True, nullable=False)


class ResourceProgress(Base, TimestampMixin):
    __tablename__ = "resource_progress"
    __table_args__ = (UniqueConstraint("student_id", "resource_id", name="uq_resource_progress"),)

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False)
    resource_id = Column(Integer, ForeignKey("learning_resources.id"), nullable=False)
    status = Column(String(20), default="bookmarked")  # bookmarked | in_progress | completed
    progress = Column(Integer, default=0)


class CareerRoadmap(Base, TimestampMixin):
    __tablename__ = "career_roadmaps"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    role_id = Column(Integer, ForeignKey("career_roles.id"), nullable=False)
    readiness = Column(Float)
    payload = Column(JSON, default=dict)

    role = relationship("CareerRole")


class StudentMilestone(Base, TimestampMixin):
    __tablename__ = "student_milestones"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id"))
    title = Column(String(240), nullable=False)
    kind = Column(String(30), default="skill")  # skill | project | assessment | opportunity | career
    status = Column(String(20), default="recommended")  # recommended | in_progress | completed
    priority = Column(Float, default=0.0)
    target_date = Column(DateTime(timezone=True))
    evidence_id = Column(Integer, ForeignKey("competency_evidence.id"))


# ---------------------------------------------------------------------------
# Opportunities
# ---------------------------------------------------------------------------
class OpportunitySource(Base, TimestampMixin):
    __tablename__ = "opportunity_sources"

    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False, unique=True)
    kind = Column(String(30), nullable=False)  # greenhouse | campus | curated | manual
    config = Column(JSON, default=dict)
    is_enabled = Column(Boolean, default=True, nullable=False)
    last_success_at = Column(DateTime(timezone=True))
    last_attempt_at = Column(DateTime(timezone=True))
    last_error = Column(Text)
    health = Column(String(20), default="unknown")  # healthy | degraded | failing | unknown


class Company(Base, TimestampMixin):
    __tablename__ = "companies"

    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False, index=True)
    description = Column(Text)
    website = Column(String(300))
    logo_url = Column(String(400))


class Opportunity(Base, TimestampMixin):
    __tablename__ = "opportunities"
    __table_args__ = (UniqueConstraint("source_id", "external_id", name="uq_opportunity_external"),)

    id = Column(Integer, primary_key=True)
    source_id = Column(Integer, ForeignKey("opportunity_sources.id"), nullable=False, index=True)
    external_id = Column(String(200), nullable=False)
    kind = Column(String(24), default="job", nullable=False)  # job | internship | hackathon | campus
    company_id = Column(Integer, ForeignKey("companies.id"))
    company_name = Column(String(200), nullable=False)
    title = Column(String(240), nullable=False)
    role_family = Column(String(120))
    location = Column(String(240))
    is_remote = Column(Boolean, default=False)
    description = Column(Text)
    employment_type = Column(String(60))
    apply_url = Column(String(600), nullable=False)
    posted_at = Column(DateTime(timezone=True))
    deadline = Column(DateTime(timezone=True))
    synced_at = Column(DateTime(timezone=True))
    last_seen_at = Column(DateTime(timezone=True))
    is_active = Column(Boolean, default=True, nullable=False)
    status = Column(String(24), default="open")  # draft | open | closed | archived
    required_skills = Column(JSON, default=list)
    preferred_skills = Column(JSON, default=list)
    embedding = Column(JSON)

    # Campus placement fields (institution provided)
    institution_id = Column(Integer, ForeignKey("institutions.id"))
    created_by = Column(Integer, ForeignKey("users.id"))
    ctc = Column(String(80))
    vacancies = Column(Integer)
    eligible_departments = Column(JSON, default=list)
    min_cgpa = Column(Float)
    max_backlogs = Column(Integer)
    graduation_year = Column(Integer)
    drive_date = Column(DateTime(timezone=True))
    registration_url = Column(String(600))
    rounds = Column(JSON, default=list)
    notes = Column(Text)

    source = relationship("OpportunitySource")
    company = relationship("Company")


class OpportunitySyncRun(Base, TimestampMixin):
    __tablename__ = "opportunity_sync_runs"

    id = Column(Integer, primary_key=True)
    source_id = Column(Integer, ForeignKey("opportunity_sources.id"), nullable=False, index=True)
    started_at = Column(DateTime(timezone=True), default=utcnow)
    finished_at = Column(DateTime(timezone=True))
    status = Column(String(20), default="running")  # running | success | partial | failed
    fetched = Column(Integer, default=0)
    created = Column(Integer, default=0)
    updated = Column(Integer, default=0)
    deactivated = Column(Integer, default=0)
    message = Column(Text)


class OpportunityBookmark(Base, TimestampMixin):
    __tablename__ = "opportunity_bookmarks"
    __table_args__ = (UniqueConstraint("student_id", "opportunity_id", name="uq_bookmark"),)

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False)
    opportunity_id = Column(Integer, ForeignKey("opportunities.id"), nullable=False)


class OpportunityApplication(Base, TimestampMixin):
    __tablename__ = "opportunity_applications"
    __table_args__ = (UniqueConstraint("student_id", "opportunity_id", name="uq_application"),)

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    opportunity_id = Column(Integer, ForeignKey("opportunities.id"), nullable=False, index=True)
    status = Column(String(24), default="interested", nullable=False)
    # interested | applied | screening | interview | selected | rejected | withdrawn
    note = Column(Text)
    applied_at = Column(DateTime(timezone=True))


# ---------------------------------------------------------------------------
# Resume
# ---------------------------------------------------------------------------
class ResumeProfile(Base, TimestampMixin):
    __tablename__ = "resume_profiles"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), unique=True, nullable=False)
    headline = Column(String(240))
    summary = Column(Text)
    content = Column(JSON, default=dict)
    target_role_id = Column(Integer, ForeignKey("career_roles.id"))
    ats_score = Column(Float)
    completeness = Column(Float)
    last_exported_at = Column(DateTime(timezone=True))


class ResumeVersion(Base, TimestampMixin):
    __tablename__ = "resume_versions"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    version = Column(Integer, nullable=False)
    content = Column(JSON, default=dict)
    note = Column(String(300))
    created_by = Column(Integer, ForeignKey("users.id"))


class ResumeSuggestion(Base, TimestampMixin):
    __tablename__ = "resume_suggestions"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    evidence_id = Column(Integer, ForeignKey("competency_evidence.id"))
    section = Column(String(40), default="skills")
    proposed_text = Column(Text, nullable=False)
    rationale = Column(Text)
    status = Column(String(20), default="pending", nullable=False)  # pending | approved | rejected
    decided_at = Column(DateTime(timezone=True))


# ---------------------------------------------------------------------------
# Interviews
# ---------------------------------------------------------------------------
class InterviewSession(Base, TimestampMixin):
    __tablename__ = "interview_sessions"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    role_id = Column(Integer, ForeignKey("career_roles.id"))
    mode = Column(String(24), default="technical")  # technical | hr | behavioral | mixed
    status = Column(String(20), default="active")  # active | completed
    current_index = Column(Integer, default=0)
    score = Column(Float)
    feedback = Column(Text)
    completed_at = Column(DateTime(timezone=True))

    turns = relationship("InterviewTurn", back_populates="session", cascade="all, delete-orphan", order_by="InterviewTurn.index")


class InterviewTurn(Base):
    __tablename__ = "interview_turns"

    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey("interview_sessions.id"), nullable=False, index=True)
    index = Column(Integer, default=0)
    question = Column(Text, nullable=False)
    question_kind = Column(String(24), default="concept")
    answer = Column(Text)
    score = Column(Float)
    feedback = Column(Text)
    rubric = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    session = relationship("InterviewSession", back_populates="turns")


# ---------------------------------------------------------------------------
# AI, notifications, audit, Studio
# ---------------------------------------------------------------------------
class AIConversation(Base, TimestampMixin):
    __tablename__ = "ai_conversations"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=False, index=True)
    title = Column(String(240), default="Study session")
    subject_id = Column(Integer, ForeignKey("subjects.id"))
    concept_id = Column(Integer, ForeignKey("concepts.id"))


class AIMessage(Base, TimestampMixin):
    __tablename__ = "ai_messages"

    id = Column(Integer, primary_key=True)
    conversation_id = Column(Integer, ForeignKey("ai_conversations.id"), nullable=False, index=True)
    role = Column(String(16), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    sources = Column(JSON, default=list)
    latency_ms = Column(Integer)
    model = Column(String(80))


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    kind = Column(String(30), default="info")
    title = Column(String(240), nullable=False)
    body = Column(Text)
    link = Column(String(300))
    read_at = Column(DateTime(timezone=True))


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    action = Column(String(80), nullable=False)
    resource = Column(String(120))
    detail = Column(JSON)
    ip = Column(String(64))
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class StudioState(Base, TimestampMixin):
    __tablename__ = "studio_states"

    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("student_profiles.id"), unique=True, nullable=False)
    quality = Column(String(20), default="high")  # performance | high | ultra (legacy: balanced, low)
    last_object = Column(String(40))
    visited_count = Column(Integer, default=0)
    state = Column(JSON, default=dict)


# ---------------------------------------------------------------------------
# Knowledge base
# ---------------------------------------------------------------------------
class KnowledgeDocument(Base, TimestampMixin):
    __tablename__ = "knowledge_documents"

    id = Column(Integer, primary_key=True)
    title = Column(String(240), nullable=False)
    source_url = Column(String(600))
    source_type = Column(String(40), default="curriculum")  # curriculum | industry | role | resource | interview
    version = Column(String(40), default="1")
    licence = Column(String(120))
    source_note = Column(Text)
    ingestion_date = Column(DateTime(timezone=True), default=utcnow)
    checksum = Column(String(64))


class KnowledgeChunk(Base):
    __tablename__ = "knowledge_chunks"
    __table_args__ = (UniqueConstraint("document_id", "chunk_index", name="uq_chunk_index"),)

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("knowledge_documents.id"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    heading = Column(String(240))
    page_ref = Column(String(40))
    content_type = Column(String(40), default="text")
    subject_id = Column(Integer, ForeignKey("subjects.id"))
    concept_id = Column(Integer, ForeignKey("concepts.id"))
    role_slug = Column(String(160))
    token_count = Column(Integer)
    embedding = Column(JSON)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


Index("ix_knowledge_chunk_role", KnowledgeChunk.role_slug)
Index("ix_opportunity_active", Opportunity.is_active, Opportunity.status)
Index("ix_evidence_student_source", CompetencyEvidence.student_id, CompetencyEvidence.source_type)
