"""Content-pack metadata columns and pack version state (idempotent)."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261227_0003"
down_revision: str | None = "20261217_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def _indexes(table: str) -> set[str]:
    return {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}


def upgrade() -> None:
    existing = _columns("lexicon_items")
    additions = [
        ("register", sa.Column("register", sa.String(16), nullable=False, server_default="neutral")),
        ("slot_pattern", sa.Column("slot_pattern", sa.String(255), nullable=False, server_default="")),
        ("situation_tags", sa.Column("situation_tags", sa.JSON(), nullable=True)),
        ("contrasts", sa.Column("contrasts", sa.JSON(), nullable=True)),
        ("source_layers", sa.Column("source_layers", sa.JSON(), nullable=True)),
        ("content_key", sa.Column("content_key", sa.String(255), nullable=True)),
    ]
    with op.batch_alter_table("lexicon_items") as batch:
        for name, column in additions:
            if name not in existing:
                batch.add_column(column)
    if "ix_lexicon_items_content_key" not in _indexes("lexicon_items"):
        op.create_index(
            "ix_lexicon_items_content_key",
            "lexicon_items",
            ["content_key"],
            unique=True,
        )
    if not sa.inspect(op.get_bind()).has_table("content_pack_state"):
        op.create_table(
            "content_pack_state",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("version", sa.String(64), nullable=False),
            sa.Column("digest", sa.String(64), nullable=False, server_default=""),
            sa.Column("applied_at_utc", sa.String(64), nullable=False),
            sa.Column("units_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("items_count", sa.Integer(), nullable=False, server_default="0"),
        )


def downgrade() -> None:
    if sa.inspect(op.get_bind()).has_table("content_pack_state"):
        op.drop_table("content_pack_state")
    if "ix_lexicon_items_content_key" in _indexes("lexicon_items"):
        op.drop_index("ix_lexicon_items_content_key", table_name="lexicon_items")
    existing = _columns("lexicon_items")
    with op.batch_alter_table("lexicon_items") as batch:
        for name in ("content_key", "source_layers", "contrasts", "situation_tags", "slot_pattern", "register"):
            if name in existing:
                batch.drop_column(name)
