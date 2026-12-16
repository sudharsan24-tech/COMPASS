"""Interview simulation with rubric-based scoring.

Questions come from the role's stored interview topics and skills. Qwen3 adds
wording and qualitative feedback; it does not produce the numeric score.
"""

from __future__ import annotations

import datetime as dt
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ..algorithms.rubric import score_short_answer
from ..ai.ollama import ChatMessage, client as llm
from ..db.models import CareerRole, InterviewSession, InterviewTurn, StudentProfile
from . import skills as skill_service

MODE_TOPICS = {
    "technical": "technical depth, design trade-offs and debugging",
    "hr": "motivation, teamwork, learning from failure",
    "behavioral": "a concrete situation, the action taken and the result",
    "mixed": "one technical question, one behavioural question",
}


def _fallback_questions(role: Optional[CareerRole], mode: str, count: int) -> List[str]:
    topics = list(role.interview_topics or []) if role else []
    skill_names = []
    if role:
        skill_names = [link.skill.name for link in role.skills][:8]
    pool = topics + [
        f"Explain how you would use {name} in a real project." for name in skill_names
    ]
    if not pool:
        pool = [
            "Describe a project you built and the hardest technical problem in it.",
            "How do you test your work before you say it is finished?",
            "Tell me about a time you had to learn something quickly.",
            "How would you explain your strongest skill to a non-technical teammate?",
        ]
    while len(pool) < count:
        pool.extend(pool)
    return pool[:count]


async def start_session(
    db: Session,
    student: StudentProfile,
    role: Optional[CareerRole],
    mode: str = "technical",
    count: int = 4,
) -> InterviewSession:
    session = InterviewSession(student_id=student.id, role_id=role.id if role else None, mode=mode, status="active")
    db.add(session)
    db.flush()

    questions: List[str] = []
    if role:
        skill_names = [link.skill.name for link in role.skills][:10]
        prompt = (
            f"Write {count} interview questions for a {role.title} role, mode: {mode} ({MODE_TOPICS.get(mode, '')}). "
            f"Focus on these skills: {', '.join(skill_names)}. Do not claim to know any company's real questions. "
            "Return JSON: {\"questions\": [{\"question\": str}]}."
        )
        payload = await llm.generate_json("You write fair, role-based interview practice questions.", prompt)
        if payload and isinstance(payload.get("questions"), list):
            questions = [str(item.get("question"))[:800] for item in payload["questions"] if isinstance(item, dict) and item.get("question")]
    if len(questions) < count:
        questions = _fallback_questions(role, mode, count)

    for index, question in enumerate(questions[:count]):
        db.add(InterviewTurn(session_id=session.id, index=index, question=question, question_kind=mode))
    db.commit()
    db.refresh(session)
    return session


def _key_terms(role: Optional[CareerRole]) -> List[str]:
    if not role:
        return []
    return [link.skill.name for link in role.skills][:10]


async def submit_answer(db: Session, session: InterviewSession, answer: str) -> dict:
    turns = sorted(session.turns, key=lambda turn: turn.index)
    if session.current_index >= len(turns):
        session.status = "completed"
        session.completed_at = dt.datetime.now(dt.timezone.utc)
        db.commit()
        return {"status": "completed", "score": session.score, "feedback": session.feedback}
    turn = turns[session.current_index]
    role = db.get(CareerRole, session.role_id) if session.role_id else None
    scored = score_short_answer(answer, _key_terms(role))
    turn.answer = answer[:6000]
    turn.score = round(scored.score * 100, 1)
    turn.rubric = {
        "components": scored.components,
        "matched_terms": scored.matched_terms,
        "missing_terms": scored.missing_terms,
    }
    turn.feedback = "; ".join(scored.notes)

    qualitative = None
    if answer.strip():
        result = await llm.chat(
            [
                ChatMessage("system", "You give concise interview feedback. Two sentences. No scores."),
                ChatMessage(
                    "user",
                    f"Question: {turn.question}\nAnswer: {answer[:2500]}\nGive specific, kind feedback and one improvement.",
                ),
            ],
            temperature=0.3,
        )
        if result.content:
            qualitative = result.content.strip()
    if qualitative:
        turn.feedback = f"{turn.feedback} {qualitative}"

    session.current_index += 1
    if session.current_index >= len(turns):
        session.status = "completed"
        session.completed_at = dt.datetime.now(dt.timezone.utc)
        scores = [item.score for item in turns if item.score is not None]
        session.score = round(sum(scores) / len(scores), 1) if scores else None
        session.feedback = _summary(session.score)
    db.commit()
    return {
        "turn_index": turn.index,
        "score": turn.score,
        "feedback": turn.feedback,
        "rubric": turn.rubric,
        "session_status": session.status,
        "session_score": session.score,
    }


def _summary(score: Optional[float]) -> str:
    if score is None:
        return "No answers were recorded."
    if score >= 80:
        return "Interview ready for this role. Keep answers concrete and quantified."
    if score >= 60:
        return "Solid base. Add measurable results to each story and practise the weak skills."
    return "Practise with shorter, structured answers using situation, action and result."
