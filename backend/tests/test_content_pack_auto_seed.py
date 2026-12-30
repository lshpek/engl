from __future__ import annotations

import importlib
import json
import sqlite3
from pathlib import Path

import pytest
from pydantic import ValidationError
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas
from app.models import FSRSCard
from app.services.content_pack import (
    DEFAULT_PACK_PATH,
    PackItem,
    PackUnit,
    load_content_pack,
)
from app.services.content_seed import auto_seed_content
from app.services.content_seed_db import connect, ensure_content_columns

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db

REQUIRED_GROUPS = {
    "phrasal": {"figure out", "set up", "pick up", "sort out", "kick off", "wrap up", "end up", "turn out", "get used to", "fall behind", "catch up on", "break down", "run out of", "rule out", "narrow down", "double down on", "put off", "call off"},
    "reductions": {"gonna", "wanna", "gotta", "kinda", "sorta", "dunno", "lemme", "gimme", "i'd rather", "you might as well", "i used to", "we're supposed to", "it's bound to"},
    "chunks": {"what i mean is", "to be fair", "fair enough", "sounds good", "that makes sense", "that said", "on the flip side", "having said that", "could you run that by me again?", "let me rephrase that"},
    "causative": {"stem from", "account for", "boil down to", "trigger", "pave the way for", "backfire", "marginal", "substantial", "negligible", "far-fetched", "counterintuitive", "viable", "sound"},
    "collocation": {"make a decision", "take responsibility", "raise a concern", "meet a deadline", "draw a conclusion", "strike a balance", "raise the bar", "buy time", "cut corners", "bridge the gap"},
    "false_friends": {"actually", "eventually", "sensible", "sensitive", "consistent", "pretend", "fabric", "accurate", "resume"},
    "contrasts": {"do", "make", "say", "tell", "remind", "remember", "rob", "steal", "affect", "effect", "raise", "rise"},
}


def _copy_pack_with_updates(tmp_path: Path) -> Path:
    lines = DEFAULT_PACK_PATH.read_text(encoding="utf-8").splitlines()
    meta = json.loads(lines[0])
    meta["content_pack_version"] = "2099.01.01"
    units = [json.loads(line) for line in lines[1:] if line.strip()]
    for unit in units:
        for item in unit["lexicon_items"]:
            if item["headword"] == "like":
                item["usage_tip_ru"] = "Обновлённая подсказка из новой версии пака."
    copy_path = tmp_path / "updated_pack.jsonl"
    copy_path.write_text(
        json.dumps(meta, ensure_ascii=False) + "\n"
        + "\n".join(json.dumps(unit, ensure_ascii=False) for unit in units) + "\n",
        encoding="utf-8",
    )
    return copy_path


def test_pack_contains_required_sources_categories_and_fields() -> None:
    pack = load_content_pack()
    items = [item for unit in pack.units for item in unit.lexicon_items]
    headwords = {item.headword.strip().lower() for item in items}

    assert set(item.id for item in pack.meta.sources) == {
        "ngsl", "ngsl_s", "subtlex", "phrasal", "collocation",
    }
    assert pack.meta.counts == {"units": 62, "items": 5325}
    assert {item.source for item in items} == {
        "ngsl", "ngsl_s", "subtlex", "phrasal", "collocation",
    }
    for group in REQUIRED_GROUPS.values():
        assert group <= headwords
    reduction_items = [item for item in items if item.headword.lower() in REQUIRED_GROUPS["reductions"]]
    assert reduction_items and all("spoken only" in item.situation_tags for item in reduction_items)
    for item in items:
        assert item.chunk_en and item.chunk_ru
        assert "___" in item.cloze_sentence_en
        assert item.cloze_target and item.sentence_ru and item.usage_tip_ru
        assert item.register_ in {"neutral", "spoken", "formal", "slang"}
        assert item.slot_pattern.strip()
        assert item.situation_tags and item.contrasts and item.source_layers
        assert item.source in item.source_layers
        assert item.freq_rank >= 1


def test_pack_validator_rejects_broken_cloze_and_duplicate_headwords() -> None:
    pack = load_content_pack()
    raw_item = pack.units[0].lexicon_items[0].model_dump(by_alias=True)
    raw_item["cloze_sentence_en"] = "There is no blank in this sentence."
    with pytest.raises(ValidationError):
        PackItem.model_validate(raw_item)

    raw_unit = pack.units[0].model_dump(by_alias=True)
    raw_unit["lexicon_items"] = [raw_unit["lexicon_items"][0], raw_unit["lexicon_items"][0]]
    with pytest.raises(ValidationError):
        PackUnit.model_validate(raw_unit)


def test_auto_seed_is_idempotent_and_activates_only_first_batch(tmp_path: Path) -> None:
    db_path = tmp_path / "fresh.db"
    first = auto_seed_content(db_path)
    second = auto_seed_content(db_path)

    assert first.status == "applied"
    assert first.units_upserted == 62
    assert first.items_upserted == 5325
    assert first.initial_cards == 6
    assert second.status == "up_to_date"
    assert second.units_upserted == 0
    assert second.items_upserted == 0
    assert second.initial_cards == 0

    with connect(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM units").fetchone()[0] == 62
        assert conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()[0] == 5325
        assert conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0] == 6
        assert conn.execute("SELECT COUNT(*) FROM content_pack_state").fetchone()[0] == 1
        state = conn.execute("SELECT version, units_count, items_count FROM content_pack_state").fetchone()
        assert tuple(state) == ("2026.12.30.11", 62, 5325)


