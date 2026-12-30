from __future__ import annotations

import math
import struct
import pytest
from fastapi import HTTPException

from app.services.audio_ffmpeg import compute_wav_rms, get_wav_duration_sec, validate_wav_before_stt
from app.services.groq_pronunciation import compute_wpm, evaluate_pronunciation
from app.services.pronunciation_norm import is_whisper_hallucination, normalize_text_for_eval


def _make_wav(
    duration_sec: float,
    amplitude: float = 0.25,
    sample_rate: int = 16000,
    extra_chunks: list[tuple[bytes, bytes]] | None = None,
) -> bytes:
    n_samples = int(duration_sec * sample_rate)
    pcm = bytearray()
    for i in range(n_samples):
        val = int(amplitude * 32767 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
        pcm.extend(struct.pack("<h", val))

    body = bytearray(b"WAVE")
    body.extend(
        struct.pack("<4sIHHIIHH", b"fmt ", 16, 1, 1, sample_rate, sample_rate * 2, 2, 16)
    )
    for chunk_id, chunk_data in extra_chunks or []:
        body.extend(struct.pack("<4sI", chunk_id, len(chunk_data)))
        body.extend(chunk_data)
        if len(chunk_data) % 2 == 1:
            body.append(0)
    body.extend(struct.pack("<4sI", b"data", len(pcm)))
    body.extend(pcm)
    return struct.pack("<4sI", b"RIFF", len(body)) + bytes(body)


def test_contractions_and_numbers_normalization() -> None:
    assert normalize_text_for_eval("I'd don't gonna wanna kinda can't!") == (
        "i would do not going to want to kind of cannot"
    )
    assert normalize_text_for_eval("I'm sure it's 5 minutes, didn't wait") == (
        "i am sure it is five minutes did not wait"
    )
    assert normalize_text_for_eval("gotta dunno won't they're") == (
        "got to do not know will not they are"
    )


def test_article_substitution_softer_than_content_word() -> None:
    wav = _make_wav(2.5, amplitude=0.3)
    res_article = evaluate_pronunciation("I saw a cat today", "I saw the cat today", wav)
    res_verb = evaluate_pronunciation("I saw a cat today", "I eat a cat today", wav)
    assert res_article.accuracy_score > res_verb.accuracy_score
    assert res_article.accuracy_score >= 90.0


def test_wpm_and_list_junk_chunks_ignored() -> None:
    assert compute_wpm(5, 0.0) == 0.0
    assert get_wav_duration_sec(b"") == 0.0
    plain_2s = _make_wav(2.0, amplitude=0.25)
    meta_2s = _make_wav(
        2.0,
        amplitude=0.25,
        extra_chunks=[(b"JUNK", b"x" * 16001), (b"LIST", b"INFONAME" + b"a" * 3200)],
    )
    assert abs(get_wav_duration_sec(plain_2s) - 2.0) < 0.01
    assert abs(get_wav_duration_sec(meta_2s) - 2.0) < 0.01
    assert abs(compute_wav_rms(meta_2s) - compute_wav_rms(plain_2s)) < 0.005


def test_silence_rejected_before_stt() -> None:
    with pytest.raises(HTTPException) as exc_empty:
        validate_wav_before_stt(b"")
    assert exc_empty.value.status_code == 422

    short_wav = _make_wav(0.2, amplitude=0.3)
    with pytest.raises(HTTPException) as exc_short:
        validate_wav_before_stt(short_wav)
    assert exc_short.value.status_code == 422

    silent_wav = _make_wav(1.5, amplitude=0.001)
    assert compute_wav_rms(silent_wav) < 0.008
    with pytest.raises(HTTPException) as exc_silent:
        validate_wav_before_stt(silent_wav)
    assert exc_silent.value.status_code == 422


def test_whisper_hallucination_filtered() -> None:
    assert is_whisper_hallucination("Thank you for watching.", duration_sec=3.0, rms=0.2)
    assert is_whisper_hallucination("thanks for watching", duration_sec=2.0, rms=0.2)
    assert is_whisper_hallucination("Subtitles by someone", duration_sec=2.0, rms=0.2)
    assert is_whisper_hallucination("you", duration_sec=0.8, rms=0.01)
    with pytest.raises(HTTPException) as exc:
        evaluate_pronunciation("Hello world", "Thank you for watching.", _make_wav(2.0))
    assert exc.value.status_code == 422
