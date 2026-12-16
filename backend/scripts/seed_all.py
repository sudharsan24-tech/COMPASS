"""Build the COMPASS demonstration environment.

Run from the repository root:
    .venv/Scripts/python.exe -m backend.scripts.seed_all

Creates institutions, departments, the illustrative curriculum, skills, career
roles, learning resources, the knowledge base, curated assessments and labeled
demo accounts. All demo student records carry is_demo = true. Nothing in this
script creates a fake employer or a fake job listing.
"""

from __future__ import annotations

import asyncio
import datetime as dt
import json
import logging
import sys
from pathlib import Path

from sqlalchemy.orm import Session

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.ai.embeddings import service as embeddings  # noqa: E402
from backend.app.core.security import hash_password  # noqa: E402
from backend.app.db.base import SessionLocal, init_db  # noqa: E402
from backend.app.db.models import (  # noqa: E402
    Assessment,
    AssessmentQuestion,
    CareerRole,
    CareerRoleSkill,
    Company,
    Concept,
    Department,
    FacultyProfile,
    Institution,
    LearningResource,
    Opportunity,
    OpportunitySource,
    PlacementProfile,
    Regulation,
    ResumeSuggestion,
    Skill,
    SkillAlias,
    SkillPrerequisite,
    StudentProfile,
    StudentSkill,
    StudioState,
    Subject,
    Unit,
    User,
)
from backend.app.rag.ingest import ingest_directory  # noqa: E402
from backend.app.services.competency import record_evidence  # noqa: E402
from backend.app.services.curriculum import embed_subject, import_structured  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger("compass.seed")

DEMO_PASSWORD = "Compass@2026"


def load_json(relative: str) -> object:
    return json.loads((ROOT / relative).read_text(encoding="utf-8"))


def seed_institutions(db: Session) -> tuple[Institution, Department, Department]:
    institution = db.query(Institution).filter(Institution.short_name == "AU").first()
    if institution is None:
        institution = Institution(
            name="Anna University", short_name="AU", city="Chennai", state="Tamil Nadu"
        )
        db.add(institution)
        db.flush()
    cse = db.query(Department).filter(Department.code == "CSE", Department.institution_id == institution.id).first()
    if cse is None:
        cse = Department(institution_id=institution.id, name="Computer Science and Engineering", code="CSE", degree="B.E.")
        db.add(cse)
        db.flush()
    aids = db.query(Department).filter(Department.code == "AI-DS", Department.institution_id == institution.id).first()
    if aids is None:
        aids = Department(
            institution_id=institution.id,
            name="Artificial Intelligence and Data Science",
            code="AI-DS",
            degree="B.Tech.",
        )
        db.add(aids)
        db.flush()
    for department in (cse, aids):
        existing = db.query(Regulation).filter(Regulation.department_id == department.id, Regulation.code == "illustrative-2025").first()
        if existing is None:
            db.add(
                Regulation(
                    department_id=department.id,
                    code="illustrative-2025",
                    year=2025,
                    source_note=(
                        "Structural example only. The official Anna University Regulation 2025 document must be "
                        "uploaded by a faculty member before any subject is presented as official."
                    ),
                )
            )
    db.commit()
    return institution, cse, aids


def seed_skills(db: Session) -> dict[str, Skill]:
    payload = load_json("data/skills/skills.json")
    skills: dict[str, Skill] = {}
    to_embed: list[tuple[Skill, str]] = []
    for item in payload["skills"]:
        skill = db.query(Skill).filter(Skill.slug == item["slug"]).first()
        if skill is None:
            skill = Skill(slug=item["slug"], name=item["name"], category=item["category"])
            db.add(skill)
            db.flush()
        skill.name = item["name"]
        skill.category = item["category"]
        skill.description = item["description"]
        skill.source_note = payload.get("source_note", "")[:240]
        skill.verification_methods = ["assessment", "reviewed_project", "faculty_review"]
        skills[skill.slug] = skill
    db.flush()
    # Aliases
    for item in payload["skills"]:
        skill = skills[item["slug"]]
        for alias in item.get("aliases", []):
            if not alias:
                continue
            exists = (
                db.query(SkillAlias)
                .filter(SkillAlias.skill_id == skill.id, SkillAlias.alias == alias)
                .first()
            )
            if exists is None:
                db.add(SkillAlias(skill_id=skill.id, alias=alias))
    db.flush()
    # Prerequisites
    for parent, child in payload["prerequisites"]:
        if parent in skills and child in skills:
            exists = (
                db.query(SkillPrerequisite)
                .filter(
                    SkillPrerequisite.skill_id == skills[child].id,
                    SkillPrerequisite.prerequisite_id == skills[parent].id,
                )
                .first()
            )
            if exists is None:
                db.add(SkillPrerequisite(skill_id=skills[child].id, prerequisite_id=skills[parent].id))
    db.commit()

    # Embed descriptions once.
    todo = [(skill, f"{skill.name}. {skill.description or ''}") for skill in skills.values() if not skill.embedding]
    if todo:
        vectors = embeddings.embed_many([text for _, text in todo])
        for (skill, _), vector in zip(todo, vectors):
            skill.embedding = vector
        db.commit()
    return skills


