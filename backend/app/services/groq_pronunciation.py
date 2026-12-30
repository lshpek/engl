from __future__ import annotations

from difflib import SequenceMatcher
from typing import Literal

import httpx
from fastapi import HTTPException, status
from pydantic import BaseModel, Field

from app.services.audio_ffmpeg import (
    compute_wav_rms,
    get_wav_duration_sec,
)
from app.services.pronunciation_norm import (
    ARTICLES,
    is_whisper_hallucination,
    normalize_text_for_eval,
)

WordStatus = Literal["ok", "mispronounced", "omitted", "inserted"]

# Penalty weights (content words weigh more than articles)
_ARTICLE_SUBSTITUTION_PENALTY = 0.25
_CONTENT_SUBSTITUTION_PENALTY = 1.0
_OMISSION_PENALTY = 1.0
_INSERTION_PENALTY = 0.35


class WordEvaluation(BaseModel):
    word: str
    status: WordStatus
    accuracy_score: float = Field(ge=0.0, le=100.0)


class ShadowingEvaluation(BaseModel):
    transcript: str
    reference: str
    accuracy_score: float = Field(ge=0.0, le=100.0)
    completeness_score: float = Field(ge=0.0, le=100.0)
    fluency_score: float = Field(ge=0.0, le=100.0)
    pron_score: float = Field(ge=0.0, le=100.0)
    wpm: float = Field(ge=0.0)
    duration_sec: float = Field(ge=0.0)
    words: list[WordEvaluation] = Field(default_factory=list)
    provider: str = "groq_jiwer"


def compute_wpm(word_count: int, duration_sec: float) -> float:
    """Compute words per minute safely from duration in seconds."""
    if word_count <= 0 or duration_sec <= 0.0:
        return 0.0
    return round(word_count / (duration_sec / 60.0), 1)


def _score_fluency(accuracy: float, completeness: float, wpm: float) -> float:
    """Blend accuracy/completeness with speaking pace (optimal range ~90..170 WPM)."""
    base = 0.6 * accuracy + 0.4 * completeness
    if wpm <= 0.0:
        return round(max(0.0, min(100.0, base)), 1)
    if 90.0 <= wpm <= 170.0:
        pace_score = 100.0
    elif wpm < 90.0:
        pace_score = max(35.0, (wpm / 90.0) * 100.0)
    else:
        pace_score = max(45.0, 100.0 - (wpm - 170.0) * 0.5)
    return round(max(0.0, min(100.0, 0.7 * base + 0.3 * pace_score)), 1)


def _align_words(ref_words: list[str], hyp_words: list[str]) -> tuple[list[WordEvaluation], float, float]:
    matcher = SequenceMatcher(a=ref_words, b=hyp_words, autojunk=False)
    evaluations: list[WordEvaluation] = []
    penalty = 0.0
    matched_ref = 0

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for w in ref_words[i1:i2]:
                evaluations.append(WordEvaluation(word=w, status="ok", accuracy_score=100.0))
                matched_ref += 1
        elif tag == "replace":
            ref_slice = ref_words[i1:i2]
            hyp_slice = hyp_words[j1:j2]
            shared = min(len(ref_slice), len(hyp_slice))
            for k in range(shared):
                rw, hw = ref_slice[k], hyp_slice[k]
                if rw in ARTICLES and hw in ARTICLES:
                    penalty += _ARTICLE_SUBSTITUTION_PENALTY
                    evaluations.append(WordEvaluation(word=rw, status="mispronounced", accuracy_score=75.0))
                    matched_ref += 1
                else:
                    penalty += _CONTENT_SUBSTITUTION_PENALTY
                    evaluations.append(WordEvaluation(word=rw, status="mispronounced", accuracy_score=20.0))
            for rw in ref_slice[shared:]:
                penalty += _OMISSION_PENALTY
                evaluations.append(WordEvaluation(word=rw, status="omitted", accuracy_score=0.0))
            for hw in hyp_slice[shared:]:
                penalty += _INSERTION_PENALTY
                evaluations.append(WordEvaluation(word=hw, status="inserted", accuracy_score=0.0))
        elif tag == "delete":
            for rw in ref_words[i1:i2]:
                penalty += _OMISSION_PENALTY
                evaluations.append(WordEvaluation(word=rw, status="omitted", accuracy_score=0.0))
        elif tag == "insert":
            for hw in hyp_words[j1:j2]:
                penalty += _INSERTION_PENALTY
                evaluations.append(WordEvaluation(word=hw, status="inserted", accuracy_score=0.0))

    total_ref = max(1, len(ref_words))
    accuracy = max(0.0, min(100.0, (1.0 - penalty / total_ref) * 100.0))
    completeness = max(0.0, min(100.0, (matched_ref / total_ref) * 100.0))
    return evaluations, round(accuracy, 1), round(completeness, 1)


def evaluate_pronunciation(
    reference_text: str,
    transcript_text: str,
    wav_bytes: bytes = b"",
    *,
    duration_sec: float | None = None,
    rms: float | None = None,
    provider: str = "groq_jiwer",
) -> ShadowingEvaluation:
    """Evaluate shadowing transcript against reference with contraction normalization and WPM."""
    dur = duration_sec if duration_sec is not None else get_wav_duration_sec(wav_bytes)
    sig_rms = rms if rms is not None else compute_wav_rms(wav_bytes)

    if is_whisper_hallucination(transcript_text, duration_sec=dur, rms=sig_rms):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Не удалось распознать речь (обнаружена тишина или шум)",
        )

    ref_norm = normalize_text_for_eval(reference_text)
    hyp_norm = normalize_text_for_eval(transcript_text)
    ref_words = ref_norm.split()
    hyp_words = hyp_norm.split()

    if not ref_words:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Эталонная фраза пуста",
        )

    words, accuracy, completeness = _align_words(ref_words, hyp_words)
    wpm = compute_wpm(len(hyp_words), dur)
    fluency = _score_fluency(accuracy, completeness, wpm)
    pron_score = round(max(0.0, min(100.0, 0.5 * accuracy + 0.3 * completeness + 0.2 * fluency)), 1)

    return ShadowingEvaluation(
        transcript=transcript_text.strip(),
        reference=reference_text.strip(),
        accuracy_score=accuracy,
        completeness_score=completeness,
        fluency_score=fluency,
        pron_score=pron_score,
        wpm=wpm,
        duration_sec=round(dur, 2),
        words=words,
        provider=provider,
    )


# Legacy shadowing contract (kept importable from here for compatibility)
from app.services.groq_pronunciation_legacy import (  # noqa: E402,F401
    align_transcript_with_jiwer,
    evaluate_with_groq_whisper,
    shadowing_evaluation_to_legacy,
)
