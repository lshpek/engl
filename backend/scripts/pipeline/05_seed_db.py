from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path
from typing import Any

REQUIRED_UNIT_COLS: frozenset[str] = frozenset({"order_idx", "slug", "title", "cefr_level"})
OPTIONAL_UNIT_COLS: tuple[str, ...] = ("source", "story_text", "sparring_prompt_seed")

REQUIRED_LEX_COLS: frozenset[str] = frozenset(
    {"word", "pos", "cefr_level", "chunk_en", "chunk_ru", "cloze_sentence_en", "cloze_target", "sentence_ru"}
)
OPTIONAL_LEX_COLS: tuple[str, ...] = ("source", "ipa", "usage_tip_ru")


def _table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {str(r[1]) for r in rows}


def _ensure_tables(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS units (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_idx INTEGER UNIQUE NOT NULL,
            slug TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            cefr_level TEXT NOT NULL,
            source TEXT NOT NULL DEFAULT 'ngsl',
            story_text TEXT NOT NULL DEFAULT '',
            sparring_prompt_seed TEXT NOT NULL DEFAULT ''
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS lexicon_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            unit_slug TEXT NOT NULL,
            word TEXT NOT NULL,
            pos TEXT NOT NULL,
            cefr_level TEXT NOT NULL,
            source TEXT NOT NULL DEFAULT 'ngsl',
            chunk_en TEXT NOT NULL,
            chunk_ru TEXT NOT NULL,
            ipa TEXT NOT NULL DEFAULT '',
            cloze_sentence_en TEXT NOT NULL,
            cloze_target TEXT NOT NULL,
            sentence_ru TEXT NOT NULL,
            usage_tip_ru TEXT NOT NULL DEFAULT '',
            UNIQUE(word, pos, chunk_en)
        )
        """
    )


def _validate_schema(conn: sqlite3.Connection) -> tuple[set[str], set[str], str]:
    """Verify actual table columns via PRAGMA table_info and detect unit FK mode."""
    unit_cols = _table_columns(conn, "units")
    lex_cols = _table_columns(conn, "lexicon_items")

    missing_unit = sorted(REQUIRED_UNIT_COLS - unit_cols)
    if missing_unit:
        raise ValueError(f"Schema mismatch in 'units': missing {missing_unit}; found {sorted(unit_cols)}")

    missing_lex = sorted(REQUIRED_LEX_COLS - lex_cols)
    if missing_lex:
        raise ValueError(f"Schema mismatch in 'lexicon_items': missing {missing_lex}; found {sorted(lex_cols)}")

    if "unit_slug" in lex_cols:
        unit_link_mode = "unit_slug"
    elif "unit_id" in lex_cols and "id" in unit_cols:
        unit_link_mode = "unit_id"
    else:
        raise ValueError(
            "Schema mismatch in 'lexicon_items': expected either 'unit_slug' or 'unit_id' column; "
            f"found {sorted(lex_cols)}"
        )
    return unit_cols, lex_cols, unit_link_mode


def seed_bundle_into_sqlite(
    db_path: Path,
    bundle: dict[str, Any],
    *,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Idempotently seed units and lexicon_items after PRAGMA table_info schema verification."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys=ON")
        _ensure_tables(conn)
        unit_cols, lex_cols, link_mode = _validate_schema(conn)

        existing_orders = {
            int(row["order_idx"]): str(row["slug"])
            for row in conn.execute("SELECT order_idx, slug FROM units").fetchall()
        }
        existing_slugs = set(existing_orders.values())
        existing_items = {
            (str(row["word"]), str(row["pos"]), str(row["chunk_en"]))
            for row in conn.execute("SELECT word, pos, chunk_en FROM lexicon_items").fetchall()
        }

        conflicts: list[str] = []
        units_to_insert: list[dict[str, Any]] = []
        for unit in bundle.get("units", []):
            slug = str(unit["slug"])
            order_idx = int(unit["order_idx"])
            if slug in existing_slugs:
                continue
            if order_idx in existing_orders and existing_orders[order_idx] != slug:
                conflicts.append(
                    f"order_idx={order_idx} already used by '{existing_orders[order_idx]}' (incoming '{slug}')"
                )
                continue
            units_to_insert.append(unit)
            existing_orders[order_idx] = slug
            existing_slugs.add(slug)

        items_to_insert: list[dict[str, Any]] = []
        for item in bundle.get("items", []):
            key = (str(item["word"]), str(item["pos"]), str(item["chunk_en"]))
            if key in existing_items:
                continue
            items_to_insert.append(item)
            existing_items.add(key)

        skipped_opt = [c for c in OPTIONAL_UNIT_COLS if c not in unit_cols] + [
            c for c in OPTIONAL_LEX_COLS if c not in lex_cols
        ]
        if conflicts and dry_run:
            return {
                "dry_run": True,
                "link_mode": link_mode,
                "conflicts": conflicts,
                "units_inserted": 0,
                "items_inserted": 0,
                "skipped_optional_columns": skipped_opt,
            }
        if conflicts:
            raise ValueError("order_idx conflicts detected: " + "; ".join(conflicts))
        if dry_run:
            return {
                "dry_run": True,
                "link_mode": link_mode,
                "conflicts": [],
                "units_inserted": len(units_to_insert),
                "items_inserted": len(items_to_insert),
                "skipped_optional_columns": skipped_opt,
            }

        u_cols = ["order_idx", "slug", "title", "cefr_level"] + [c for c in OPTIONAL_UNIT_COLS if c in unit_cols]
        u_sql = f"INSERT OR IGNORE INTO units ({', '.join(u_cols)}) VALUES ({', '.join('?' for _ in u_cols)})"
        for unit in units_to_insert:
            vals = [int(unit["order_idx"]), str(unit["slug"]), str(unit["title"]), str(unit["cefr_level"])]
            for c in OPTIONAL_UNIT_COLS:
                if c in unit_cols:
                    vals.append(str(unit.get(c, "ngsl" if c == "source" else "")))
            conn.execute(u_sql, vals)

        slug_to_id: dict[str, int] = {}
        if link_mode == "unit_id":
            slug_to_id = {
                str(r["slug"]): int(r["id"]) for r in conn.execute("SELECT id, slug FROM units").fetchall()
            }

        l_cols = [
            link_mode, "word", "pos", "cefr_level", "chunk_en", "chunk_ru",
            "cloze_sentence_en", "cloze_target", "sentence_ru",
        ] + [c for c in OPTIONAL_LEX_COLS if c in lex_cols]
        l_sql = f"INSERT OR IGNORE INTO lexicon_items ({', '.join(l_cols)}) VALUES ({', '.join('?' for _ in l_cols)})"

        inserted_items = 0
        for item in items_to_insert:
            u_slug = str(item["unit_slug"])
            if link_mode == "unit_id":
                if u_slug not in slug_to_id:
                    raise ValueError(f"Referenced unit_slug '{u_slug}' not found in units table")
                link_val: object = slug_to_id[u_slug]
            else:
                link_val = u_slug
            vals = [
                link_val, str(item["word"]), str(item["pos"]), str(item["cefr_level"]),
                str(item["chunk_en"]), str(item["chunk_ru"]), str(item["cloze_sentence_en"]),
                str(item["cloze_target"]), str(item["sentence_ru"]),
            ]
            for c in OPTIONAL_LEX_COLS:
                if c in lex_cols:
                    vals.append(str(item.get(c, "ngsl" if c == "source" else "")))
            conn.execute(l_sql, vals)
            inserted_items += 1

        conn.commit()
        return {
            "dry_run": False,
            "link_mode": link_mode,
            "conflicts": [],
            "units_inserted": len(units_to_insert),
            "items_inserted": inserted_items,
            "skipped_optional_columns": skipped_opt,
        }
    finally:
        conn.close()


# Legacy async ORM seeding contract expected by API/tests (see seed_orm.py).
from scripts.pipeline.seed_orm import seed_bundle_into_db  # noqa: E402,F401


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Idempotently seed validated ContentBundle into SQLite.")
    parser.add_argument("--bundle", type=Path, required=True)
    parser.add_argument("--db", type=Path, default=Path("data/app.db"))
    parser.add_argument("--manifest", type=Path, default=None)
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    bundle = json.loads(args.bundle.read_text(encoding="utf-8"))
    report = seed_bundle_into_sqlite(args.db, bundle, dry_run=args.dry_run)
    print(json.dumps(report, ensure_ascii=False))
    if report["conflicts"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