def seed_roles(db: Session, skills: dict[str, Skill]) -> None:
    payload = load_json("data/career_roles/roles.json")
    missing: set[str] = set()
    for item in payload["roles"]:
        role = db.query(CareerRole).filter(CareerRole.slug == item["slug"]).first()
        if role is None:
            role = CareerRole(slug=item["slug"], title=item["title"])
            db.add(role)
        role.title = item["title"]
        role.description = item["description"]
        role.responsibilities = item["responsibilities"]
        role.typical_tools = item["typical_tools"]
        role.project_ideas = item["project_ideas"]
        role.interview_topics = item["interview_topics"]
        role.related_concepts = item["related_concepts"]
        role.source_note = payload.get("source_note", "")[:240]
        db.flush()
        for slug, weight, level in item["skills"]:
            if slug not in skills:
                missing.add(slug)
                continue
            link = (
                db.query(CareerRoleSkill)
                .filter(CareerRoleSkill.role_id == role.id, CareerRoleSkill.skill_id == skills[slug].id)
                .first()
            )
            if link is None:
                link = CareerRoleSkill(role_id=role.id, skill_id=skills[slug].id)
                db.add(link)
            link.weight = float(weight)
            link.required_level = int(level)
            link.is_core = float(weight) >= 0.7
    db.commit()
    if missing:
        logger.warning("Roles referenced unknown skills: %s", sorted(missing))
    for role in db.query(CareerRole).all():
        if not role.embedding:
            role.embedding = embeddings.embed(
                f"{role.title}. {role.description} Skills: {mentions(db, role)}"
            )
    db.commit()


def mentions(db: Session, role: CareerRole) -> str:
    return ", ".join(link.skill.name for link in role.skills)


def seed_resources(db: Session, skills: dict[str, Skill]) -> None:
    payload = load_json("data/resources/resources.json")
    for item in payload["resources"]:
        skill = skills.get(item["skill"])
        existing = db.query(LearningResource).filter(LearningResource.url == item["url"]).first()
        if existing is None:
            existing = LearningResource(url=item["url"])
            db.add(existing)
        existing.title = item["title"][:240]
        existing.provider = item["provider"]
        existing.kind = item["kind"]
        existing.cost = item["cost"]
        existing.level = item["level"]
        existing.description = item["description"]
        existing.skill_id = skill.id if skill else None
        existing.source_note = "Curated by COMPASS; official provider page."
        existing.is_verified_url = True
    db.commit()


def seed_curriculum(db: Session) -> None:
    payload = load_json("data/curriculum/sample_illustrative.json")
    for subject_payload in payload:
        subject = import_structured(
            db,
            subject_payload,
            source_note=(
                "Illustrative structure created for the COMPASS demonstration. "
                "Not the official Anna University curriculum."
            ),
        )
        if not subject.verification_status:
            subject.verification_status = "unverified"
        embed_subject(db, subject)
        db.commit()


def seed_knowledge(db: Session) -> None:
    titles = ingest_directory(db, ROOT / "data" / "knowledge")
    db.commit()
    logger.info("Knowledge documents: %s", titles)


