import re
from collections import Counter

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard, LexiconItem
from app.repositories import fsrs_repo, unit_repo
from app.schemas.coverage import (
    CoverageAnalyzeResponse,
    CoverageBand,
    IPlusOneSentence,
    UnknownWordStat,
)

# High-frequency function words (NGSL-S core) treated as known baseline
CORE_FUNCTION_WORDS: set[str] = {
    "a", "an", "the", "i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them",
    "my", "your", "his", "its", "our", "their", "is", "am", "are", "was", "were", "be", "been",
    "in", "on", "at", "to", "for", "of", "with", "by", "from", "up", "out", "into", "over", "after",
    "and", "or", "but", "so", "if", "as", "that", "this", "these", "those", "not", "no", "yes",
    "do", "does", "did", "have", "has", "had", "can", "will", "would", "could", "should",
    "what", "where", "when", "who", "how", "why", "there", "here", "all", "some", "any", "one", "two",
}

WORD_RE = re.compile(r"[a-zA-Z]+(?:'[a-zA-Z]+)?")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def _candidate_lemmas(token: str) -> set[str]:
    w = token.lower().strip("'")
    cands = {w}
    if "'" in w:
        cands.add(w.split("'")[0])
    if len(w) > 3 and w.endswith("ies"):
        cands.add(w[:-3] + "y")
    if len(w) > 3 and w.endswith("es"):
        cands.add(w[:-2])
    if len(w) > 2 and w.endswith("s"):
        cands.add(w[:-1])
    if len(w) > 4 and w.endswith("ed"):
        cands.add(w[:-2])
        cands.add(w[:-1])
    if len(w) > 4 and w.endswith("ing"):
        cands.add(w[:-3])
        cands.add(w[:-3] + "e")
    return cands


def _classify_band(coverage_pct: float) -> CoverageBand:
    if coverage_pct > 98.0:
        return "too_easy"
    if coverage_pct >= 95.0:
        return "i_plus_1"
    if coverage_pct >= 90.0:
        return "intensive"
    return "too_hard"


async def _load_user_known_lemmas(db: AsyncSession, user_id: int) -> set[str]:
    known = set(CORE_FUNCTION_WORDS)
    stmt = (
        select(LexiconItem.headword, LexiconItem.chunk_en, LexiconItem.cloze_target)
        .join(FSRSCard, FSRSCard.lexicon_item_id == LexiconItem.id)
        .where(
            FSRSCard.user_id == user_id,
            FSRSCard.is_suspended.is_(False),
        )
    )
    rows = (await db.execute(stmt)).all()
    for headword, chunk_en, cloze_target in rows:
        for text_part in (headword, chunk_en, cloze_target):
            for tok in WORD_RE.findall(text_part or ""):
                known.update(_candidate_lemmas(tok))
    return known


def compute_text_coverage(text: str, known_lemmas: set[str]) -> CoverageAnalyzeResponse:
    tokens = [t.lower() for t in WORD_RE.findall(text)]
    if not tokens:
        return CoverageAnalyzeResponse(
            total_tokens=0,
            unique_tokens=0,
            known_tokens=0,
            unknown_tokens=0,
            coverage_pct=100.0,
            band="too_easy",
            unknown_words=[],
            i_plus_1_sentences=[],
        )

    unknown_counter: Counter[str] = Counter()
    known_count = 0
    for tok in tokens:
        if _candidate_lemmas(tok) & known_lemmas:
            known_count += 1
        else:
            unknown_counter[tok] += 1

    total = len(tokens)
    unknown_total = total - known_count
    coverage_pct = round((known_count / total) * 100.0, 1)

    i_plus_1_list: list[IPlusOneSentence] = []
    for raw_sent in SENTENCE_SPLIT_RE.split(text.strip()):
        sent = raw_sent.strip()
        if not sent:
            continue
        sent_tokens = [t.lower() for t in WORD_RE.findall(sent)]
        if len(sent_tokens) < 4:
            continue
        sent_unknowns = [t for t in sent_tokens if not (_candidate_lemmas(t) & known_lemmas)]
        unique_unknowns = list(dict.fromkeys(sent_unknowns))
        if len(unique_unknowns) == 1:
            i_plus_1_list.append(
                IPlusOneSentence(sentence=sent, unknown_word=unique_unknowns[0])
            )

    return CoverageAnalyzeResponse(
        total_tokens=total,
        unique_tokens=len(set(tokens)),
        known_tokens=known_count,
        unknown_tokens=unknown_total,
        coverage_pct=coverage_pct,
        band=_classify_band(coverage_pct),
        unknown_words=[
            UnknownWordStat(word=w, count=c) for w, c in unknown_counter.most_common(30)
        ],
        i_plus_1_sentences=i_plus_1_list[:10],
    )


async def analyze_text_coverage(
    db: AsyncSession,
    text: str,
    user_id: int = 1,
) -> CoverageAnalyzeResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    known = await _load_user_known_lemmas(db, user.id)
    return compute_text_coverage(text, known)


async def analyze_unit_coverage(
    db: AsyncSession,
    unit_id: int,
    user_id: int = 1,
) -> CoverageAnalyzeResponse:
    unit = await unit_repo.get_unit_with_lexicon(db, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")
    return await analyze_text_coverage(db, unit.story_text, user_id=user_id)