def test_auto_seed_version_update_preserves_fsrs_cards_and_review_logs(tmp_path: Path) -> None:
    db_path = tmp_path / "progress.db"
    auto_seed_content(db_path)
    with connect(db_path) as conn:
        like = conn.execute(
            "SELECT id FROM lexicon_items WHERE content_key = ?",
            ("pack:a1-unit-01-morning-coffee:like",),
        ).fetchone()
        card = conn.execute(
            "SELECT id FROM fsrs_cards WHERE lexicon_item_id = ?", (like["id"],)
        ).fetchone()
        conn.execute(
            "UPDATE fsrs_cards SET state = 2, stability = 12.5, difficulty = 5.5, "
            "due = ?, last_review = ?, active_uses_count = 4 WHERE id = ?",
            ("2027-01-15 08:00:00.000000", "2027-01-01 08:00:00.000000", card["id"]),
        )
        conn.execute(
            "INSERT INTO fsrs_review_logs (card_id, rating, review_datetime, "
            "review_duration_ms, state_before) VALUES (?, 3, ?, 1500, 2)",
            (card["id"], "2027-01-01 08:00:00.000000"),
        )
        conn.commit()
        card_id, like_id = int(card["id"]), int(like["id"])

    updated_pack = _copy_pack_with_updates(tmp_path)
    report = auto_seed_content(db_path, updated_pack)

    assert report.status == "applied"
    assert report.items_inserted == 0
    assert report.initial_cards == 0
    with connect(db_path) as conn:
        row = conn.execute(
            "SELECT state, stability, difficulty, due, active_uses_count, last_review "
            "FROM fsrs_cards WHERE id = ?",
            (card_id,),
        ).fetchone()
        assert tuple(row) == (2, 12.5, 5.5, "2027-01-15 08:00:00.000000", 4, "2027-01-01 08:00:00.000000")
        assert conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0] == 6
        assert conn.execute("SELECT COUNT(*) FROM fsrs_review_logs").fetchone()[0] == 1
        refreshed = conn.execute(
            "SELECT id, usage_tip_ru FROM lexicon_items WHERE content_key = ?",
            ("pack:a1-unit-01-morning-coffee:like",),
        ).fetchone()
        assert int(refreshed["id"]) == like_id
        assert "Обновлённая подсказка" in refreshed["usage_tip_ru"]


def test_auto_seed_respects_daily_limit_and_active_unit(tmp_path: Path) -> None:
    db_path = tmp_path / "limited.db"
    auto_seed_content(db_path)
    with connect(db_path) as conn:
        conn.execute("DELETE FROM fsrs_cards")
        conn.execute("UPDATE users SET daily_new_limit = 2 WHERE id = 1")
        unit_id = conn.execute(
            "SELECT id FROM units WHERE slug = 'a1-unit-01-morning-coffee'"
        ).fetchone()["id"]
        conn.commit()

    report = auto_seed_content(db_path)
    assert report.status == "up_to_date"
    assert report.active_unit_slug == "a1-unit-01-morning-coffee"
    assert report.initial_cards == 2
    with connect(db_path) as conn:
        rows = conn.execute("SELECT lexicon_item_id FROM fsrs_cards").fetchall()
        assert len(rows) == 2
        ranks = []
        for row in rows:
            item = conn.execute(
                "SELECT unit_id, freq_rank FROM lexicon_items WHERE id = ?",
                (row["lexicon_item_id"],),
            ).fetchone()
            assert int(item["unit_id"]) == int(unit_id)
            ranks.append(int(item["freq_rank"]))
        assert ranks == sorted(ranks)


def test_additive_column_migration_preserves_legacy_rows(tmp_path: Path) -> None:
    db_path = tmp_path / "old_schema.db"
    conn = sqlite3.connect(db_path)
    conn.execute(
        "CREATE TABLE lexicon_items (id INTEGER PRIMARY KEY AUTOINCREMENT, "
        "headword TEXT NOT NULL, chunk_en TEXT NOT NULL)"
    )
    conn.execute(
        "INSERT INTO lexicon_items (headword, chunk_en) VALUES ('coffee', 'a coffee to go')"
    )
    conn.commit()
    ensure_content_columns(conn)
    columns = {row[1] for row in conn.execute("PRAGMA table_info(lexicon_items)")}
    assert {"register", "slot_pattern", "situation_tags", "contrasts", "source_layers", "content_key"} <= columns
    row = conn.execute("SELECT id, headword, content_key FROM lexicon_items").fetchone()
    assert tuple(row) == (1, "coffee", None)
    conn.close()


@pytest.mark.asyncio
async def test_auto_seed_adopts_starter_rows_and_keeps_existing_cards(tmp_path: Path) -> None:
    db_path = tmp_path / "starter.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with factory() as session:
        await seed_bundle_into_db(session, Path("data/pipeline/starter_a1.json"), None)
        card = (await session.execute(select(FSRSCard).order_by(FSRSCard.id))).scalars().first()
        assert card is not None
        card.state, card.stability, card.active_uses_count = 2, 9.5, 4
        await session.commit()
        card_id = card.id
    await engine.dispose()

    report = auto_seed_content(db_path)
    assert report.status == "applied"
    assert report.items_inserted == 5307
    with connect(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM units").fetchone()[0] == 62
        assert conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()[0] == 5325
        assert conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0] == 6
        row = conn.execute(
            "SELECT state, stability, active_uses_count FROM fsrs_cards WHERE id = ?",
            (card_id,),
        ).fetchone()
        assert tuple(row) == (2, 9.5, 4)
        assert conn.execute(
            "SELECT COUNT(*) FROM lexicon_items WHERE content_key IS NULL"
        ).fetchone()[0] == 0
