"""Legacy (shadowing endpoint) pronunciation contract on top of groq_pronunciation.

Keeps the WordPronunciationDetail / PronunciationEvalResult return types that
``shadowing_service`` and the persisted attempts expect, while reusing the newer
normalized alignment + WPM scoring in ``groq_pronunciation``.
"""

from __future__ import annotations

import jiwer
import httpx
from fastapi import HTTPException

from app.core.config import Settings, get_settings
from app.schemas.shadowing import WordPronunciationDetail
from app.services.audio_ffmpeg import validate_wav_before_stt
from app.services.azure_pronunciation import PronunciationEvalResult
from app.services.groq_pronunciation import ShadowingEvaluation, evaluate_pronunciation
from app.services.pronunciation_norm import normalize_text_for_eval
from app.services.sparring_llm import transcribe_user_audio

_STATUS_TO_ERROR_TYPE: dict[str, str] = {
    "ok": "None",
    "mispronounced": "Mispronunciation",
    "omitted": "Omission",
    "inserted": "Insertion",
}


def align_transcript_with_jiwer(
    reference_text: str,
    transcript: str,
) -> PronunciationEvalResult:
    """Word-level jiwer alignment producing the legacy PronunciationEvalResult."""
    ref_norm = normalize_text_for_eval(reference_text)
    hyp_norm = normalize_text_for_eval(transcript)
    if not ref_norm:
        raise HTTPException(status_code=400, detail="Reference text is empty")

    ref_words = ref_norm.split()
    if not hyp_norm:
        omitted = [
            WordPronunciationDetail(
                word=w,
                spoken_word=None,
                accuracy_score=0.0,
                error_type="Omission",
            )
            for w in ref_words
        ]
        return PronunciationEvalResult(
            provider="groq_jiwer",
            pron_score=0.0,
            accuracy_score=0.0,
            fluency_score=0.0,
            prosody_score=None,
            completeness_score=0.0,
            transcript=transcript,
            words=omitted,
        )

    out = jiwer.process_words(ref_norm, hyp_norm)
    hyp_words = out.hypotheses[0]
    details: list[WordPronunciationDetail] = []
    matched_count = 0

    for chunk in out.alignments[0]:
        if chunk.type == "equal":
            for offset, ref_i in enumerate(range(chunk.ref_start_idx, chunk.ref_end_idx)):
                matched_count += 1
                details.append(
                    WordPronunciationDetail(
                        word=ref_words[ref_i],
                        spoken_word=hyp_words[chunk.hyp_start_idx + offset],
                        accuracy_score=95.0,
                        error_type="None",
                    )
                )
        elif chunk.type == "substitute":
            for offset, ref_i in enumerate(range(chunk.ref_start_idx, chunk.ref_end_idx)):
                hyp_idx = chunk.hyp_start_idx + offset
                spoken = hyp_words[hyp_idx] if hyp_idx < chunk.hyp_end_idx else None
                details.append(
                    WordPronunciationDetail(
                        word=ref_words[ref_i],
                        spoken_word=spoken,
                        accuracy_score=40.0,
                        error_type="Mispronunciation",
                    )
                )
        elif chunk.type == "delete":
            for ref_i in range(chunk.ref_start_idx, chunk.ref_end_idx):
                details.append(
                    WordPronunciationDetail(
                        word=ref_words[ref_i],
                        spoken_word=None,
                        accuracy_score=0.0,
                        error_type="Omission",
                    )
                )
        elif chunk.type == "insert":
            for hyp_i in range(chunk.hyp_start_idx, chunk.hyp_end_idx):
                details.append(
                    WordPronunciationDetail(
                        word=hyp_words[hyp_i],
                        spoken_word=hyp_words[hyp_i],
                        accuracy_score=50.0,
                        error_type="Insertion",
                    )
                )

    total_ref = max(1, len(ref_words))
    accuracy = round(max(0.0, min(100.0, (1.0 - float(out.wer)) * 100.0)), 1)
    completeness = round((matched_count / total_ref) * 100.0, 1)
    fluency = round(min(100.0, accuracy * 0.6 + completeness * 0.4), 1)
    pron_score = round(accuracy * 0.5 + completeness * 0.3 + fluency * 0.2, 1)

    return PronunciationEvalResult(
        provider="groq_jiwer",
        pron_score=pron_score,
        accuracy_score=accuracy,
        fluency_score=fluency,
        prosody_score=None,
        completeness_score=completeness,
        transcript=transcript,
        words=details,
    )


def shadowing_evaluation_to_legacy(scored: ShadowingEvaluation) -> PronunciationEvalResult:
    return PronunciationEvalResult(
        provider="groq_jiwer",
        pron_score=scored.pron_score,
        accuracy_score=scored.accuracy_score,
        fluency_score=scored.fluency_score,
        prosody_score=None,
        completeness_score=scored.completeness_score,
        transcript=scored.transcript,
        words=[
            WordPronunciationDetail(
                word=w.word,
                spoken_word=None if w.status == "omitted" else w.word,
                accuracy_score=w.accuracy_score,
                error_type=_STATUS_TO_ERROR_TYPE.get(w.status, "None"),  # type: ignore[arg-type]
            )
            for w in scored.words
        ],
    )


async def evaluate_with_groq_whisper(
    wav_bytes: bytes,
    reference_text: str,
    *,
    filename: str = "speech.wav",
    language: str = "en",
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> PronunciationEvalResult:
    """Validate WAV, transcribe via STT (PlusVibeAPI/Groq fallback), and score pronunciation."""
    duration_sec, rms = validate_wav_before_stt(wav_bytes)
    transcript = await transcribe_user_audio(
        wav_bytes,
        filename=filename,
        language=language,
        cfg=cfg or get_settings(),
        client=client,
    )
    scored = evaluate_pronunciation(
        reference_text=reference_text,
        transcript_text=transcript,
        wav_bytes=wav_bytes,
        duration_sec=duration_sec,
        rms=rms,
        provider="groq_jiwer",
    )
    return shadowing_evaluation_to_legacy(scored)
