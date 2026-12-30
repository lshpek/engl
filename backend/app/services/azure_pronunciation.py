import base64
import json
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings
from app.schemas.shadowing import PhonemeScore, WordErrorType, WordPronunciationDetail


class AzurePronunciationUnavailable(Exception):
    """Raised when Azure Speech F0 is unconfigured, throttled (429), or unavailable."""


@dataclass(slots=True)
class PronunciationEvalResult:
    provider: str
    pron_score: float
    accuracy_score: float
    fluency_score: float
    prosody_score: float | None
    completeness_score: float
    transcript: str
    words: list[WordPronunciationDetail]


def _build_pa_header(reference_text: str) -> str:
    payload = {
        "ReferenceText": reference_text,
        "GradingSystem": "HundredMark",
        "Granularity": "Phoneme",
        "Dimension": "Comprehensive",
        "EnableMiscue": True,
        "EnableProsodyAssessment": True,
        "PhonemeAlphabet": "IPA",
    }
    raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    return base64.b64encode(raw).decode("ascii")


def _normalize_error_type(raw_err: str | None) -> WordErrorType:
    allowed: set[str] = {"None", "Mispronunciation", "Omission", "Insertion", "Monotone"}
    if raw_err in allowed:
        return raw_err  # type: ignore[return-value]
    return "None"


def parse_azure_response(data: dict[str, Any], reference_text: str) -> PronunciationEvalResult:
    nbest_list = data.get("NBest") or []
    if not nbest_list:
        return PronunciationEvalResult(
            provider="azure_f0",
            pron_score=0.0,
            accuracy_score=0.0,
            fluency_score=0.0,
            prosody_score=None,
            completeness_score=0.0,
            transcript="",
            words=[
                WordPronunciationDetail(
                    word=w,
                    spoken_word=None,
                    accuracy_score=0.0,
                    error_type="Omission",
                )
                for w in reference_text.split()
            ],
        )

    best = nbest_list[0]
    pa = best.get("PronunciationAssessment") or best
    words_out: list[WordPronunciationDetail] = []

    for w_obj in best.get("Words") or []:
        w_pa = w_obj.get("PronunciationAssessment") or w_obj
        phonemes: list[PhonemeScore] = []
        for p_obj in w_obj.get("Phonemes") or []:
            p_pa = p_obj.get("PronunciationAssessment") or p_obj
            phonemes.append(
                PhonemeScore(
                    phoneme=str(p_obj.get("Phoneme", "")),
                    accuracy_score=float(p_pa.get("AccuracyScore", 0.0)),
                )
            )
        err_type = _normalize_error_type(w_pa.get("ErrorType"))
        word_text = str(w_obj.get("Word", ""))
        words_out.append(
            WordPronunciationDetail(
                word=word_text,
                spoken_word=None if err_type == "Omission" else word_text,
                accuracy_score=float(w_pa.get("AccuracyScore", 0.0)),
                error_type=err_type,
                phonemes=phonemes,
            )
        )

    prosody_raw = pa.get("ProsodyScore")
    return PronunciationEvalResult(
        provider="azure_f0",
        pron_score=round(float(pa.get("PronScore", 0.0)), 1),
        accuracy_score=round(float(pa.get("AccuracyScore", 0.0)), 1),
        fluency_score=round(float(pa.get("FluencyScore", 0.0)), 1),
        prosody_score=round(float(prosody_raw), 1) if prosody_raw is not None else None,
        completeness_score=round(float(pa.get("CompletenessScore", 0.0)), 1),
        transcript=str(best.get("Display") or data.get("DisplayText") or ""),
        words=words_out,
    )


async def evaluate_with_azure(
    wav_bytes: bytes,
    reference_text: str,
    client: httpx.AsyncClient | None = None,
) -> PronunciationEvalResult:
    if not settings.azure_speech_key.strip():
        raise AzurePronunciationUnavailable("AZURE_SPEECH_KEY is not configured")

    url = (
        f"https://{settings.azure_speech_region}.stt.speech.microsoft.com"
        "/speech/recognition/conversation/cognitiveservices/v1"
        "?language=en-US&format=detailed"
    )
    headers = {
        "Ocp-Apim-Subscription-Key": settings.azure_speech_key.strip(),
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        "Accept": "application/json",
        "Pronunciation-Assessment": _build_pa_header(reference_text),
    }

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=5.0))
    try:
        resp = await http.post(url, content=wav_bytes, headers=headers)
        if resp.status_code in {401, 403, 429} or resp.status_code >= 500:
            raise AzurePronunciationUnavailable(
                f"Azure Speech returned HTTP {resp.status_code}"
            )
        resp.raise_for_status()
        return parse_azure_response(resp.json(), reference_text)
    except httpx.HTTPError as exc:
        raise AzurePronunciationUnavailable(f"Azure network error: {exc}") from exc
    finally:
        if owns_client:
            await http.aclose()
