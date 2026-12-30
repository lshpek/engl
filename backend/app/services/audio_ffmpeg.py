from __future__ import annotations

import array
import math
import shutil
import struct
import subprocess
import sys

from fastapi import HTTPException, status

WAV_HEADER_BYTES = 44
PCM_16K_MONO_S16_BYTES_PER_SEC = 32_000
MIN_DURATION_SEC = 0.4
MIN_RMS = 0.008


def convert_to_wav_16k_mono(audio_bytes: bytes, input_ext: str = "webm") -> bytes:
    """Convert input audio bytes to 16kHz mono s16le WAV via ffmpeg if available."""
    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Пустой аудиофайл",
        )
    is_wav = len(audio_bytes) >= 12 and audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE"
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        if is_wav:
            return audio_bytes
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ffmpeg не найден в системе для конвертации аудио",
        )
    ext = input_ext.lstrip(".").lower() or "webm"
    cmd = [
        ffmpeg_bin, "-hide_banner", "-loglevel", "error",
        "-i", "pipe:0",
        "-ac", "1", "-ar", "16000", "-sample_fmt", "s16",
        "-f", "wav", "pipe:1",
    ]
    if ext not in ("wav", "mp3", "m4a", "ogg", "webm", "flac"):
        ext = "webm"
    proc = subprocess.run(cmd, input=audio_bytes, capture_output=True, check=False)
    if proc.returncode != 0 or not proc.stdout:
        if is_wav:
            return audio_bytes
        err = proc.stderr.decode("utf-8", errors="ignore").strip()[:200]
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Не удалось конвертировать аудио ({ext}): {err or 'ffmpeg error'}",
        )
    return proc.stdout


def _parse_wav_chunks(wav_bytes: bytes) -> tuple[int, int, int, int]:
    """Walk RIFF/WAVE subchunks (skipping LIST/JUNK/etc.).

    Returns (byte_rate, bits_per_sample, data_offset, data_size).
    """
    total = len(wav_bytes)
    if total < 12 or wav_bytes[:4] != b"RIFF" or wav_bytes[8:12] != b"WAVE":
        if total <= WAV_HEADER_BYTES:
            return PCM_16K_MONO_S16_BYTES_PER_SEC, 16, total, 0
        return PCM_16K_MONO_S16_BYTES_PER_SEC, 16, WAV_HEADER_BYTES, total - WAV_HEADER_BYTES

    byte_rate = 0
    bits_per_sample = 16
    data_offset = -1
    data_size = 0
    pos = 12

    while pos + 8 <= total:
        chunk_id = wav_bytes[pos : pos + 4]
        try:
            chunk_size = struct.unpack_from("<I", wav_bytes, pos + 4)[0]
        except struct.error:
            break
        payload_start = pos + 8
        payload_end = min(total, payload_start + chunk_size)

        if chunk_id == b"fmt " and payload_end - payload_start >= 16:
            byte_rate = struct.unpack_from("<I", wav_bytes, payload_start + 8)[0]
            bits_per_sample = struct.unpack_from("<H", wav_bytes, payload_start + 14)[0] or 16
        elif chunk_id == b"data":
            data_offset = payload_start
            data_size = max(0, payload_end - payload_start)
            break

        step = chunk_size + (chunk_size & 1)
        next_pos = payload_start + step
        if next_pos <= pos:
            break
        pos = next_pos

    if byte_rate <= 0:
        byte_rate = PCM_16K_MONO_S16_BYTES_PER_SEC
    if data_offset < 0:
        if total <= WAV_HEADER_BYTES:
            return byte_rate, bits_per_sample, total, 0
        return byte_rate, bits_per_sample, WAV_HEADER_BYTES, total - WAV_HEADER_BYTES
    return byte_rate, bits_per_sample, data_offset, data_size


def get_wav_duration_sec(wav_bytes: bytes) -> float:
    """Return exact duration in seconds by reading the WAV fmt byte_rate and data chunk."""
    if not wav_bytes or len(wav_bytes) <= 12:
        return 0.0
    byte_rate, _bits, _offset, data_size = _parse_wav_chunks(wav_bytes)
    if byte_rate <= 0 or data_size <= 0:
        return 0.0
    return max(0.0, data_size / float(byte_rate))


def compute_wav_rms(wav_bytes: bytes) -> float:
    """Compute normalized RMS amplitude (0.0..1.0) strictly over the PCM data chunk."""
    if not wav_bytes or len(wav_bytes) <= 12:
        return 0.0
    _byte_rate, bits_per_sample, offset, data_size = _parse_wav_chunks(wav_bytes)
    if data_size <= 0 or bits_per_sample != 16:
        return 0.0
    pcm = wav_bytes[offset : offset + data_size]
    usable = len(pcm) - (len(pcm) % 2)
    if usable <= 0:
        return 0.0
    samples = array.array("h")
    samples.frombytes(pcm[:usable])
    if sys.byteorder != "little":
        samples.byteswap()
    if not samples:
        return 0.0
    mean_sq = sum(s * s for s in samples) / len(samples)
    return math.sqrt(mean_sq) / 32768.0


def validate_wav_before_stt(
    wav_bytes: bytes,
    *,
    min_duration_sec: float = MIN_DURATION_SEC,
    min_rms: float = MIN_RMS,
) -> tuple[float, float]:
    """Validate WAV bytes before calling STT. Returns (duration_sec, rms)."""
    if not wav_bytes or len(wav_bytes) <= WAV_HEADER_BYTES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Слишком тихо или пустая запись",
        )
    duration_sec = get_wav_duration_sec(wav_bytes)
    rms = compute_wav_rms(wav_bytes)
    if duration_sec < min_duration_sec or rms < min_rms:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Слишком тихо или пустая запись",
        )
    return duration_sec, rms
