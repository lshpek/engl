from __future__ import annotations

import sqlite3
from collections import Counter
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import apply_sqlite_pragmas, get_db
from app.main import app
from app.services.content_pack import load_content_pack
from app.services.content_seed import auto_seed_content

PHRASE_POS = {"phrase", "phrasal_verb", "collocation", "idiom"}


def _is_phrase(item) -> bool:
    return item.pos != "slang" and (item.pos in PHRASE_POS or " " in item.headword)


def test_catalog_has_a1_b2_sections_words_phrases_and_slang() -> None:
    pack = load_content_pack()
    items = [item for unit in pack.units for item in unit.lexicon_items]
    levels = Counter(item.cefr_level for item in items)

    assert pack.meta.content_pack_version == "2026.12.30.12"
    assert pack.meta.counts == {"units": 62, "items": 5250}
    assert dict(levels) == {"A1": 1050, "A2": 1346, "B1": 2242, "B2": 612}
    assert sum(1 for item in items if item.pos == "slang") == 119
    assert sum(1 for item in items if _is_phrase(item)) == 597
    assert sum(1 for item in items if item.pos == "slang" or _is_phrase(item)) == 716
    non_slang = {item.headword.strip().lower() for item in items if item.pos != "slang"}
    assert not [item for item in items if item.pos == "slang" and item.headword.strip().lower() in non_slang]
    junk = {"s", "t", "m", "d", "re", "ve", "ll", "don", "didn", "doesn", "isn", "wasn", "aren",
            "couldn", "wouldn", "shouldn", "hasn", "hadn"}
    word_items = [item for item in items if item.pos != "slang" and not _is_phrase(item)]
    assert all(len(item.headword) > 1 or item.headword in {"a", "i"} for item in word_items)
    assert not [item for item in word_items if item.headword.lower() in junk]
    assert all(item.cloze_sentence_en.count("___") == 1 for item in items)


@pytest.mark.asyncio
async def test_vault_sections_filter_server_side_and_sort_by_popularity(tmp_path: Path) -> None:
    db_path = tmp_path / "catalog.db"
    auto_seed_content(db_path)
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            slang = (await client.get("/api/v1/vault/lexicon?unit_type=slang&limit=200")).json()
            assert slang["total"] == 119
            assert len(slang["items"]) == 119
            assert all(item["pos"] == "slang" for item in slang["items"])

            phrases = (await client.get("/api/v1/vault/lexicon?unit_type=phrase&limit=200")).json()
            assert phrases["total"] == 597
            assert all(
                item["pos"] in PHRASE_POS or " " in item["headword"]
                for item in phrases["items"]
            )
            assert all(item["pos"] != "slang" for item in phrases["items"])

            words = (await client.get("/api/v1/vault/lexicon?unit_type=word&limit=200")).json()
            assert words["total"] == 5250 - 119 - 597
            assert all(" " not in item["headword"] for item in words["items"])
            assert all(item["pos"] not in {"slang", *PHRASE_POS} for item in words["items"])

            expected_matrix = {
                "A1": {"word": 1027, "phrase": 23, "slang": 0},
                "A2": {"word": 1107, "phrase": 214, "slang": 25},
                "B1": {"word": 1904, "phrase": 294, "slang": 44},
                "B2": {"word": 496, "phrase": 66, "slang": 50},
            }
            for level, sections in expected_matrix.items():
                for section, expected_total in sections.items():
                    page = (await client.get(
                        f"/api/v1/vault/lexicon?cefr={level}&unit_type={section}&limit=1"
                    )).json()
                    assert page["total"] == expected_total

            # Status filters run in SQL: more than 5,000 rows must remain reachable.
            new_items = (
                await client.get("/api/v1/vault/lexicon?status=new&limit=200")
            ).json()
            assert new_items["total"] == 5250 - 6
            assert all(item["status"] == "new" for item in new_items["items"])

            conn = sqlite3.connect(db_path)
            for level in ("A1", "A2", "B1", "B2"):
                expected = [
                    row[0]
                    for row in conn.execute(
                        "SELECT headword FROM lexicon_items WHERE cefr_level = ? "
                        "AND pos NOT IN ('slang','phrase','phrasal_verb','collocation','idiom') "
                        "AND instr(headword, ' ') = 0 ORDER BY freq_rank ASC, id ASC LIMIT 5",
                        (level,),
                    )
                ]
                page = (await client.get(
                    f"/api/v1/vault/lexicon?cefr={level}&unit_type=word&limit=5"
                )).json()
                assert page["total"] >= 5
                assert [item["headword"] for item in page["items"]] == expected
            conn.close()
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