CURATED_ASSESSMENTS = [
    {
        "title": "SQL joins and aggregation",
        "kind": "quiz",
        "difficulty": "beginner",
        "concept_names": ["SQL joins", "Aggregation and grouping"],
        "questions": [
            {
                "prompt": "You need every customer, including those with no orders. Which join keeps unmatched customers?",
                "kind": "mcq",
                "options": ["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "SELF JOIN"],
                "answer_key": "LEFT JOIN",
                "skill_slugs": ["sql"],
                "explanation": "A LEFT JOIN keeps all left-side rows and fills missing right-side values with NULL.",
            },
            {
                "prompt": "What is the difference between COUNT(*) and COUNT(column)?",
                "kind": "short",
                "options": [],
                "answer_key": "count rows, count non-null values, null, difference",
                "skill_slugs": ["sql"],
                "explanation": "COUNT(*) counts rows. COUNT(column) counts only non-NULL values.",
            },
            {
                "prompt": "Write a query that returns each customer id with the total value of their orders, including customers with no orders.",
                "kind": "short",
                "options": [],
                "answer_key": "left join, sum, coalesce, group by",
                "skill_slugs": ["sql", "database-design"],
                "explanation": "LEFT JOIN orders, SUM(amount) with COALESCE to 0, GROUP BY customer id.",
            },
        ],
    },
    {
        "title": "Complexity of core operations",
        "kind": "quiz",
        "difficulty": "beginner",
        "concept_names": ["Asymptotic analysis", "Hash tables", "Heaps and priority queues"],
        "questions": [
            {
                "prompt": "What is the expected time complexity of lookup in a hash table with a good hash function and a low load factor?",
                "kind": "mcq",
                "options": ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
                "answer_key": "O(1)",
                "skill_slugs": ["data-structures"],
                "explanation": "Expected constant time. Worst case degrades with collisions.",
            },
            {
                "prompt": "Explain why building a heap from an array takes O(n) time, not O(n log n).",
                "kind": "short",
                "options": [],
                "answer_key": "bottom-up, heapify, most nodes, low height, amortised",
                "skill_slugs": ["data-structures", "algorithms"],
                "explanation": "Bottom-up heapify: most nodes are near the leaves, so total work sums to O(n).",
            },
            {
                "prompt": "Implement a function that returns the k largest values in a list using a min-heap.",
                "kind": "coding",
                "options": [],
                "answer_key": "",
                "test_cases": {"static_checks": ["heap", "heappush", "heappop", "return"]},
                "skill_slugs": ["algorithms", "python"],
                "explanation": "Maintain a min-heap of size k and pop the smallest when the size exceeds k.",
            },
        ],
    },
    {
        "title": "Transactions and isolation",
        "kind": "quiz",
        "difficulty": "intermediate",
        "concept_names": ["ACID properties", "Isolation levels", "Locking and deadlocks"],
        "questions": [
            {
                "prompt": "A transfer fails after the debit but before the credit. Which ACID property must prevent the debit from staying?",
                "kind": "mcq",
                "options": ["Atomicity", "Consistency", "Isolation", "Durability"],
                "answer_key": "Atomicity",
                "skill_slugs": ["database-design", "sql"],
                "explanation": "Atomicity means the transaction is all or nothing.",
            },
            {
                "prompt": "Two transactions each lock one row and then wait for the other row. Name the problem and one way to prevent it.",
                "kind": "short",
                "options": [],
                "answer_key": "deadlock, lock ordering, timeout, consistent order",
                "skill_slugs": ["operating-systems", "database-design"],
                "explanation": "This is a deadlock. Acquire locks in a consistent global order or use timeouts.",
            },
        ],
    },
    {
        "title": "Metrics for an imbalanced classifier",
        "kind": "scenario",
        "difficulty": "intermediate",
        "concept_names": ["Evaluation metrics", "Overfitting and regularisation"],
        "questions": [
            {
                "prompt": "A fraud model flags 0.1% of transactions. Accuracy is 99.9% but the model misses most fraud. Explain why accuracy is misleading and choose a better metric.",
                "kind": "short",
                "options": [],
                "answer_key": "class imbalance, precision, recall, f1, false negative",
                "skill_slugs": ["statistics", "machine-learning"],
                "explanation": "With heavy imbalance, accuracy hides false negatives. Use recall, precision or F1.",
            },
            {
                "prompt": "Training accuracy is 99% and validation accuracy is 71%. Name the problem and two remedies.",
                "kind": "short",
                "options": [],
                "answer_key": "overfitting, regularisation, more data, simpler model, cross validation",
                "skill_slugs": ["machine-learning"],
                "explanation": "Overfitting. Add regularisation, gather more data, simplify the model or use cross validation.",
            },
        ],
    },
]


def seed_assessments(db: Session) -> None:
    for payload in CURATED_ASSESSMENTS:
        existing = db.query(Assessment).filter(Assessment.title == payload["title"]).first()
        if existing:
            continue
        concept = None
        for name in payload["concept_names"]:
            concept = db.query(Concept).filter(Concept.name == name).first()
            if concept:
                break
        assessment = Assessment(
            title=payload["title"],
            kind=payload["kind"],
            difficulty=payload["difficulty"],
            generated_by="curated",
            status="published",
            concept_id=concept.id if concept else None,
            time_limit_minutes=15,
        )
        db.add(assessment)
        db.flush()
        for position, question in enumerate(payload["questions"], start=1):
            db.add(
                AssessmentQuestion(
                    assessment_id=assessment.id,
                    position=position,
                    prompt=question["prompt"],
                    kind=question["kind"],
                    options=question.get("options"),
                    answer_key=question.get("answer_key"),
                    test_cases=question.get("test_cases"),
                    skill_slugs=question.get("skill_slugs", []),
                    explanation=question.get("explanation"),
                    points=1.0,
                )
            )
    db.commit()


DEMO_STUDENTS = [
    {"name": "Arjun Mehta", "email": "student@compass.demo", "semester": 5, "role": "data-analyst", "cgpa": 8.4, "level": 2},
    {"name": "Priya Raman", "email": "priya@compass.demo", "semester": 6, "role": "data-scientist", "cgpa": 9.1, "level": 3},
    {"name": "Karthik Iyer", "email": "karthik@compass.demo", "semester": 4, "role": "backend-developer", "cgpa": 7.6, "level": 1},
    {"name": "Divya Suresh", "email": "divya@compass.demo", "semester": 7, "role": "frontend-developer", "cgpa": 8.9, "level": 3},
    {"name": "Rahul Nair", "email": "rahul@compass.demo", "semester": 3, "role": "ai-engineer", "cgpa": 8.1, "level": 1},
    {"name": "Sneha Kulkarni", "email": "sneha@compass.demo", "semester": 8, "role": "cybersecurity-analyst", "cgpa": 8.7, "level": 3},
]


def seed_users(db: Session, institution: Institution, cse: Department, aids: Department) -> None:
    demo_users = [
        {"name": "Dr. Lakshmi Narayanan", "email": "faculty@compass.demo", "account_role": "faculty"},
        {"name": "Ravi Shankar", "email": "placement@compass.demo", "account_role": "placement"},
    ]
    for item in DEMO_STUDENTS:
        # `role` stays the career slug; account_role decides the profile type.
        demo_users.append({**item, "account_role": "student"})

    for item in demo_users:
        user = db.query(User).filter(User.email == item["email"]).first()
        if user is None:
            user = User(
                email=item["email"],
                full_name=item["name"],
                password_hash=hash_password(DEMO_PASSWORD),
                role=item["account_role"],
                is_demo=True,
            )
            db.add(user)
            db.flush()
        if item["account_role"] == "faculty":
            if db.query(FacultyProfile).filter(FacultyProfile.user_id == user.id).first() is None:
                db.add(FacultyProfile(user_id=user.id, department_id=cse.id, designation="Associate Professor"))
        elif item["account_role"] == "placement":
            if db.query(PlacementProfile).filter(PlacementProfile.user_id == user.id).first() is None:
                db.add(PlacementProfile(user_id=user.id, institution_id=institution.id, office="Training and Placement"))
        else:
            profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
            if profile is None:
                role = db.query(CareerRole).filter(CareerRole.slug == item["role"]).first()
                profile = StudentProfile(
                    user_id=user.id,
                    institution_id=institution.id,
                    department_id=aids.id if item["role"] == "ai-engineer" else cse.id,
                    current_semester=item["semester"],
                    graduation_year=2027,
                    cgpa=item["cgpa"],
                    backlog_count=0,
                    target_role_id=role.id if role else None,
                    github_url="https://github.com/demo-student",
                    linkedin_url="https://www.linkedin.com/in/demo-student",
                    location_preference="Chennai",
                    interests=["data", "product"],
                    preferred_difficulty="intermediate" if item["semester"] >= 5 else "beginner",
                    is_demo=True,
                    onboarding_complete=True,
                )
                db.add(profile)
                db.flush()
            elif profile.target_role_id is None:
                role = db.query(CareerRole).filter(CareerRole.slug == item["role"]).first()
                if role:
                    profile.target_role_id = role.id
            if db.query(StudioState).filter(StudioState.student_id == profile.id).first() is None:
                db.add(StudioState(student_id=profile.id, quality="high", state={}))
    db.commit()


def seed_evidence(db: Session) -> None:
    """Give demo students varied, labeled evidence so the journey is visible."""
    for index, item in enumerate(DEMO_STUDENTS):
        user = db.query(User).filter(User.email == item["email"]).first()
        if user is None or user.student_profile is None:
            continue
        student = user.student_profile
        if db.query(StudentSkill).filter(StudentSkill.student_id == student.id, StudentSkill.level > 0).count() > 2:
            continue
        role = db.query(CareerRole).filter(CareerRole.slug == item["role"]).first()
        if role is None:
            continue
        skills = [link.skill for link in role.skills]
        # Higher semester demo students have more evidence.
        count = {1: 4, 2: 6, 3: 8}[item["level"]]
        for position, skill in enumerate(skills[:count]):
            level = 3 if item["level"] == 3 and position < 4 else 2
            source = ["assessment", "project", "faculty"][position % 3]
            record_evidence(
                db,
                student,
                skill_slug=skill.slug,
                source_type=source,
                source_ref=f"Demo evidence for {skill.name}",
                level=level,
                confidence=0.8 if source != "project" else 0.85,
                note="Labeled demonstration evidence.",
                verified=source == "faculty",
                propose_resume_update=False,
            )
        # A first learner: exposed but not assessed, to show the difference.
        if len(skills) > count:
            from backend.app.services.skills import ensure_student_skill

            row = ensure_student_skill(db, student.id, skills[count].id)
            row.status = "learning"
            row.level = 1
            row.confidence = 0.2
        db.commit()


def seed_campus_drive(db: Session, institution: Institution) -> None:
    officer_user = db.query(User).filter(User.email == "placement@compass.demo").first()
    officer = db.query(PlacementProfile).filter(PlacementProfile.user_id == officer_user.id).first() if officer_user else None
    if officer is None:
        return
    source = db.query(OpportunitySource).filter(OpportunitySource.name == "campus-placements").first()
    if source is None:
        source = OpportunitySource(name="campus-placements", kind="campus", config={}, health="healthy")
        db.add(source)
        db.flush()
    if db.query(Opportunity).filter(Opportunity.kind == "campus").count():
        return
    company = db.query(Company).filter(Company.name == "Northwind Technologies").first()
    if company is None:
        company = Company(
            name="Northwind Technologies",
            description="Demonstration company used for the campus placement workflow. Not a real employer.",
        )
        db.add(company)
        db.flush()
    drive = Opportunity(
        source_id=source.id,
        external_id="campus-demo-2027",
        kind="campus",
        company_id=company.id,
        company_name=company.name,
        title="Graduate Data Analyst",
        location="Chennai",
        description="Demonstration campus drive created by the placement officer workflow.",
        apply_url="https://example.com/campus-demo",
        registration_url="https://example.com/campus-demo",
        ctc="6.5 LPA",
        vacancies=12,
        eligible_departments=["CSE", "AI-DS"],
        min_cgpa=7.0,
        max_backlogs=0,
        graduation_year=2027,
        deadline=dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=21),
        drive_date=dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=35),
        rounds=[
            {"name": "Online assessment", "type": "test"},
            {"name": "Technical interview", "type": "interview"},
            {"name": "HR interview", "type": "interview"},
        ],
        required_skills=["sql", "pandas"],
        preferred_skills=["data-visualization"],
        institution_id=institution.id,
        created_by=officer.user_id,
        status="published",
        is_active=True,
        synced_at=dt.datetime.now(dt.timezone.utc),
        last_seen_at=dt.datetime.now(dt.timezone.utc),
        notes="Demonstration data. Salary and vacancy fields are illustrative, not a real offer.",
    )
    db.add(drive)
    db.commit()


async def seed_opportunities(db: Session) -> None:
    from backend.app.services.opportunities import sync as sync_service

    try:
        results = await sync_service.sync_all(db)
        logger.info("Greenhouse sync: %s", results)
    except Exception as exc:
        logger.warning("Greenhouse sync skipped: %s", exc)


def main() -> None:
    init_db()
    db = SessionLocal()
    try:
        institution, cse, aids = seed_institutions(db)
        logger.info("Embedding model available: %s", embeddings.available)
        skills = seed_skills(db)
        seed_roles(db, skills)
        seed_resources(db, skills)
        seed_curriculum(db)
        seed_knowledge(db)
        seed_assessments(db)
        seed_users(db, institution, cse, aids)
        seed_evidence(db)
        seed_campus_drive(db, institution)
        asyncio.run(seed_opportunities(db))
        logger.info("Seed complete. Demo password: %s", DEMO_PASSWORD)
    finally:
        db.close()


if __name__ == "__main__":
    main()
