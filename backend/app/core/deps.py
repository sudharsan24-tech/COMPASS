"""FastAPI dependencies: database session, current user and role guards."""

from __future__ import annotations

from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from ..db.base import get_db
from ..db.models import PlacementProfile, FacultyProfile, StudentProfile, User
from .security import decode_access_token

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Authentication required")
    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account is not active")
    return user


def require_roles(*roles: str) -> Callable[[User], User]:
    def _guard(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have access to this resource")
        return user

    return _guard


def current_student(
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
) -> StudentProfile:
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    if profile is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Student profile is missing")
    return profile


def current_faculty(
    user: User = Depends(require_roles("faculty")),
    db: Session = Depends(get_db),
) -> FacultyProfile:
    profile = db.query(FacultyProfile).filter(FacultyProfile.user_id == user.id).first()
    if profile is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Faculty profile is missing")
    return profile


def current_placement(
    user: User = Depends(require_roles("placement")),
    db: Session = Depends(get_db),
) -> PlacementProfile:
    profile = db.query(PlacementProfile).filter(PlacementProfile.user_id == user.id).first()
    if profile is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Placement officer profile is missing")
    return profile
