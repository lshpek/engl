"""Composite performance indexes for 4500+ lexicon and FSRS queues."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261230_0004"
down_revision: str | None = "20261227_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _indexes(table: str) -> set[str]:
    return {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}


def _columns(table: str) -> set[str]:
    return {col["name"] for col in sa.inspect(op.get_bind()).get_columns(table)}


def _safe_create_index(table: str, index_name: str, cols: list[str]) -> None:
    if index_name in _indexes(table):
        return
    if not set(cols).issubset(_columns(table)):
        return
    op.create_index(index_name, table, cols, unique=False)


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if inspector.has_table("lexicon_items"):
        _safe_create_index("lexicon_items", "ix_lexicon_items_cefr_freq", ["cefr_level", "freq_rank", "id"])
    if inspector.has_table("fsrs_cards"):
        _safe_create_index("fsrs_cards", "ix_fsrs_cards_user_due", ["user_id", "is_suspended", "due"])
        _safe_create_index("fsrs_cards", "ix_fsrs_cards_lex_user", ["lexicon_item_id", "user_id"])


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if inspector.has_table("fsrs_cards"):
        for name in ("ix_fsrs_cards_lex_user", "ix_fsrs_cards_user_due"):
            if name in _indexes("fsrs_cards"):
                op.drop_index(name, table_name="fsrs_cards")
    if inspector.has_table("lexicon_items"):
        if "ix_lexicon_items_cefr_freq" in _indexes("lexicon_items"):
            op.drop_index("ix_lexicon_items_cefr_freq", table_name="lexicon_items")
