from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import sqlite3
from dataclasses import asdict, dataclass
from pathlib import Path

from app.core.config import get_settings
from app.services.content_pack import (
    DEFAULT_PACK_PATH,
    LoadedPack,
    PackUnit,
    load_content_pack,
    pack_item_key,
)
from app.services.content_seed_db import (
    adopt_legacy_items,
    activate_initial_cards,
    connect,
    count_missing_keys,
    ensure_content_columns,
    ensure_database_schema,
    read_pack_state,
    write_pack_state,
)
from app.services.content_seed_sql import ITEM_UPSERT_SQL, UNIT_UPSERT_SQL
from app.services.db_path import resolve_sqlite_path

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ContentSeedReport:
    status: str
    pack_version: str
    previous_version: str
    units_upserted: int
    items_upserted: int
    items_inserted: int
    initial_cards: int
    active_unit_slug: str
    pack_path: str

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


def _version_key(value: str) -> tuple[int, ...]:
    numbers = tuple(int(part) for part in re.findall(r"\d+", value or ""))
    return numbers or (0,)


def _default_pack_path() -> Path:
    override = os.environ.get("BRINGL_CONTENT_PACK_PATH", "").strip()
    return Path(override) if override else DEFAULT_PACK_PATH


def _resolve_orders(conn: sqlite3.Connection, units: list[PackUnit]) -> dict[str, int]:
    rows = conn.execute("SELECT slug, order_idx FROM units").fetchall()
    existing = {str(row["slug"]): int(row["order_idx"]) for row in rows}
    used = set(existing.values())
    resolved: dict[str, int] = {}
    for unit in units:
        if unit.slug in existing:
            resolved[unit.slug] = existing[unit.slug]
            continue
        candidate = unit.order_idx
        while candidate in used:
            candidate += 1
        resolved[unit.slug] = candidate
        used.add(candidate)
    return resolved


def _unit_rows(units: list[PackUnit], orders: dict[str, int]) -> list[tuple[object, ...]]:
    return [
        (
            orders[unit.slug],
            unit.slug,
            unit.cefr_level,
            unit.title,
            unit.grammar_topic,
            unit.grammar_micro_note,
            unit.story_text,
            unit.story_translation,
            unit.sparring_prompt_seed.model_dump_json(),
        )
        for unit in units
    ]


def _item_rows(pack: LoadedPack, slug_to_id: dict[str, int]) -> list[tuple[object, ...]]:
    rows: list[tuple[object, ...]] = []
    for unit in pack.units:
        unit_id = slug_to_id[unit.slug]
        for item in unit.lexicon_items:
            rows.append(
                (
                    unit_id,
                    item.headword,
                    item.pos,
                    item.cefr_level,
                    item.freq_rank,
                    item.ipa,
                    item.chunk_en,
                    item.chunk_ru,
                    item.cloze_sentence_en,
                    item.cloze_target,
                    item.sentence_ru,
                    item.usage_tip_ru,
                    item.source,
                    item.register_,
                    item.slot_pattern,
                    json.dumps(item.situation_tags, ensure_ascii=False),
                    json.dumps(item.contrasts, ensure_ascii=False),
                    json.dumps(item.source_layers, ensure_ascii=False),
                    pack_item_key(unit.slug, item),
                )
            )
    return rows


def _apply_pack(
    conn: sqlite3.Connection, pack: LoadedPack, digest: str
) -> tuple[int, int, int]:
    orders = _resolve_orders(conn, pack.units)
    conn.executemany(UNIT_UPSERT_SQL, _unit_rows(pack.units, orders))
    slug_to_id = {
        str(row["slug"]): int(row["id"])
        for row in conn.execute("SELECT id, slug FROM units").fetchall()
    }
    rows = _item_rows(pack, slug_to_id)
    adopted = adopt_legacy_items(conn, rows)
    conn.executemany(ITEM_UPSERT_SQL, rows)
    valid_keys = {pack_item_key(unit.slug, item) for unit in pack.units for item in unit.lexicon_items}
    referenced = {
        int(row[0]) for row in conn.execute("SELECT DISTINCT lexicon_item_id FROM fsrs_cards").fetchall()
    }
    stale_ids = [
        int(row["id"])
        for row in conn.execute("SELECT id, content_key FROM lexicon_items").fetchall()
        if str(row["content_key"] or "") not in valid_keys and int(row["id"]) not in referenced
    ]
    if stale_ids:
        conn.executemany("DELETE FROM lexicon_items WHERE id = ?", [(item_id,) for item_id in stale_ids])
    write_pack_state(
        conn,
        pack.meta.content_pack_version,
        digest,
        len(pack.units),
        len(rows),
    )
    return len(pack.units), len(rows), adopted


def auto_seed_content(
    db_path: Path | None = None,
    pack_path: Path | None = None,
) -> ContentSeedReport:
    """Idempotently embed the bundled content pack into SQLite.

    Safe to call on every application start. Existing FSRS cards, review logs,
    audio metadata and unit rows are preserved; only content fields are upserted.
    """
    resolved_db = db_path or resolve_sqlite_path(get_settings().database_url)
    resolved_pack = pack_path or _default_pack_path()
    base = {
        "pack_version": "",
        "previous_version": "",
        "units_upserted": 0,
        "items_upserted": 0,
        "items_inserted": 0,
        "initial_cards": 0,
        "active_unit_slug": "",
        "pack_path": str(resolved_pack),
    }
    if not resolved_pack.exists():
        logger.warning("Content pack not found at %s; auto-seed skipped", resolved_pack)
        return ContentSeedReport(status="missing_pack", **base)

    raw = resolved_pack.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    pack = load_content_pack(resolved_pack)
    version = pack.meta.content_pack_version
    keys = [
        pack_item_key(unit.slug, item)
        for unit in pack.units
        for item in unit.lexicon_items
    ]
    counts = {"units": len(pack.units), "items": len(keys)}

    ensure_database_schema(resolved_db)
    conn = connect(resolved_db)
    try:
        with conn:
            ensure_content_columns(conn)
            state = read_pack_state(conn)
            missing = count_missing_keys(conn, keys)

        current_version = str(state["version"]) if state is not None else ""
        state_matches = bool(
            state is not None
            and state["digest"] == digest
            and int(state["units_count"]) == counts["units"]
            and int(state["items_count"]) == counts["items"]
        )
        apply_pack = state is None
        status = "applied"
        if state is not None:
            new_key = _version_key(version)
            old_key = _version_key(current_version)
            if new_key < old_key:
                apply_pack, status = False, "older_pack"
            elif new_key == old_key and state_matches and missing == 0:
                apply_pack, status = False, "up_to_date"
            else:
                apply_pack, status = True, "applied"

        units_upserted = 0
        items_upserted = 0
        items_inserted = 0
        adopted = 0
        if apply_pack:
            with conn:
                units_upserted, items_upserted, adopted = _apply_pack(conn, pack, digest)
            items_inserted = max(0, missing - adopted)

        with conn:
            active_slug, initial_cards = activate_initial_cards(conn)
        report = ContentSeedReport(
            status=status,
            pack_version=version,
            previous_version=current_version,
            units_upserted=units_upserted,
            items_upserted=items_upserted,
            items_inserted=items_inserted,
            initial_cards=initial_cards,
            active_unit_slug=active_slug,
            pack_path=str(resolved_pack),
        )
        logger.info(
            "Content pack %s: status=%s units=%s items=%s cards=%s",
            version,
            status,
            units_upserted,
            items_upserted,
            initial_cards,
        )
        return report
    finally:
        conn.close()
