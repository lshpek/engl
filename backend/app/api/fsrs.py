from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.fsrs import (
    FSRSEnrollResponse,
    FSRSQueueResponse,
    FSRSReviewRequest,
    FSRSReviewResponse,
    FSRSSuspendResponse,
)
from app.schemas.quiz import QuizAnswerRequest, QuizAnswerResponse, QuizSessionResponse
from app.services import fsrs_service, quiz_service

router = APIRouter(prefix="/api/v1/fsrs", tags=["fsrs"], dependencies=[Depends(require_tma_auth)])


@router.get("/queue", response_model=FSRSQueueResponse)
async def read_fsrs_queue(
    limit: int = Query(default=20, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> FSRSQueueResponse:
    return await fsrs_service.get_review_queue(db, limit=limit)


@router.post("/review", response_model=FSRSReviewResponse)
async def post_fsrs_review(
    payload: FSRSReviewRequest,
    db: AsyncSession = Depends(get_db),
) -> FSRSReviewResponse:
    return await fsrs_service.submit_review(db, payload)


@router.post("/enroll/{lexicon_item_id}", response_model=FSRSEnrollResponse)
async def post_fsrs_enroll(
    lexicon_item_id: int,
    db: AsyncSession = Depends(get_db),
) -> FSRSEnrollResponse:
    return await fsrs_service.enroll_lexicon_item(db, lexicon_item_id)


@router.post("/cards/{card_id}/suspend", response_model=FSRSSuspendResponse)
async def post_fsrs_suspend(
    card_id: int,
    suspended: bool = Query(default=True),
    db: AsyncSession = Depends(get_db),
) -> FSRSSuspendResponse:
    return await fsrs_service.set_card_suspended(db, card_id, suspended=suspended)


@router.get("/quiz", response_model=QuizSessionResponse)
async def read_fsrs_quiz(
    limit: int = Query(default=20, ge=1, le=30),
    db: AsyncSession = Depends(get_db),
) -> QuizSessionResponse:
    return await quiz_service.build_quiz(db, limit=limit)


@router.post("/quiz/answer", response_model=QuizAnswerResponse)
async def post_fsrs_quiz_answer(
    payload: QuizAnswerRequest,
    db: AsyncSession = Depends(get_db),
) -> QuizAnswerResponse:
    return await quiz_service.submit_quiz_answer(db, payload)
