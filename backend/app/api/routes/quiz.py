"""
YHQ viktorinasi: YPX posti to'xtatganda yoki mashq rejimida savol-javob.
"""
import random

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.core.deps import DB, CurrentUser
from app.models import Question, TripLog, TripStatus
from app.schemas.requests import QuizAnswerIn

router = APIRouter(prefix="/quiz", tags=["quiz"])


@router.get("/random")
async def random_question(user: CurrentUser, db: DB, category: str | None = None):
    query = select(Question.id).where(Question.is_active)
    if category:
        query = query.where(Question.category == category)
    ids = (await db.scalars(query)).all()
    if not ids:
        raise HTTPException(404, "Savollar topilmadi")
    question = await db.get(Question, random.choice(ids))
    question.times_shown += 1
    await db.commit()
    return question.public_dict()


@router.post("/{question_id}/answer")
async def answer(question_id: int, data: QuizAnswerIn, user: CurrentUser, db: DB):
    question = await db.get(Question, question_id)
    if question is None:
        raise HTTPException(404, "Savol topilmadi")
    correct = question.check(data.answer_index)

    trip = None
    if data.trip_id is not None:
        trip = await db.get(TripLog, data.trip_id)
        if trip is None or trip.user_id != user.id or trip.status != TripStatus.IN_PROGRESS:
            trip = None
    # Reys davomida savollar soni postlar sonidan oshmasin (cheksiz ball yig'ishga qarshi)
    if trip is not None and trip.route and trip.quiz_total >= trip.route.ypx_posts + trip.route.radar_count:
        trip = None

    points = 0
    if correct:
        question.times_correct += 1
        points = question.knowledge_points if trip is not None else max(1, question.knowledge_points // 5)
        user.knowledge_points += points
        user.quiz_correct += 1
    user.quiz_total += 1
    if trip is not None:
        trip.quiz_total += 1
        trip.quiz_correct += 1 if correct else 0
    await db.commit()
    return {
        "correct": correct,
        "correct_index": question.correct_index,
        "explanation": question.explanation,
        "rule_reference": question.rule_reference,
        "knowledge_points": points,
        "fine_discount_pct": question.fine_discount_pct if correct else 0,
    }
