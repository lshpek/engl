from __future__ import annotations

import re

CONTRACTIONS: dict[str, str] = {
    "i'd": "i would",
    "don't": "do not",
    "gonna": "going to",
    "wanna": "want to",
    "kinda": "kind of",
    "can't": "cannot",
    "it's": "it is",
    "that's": "that is",
    "i'm": "i am",
    "you're": "you are",
    "we're": "we are",
    "they're": "they are",
    "didn't": "did not",
    "won't": "will not",
    "gotta": "got to",
    "dunno": "do not know",
    "isn't": "is not",
    "aren't": "are not",
    "wasn't": "was not",
    "weren't": "were not",
    "haven't": "have not",
    "hasn't": "has not",
    "hadn't": "had not",
    "couldn't": "could not",
    "wouldn't": "would not",
    "shouldn't": "should not",
    "let's": "let us",
}

NUM_TO_WORD: dict[str, str] = {
    "0": "zero",
    "1": "one",
    "2": "two",
    "3": "three",
    "4": "four",
    "5": "five",
    "6": "six",
    "7": "seven",
    "8": "eight",
    "9": "nine",
    "10": "ten",
    "11": "eleven",
    "12": "twelve",
    "13": "thirteen",
    "14": "fourteen",
    "15": "fifteen",
    "16": "sixteen",
    "17": "seventeen",
    "18": "eighteen",
    "19": "nineteen",
    "20": "twenty",
}

ARTICLES: frozenset[str] = frozenset({"a", "an", "the"})

WHISPER_HALLUCINATION_PHRASES: frozenset[str] = frozenset(
    {
        "thank you for watching",
        "thanks for watching",
        "subtitles by",
        "subtitles by the amara org community",
        "thank you for listening",
        "please subscribe",
    }
)

_APOSTROPHE_RE = re.compile(r"[’‘`´]")
_PUNCT_RE = re.compile(r"[^a-z0-9'\s]")
_SPACE_RE = re.compile(r"\s+")


def normalize_text_for_eval(text: str) -> str:
    """Lowercase, strip punctuation, expand contractions, and map 0..20 digits to words."""
    if not text:
        return ""
    cleaned = _APOSTROPHE_RE.sub("'", text.lower())
    cleaned = _PUNCT_RE.sub(" ", cleaned)
    cleaned = _SPACE_RE.sub(" ", cleaned).strip()
    if not cleaned:
        return ""

    out_tokens: list[str] = []
    for tok in cleaned.split(" "):
        token = tok.strip("'")
        if not token:
            continue
        if token in CONTRACTIONS:
            out_tokens.extend(CONTRACTIONS[token].split(" "))
        elif token in NUM_TO_WORD:
            out_tokens.append(NUM_TO_WORD[token])
        else:
            out_tokens.append(token)
    return " ".join(out_tokens)


def is_whisper_hallucination(
    transcript: str,
    *,
    duration_sec: float = 0.0,
    rms: float = 0.0,
    quiet_rms_threshold: float = 0.025,
) -> bool:
    """Detect common Whisper artifacts produced on silence or background noise."""
    norm = normalize_text_for_eval(transcript)
    if not norm:
        return True
    if norm in WHISPER_HALLUCINATION_PHRASES:
        return True
    for phrase in ("thank you for watching", "thanks for watching", "subtitles by"):
        if phrase in norm and len(norm.split()) <= 8:
            return True
    if norm == "you" and (duration_sec < 1.2 or rms < quiet_rms_threshold):
        return True
    return False
