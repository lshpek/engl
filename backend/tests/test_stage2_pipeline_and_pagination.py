from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas
from app.models import LexiconItem
from app.services import vault_service
from scripts.pipeline.fetch_open_lists import parse_ngsl_stats_csv, parse_subtlex_zip
from scripts.pipeline.run_stage2_pipeline import filter_new_rows, load_existing_pack_headwords


def test_parse_ngsl_and_subtlex_helpers() -> None:
    sample_csv = "Lemma,SFI Rank,Rank\nthe,1,1\nbe,2,2\ncoffee,400,400\n"
    ngsl = parse_ngsl_stats_csv(sample_csv, rank_column="SFI Rank", max_items=10)
    assert [r["word"] for r in ngsl] == ["the", "be", "coffee"]
    assert ngsl[0]["cefr_level"] == "A0"

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("SUBTLEXusrawdata.dat", "Word\tFREQcount\tCDcount\nyou\t2000\t99\ngonna\t1500\t80\n")
    sub = parse_subtlex_zip(buf.getvalue(), max_items=5)
    assert [r["word"] for r in sub] == ["you", "gonna"]


def test_filter_new_rows_skips_existing_pack_headwords() -> None:
    existing = load_existing_pack_headwords(Path("app/data/content_pack.jsonl"))
    assert ("coffee", "noun") in existing
    rows = [{"word": "coffee"}, {"word": "Coffee"}, {"word": "brandnewword"}]
    filtered = filter_new_rows(rows, existing)
    assert [r["word"] for r in filtered] == ["brandnewword"]


@pytest.mark.asyncio
async def test_vault_lexicon_pagination_returns_true_total() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as session:
        for i in range(65):
            session.add(
                LexiconItem(
                    headword=f"word{i}",
                    pos="noun",
                    cefr_level="A1",
                    freq_rank=i + 1,
                    ipa="/wɜːrd/",
                    chunk_en=f"word{i}",
                    chunk_ru=f"слово {i}",
                    cloze_sentence_en="Use ___ here.",
                    cloze_target=f"word{i}",
                    sentence_ru="Используй здесь.",
                    source="ngsl",
                )
            )
        await session.commit()

        page1 = await vault_service.get_vault_lexicon(session, limit=25, offset=0)
        page2 = await vault_service.get_vault_lexicon(session, limit=25, offset=25)
        page3 = await vault_service.get_vault_lexicon(session, limit=25, offset=50)

    assert page1.total == 65
    assert len(page1.items) == 25
    assert len(page2.items) == 25
    assert len(page3.items) == 15
    assert {i.headword for i in page1.items}.isdisjoint({i.headword for i in page2.items})
    await engine.dispose()
