"""Authentication routes."""

from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ...core.deps import get_current_user
from ...core.security import create_access_token, hash_password, verify_password
from ...db.base import get_db
from ...db.models import AuditLog, Department, Institution, StudentProfile, User
from ...schemas import LoginRequest, RegisterRequest
from ...services.notifications import notify

router = APIRouter(prefix="/auth", tags=["auth"])


def serialize_user(user: User) -> dict:
    profile = user.student_profile
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_demo": user.is_demo,
        "student_profile_id": profile.id if profile else None,
        "department_id": profile.department_id if profile else (user.faculty_profile.department_id if user.faculty_profile else None),
        "institution_id": profile.institution_id if profile else (user.placement_profile.institution_id if user.placement_profile else None),
        "onboarding_complete": profile.onboarding_complete if profile else True,
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is disabled")
    user.last_login_at = dt.datetime.now(dt.timezone.utc)
    db.add(AuditLog(user_id=user.id, action="login", resource="auth"))
    db.commit()
    token = create_access_token(str(user.id), user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    institution = db.get(Institution, payload.institution_id) if payload.institution_id else db.query(Institution).first()
    department = db.get(Department, payload.department_id) if payload.department_id else db.query(Department).first()
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="student",
    )
    db.add(user)
    db.flush()
    profile = StudentProfile(
        user_id=user.id,
        institution_id=institution.id if institution else None,
        department_id=department.id if department else None,
        current_semester=payload.current_semester,
        onboarding_complete=False,
    )
    db.add(profile)
    db.add(AuditLog(user_id=user.id, action="register", resource="auth"))
    notify(db, user.id, "Welcome to COMPASS", "Complete your profile to see your roadmap.", kind="welcome", link="/profile")
    db.commit()
    token = create_access_token(str(user.id), user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return serialize_user(user)
