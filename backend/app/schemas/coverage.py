from typing import Literal

from pydantic import BaseModel, Field

CoverageBand = Literal["too_easy", "i_plus_1", "intensive", "too_hard"]


class CoverageAnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=20000)


class UnknownWordStat(BaseModel):
    word: str
    count: int


class IPlusOneSentence(BaseModel):
    sentence: str
    unknown_word: str


class CoverageAnalyzeResponse(BaseModel):
    total_tokens: int
    unique_tokens: int
    known_tokens: int
    unknown_tokens: int
    coverage_pct: float
    band: CoverageBand
    unknown_words: list[UnknownWordStat]
    i_plus_1_sentences: list[IPlusOneSentence]
