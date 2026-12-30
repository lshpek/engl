"""Add user_notes and user_reminders tables

Revision ID: 20261217_0002
Revises: 20261214_0001
Create Date: 2026-12-17 12:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261217_0002"
down_revision: Union[str, None] = "20261214_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_notes",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=140), nullable=False, server_default=""),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("phrase_en", sa.String(length=255), nullable=True),
        sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_notes_user_id", "user_notes", ["user_id"], unique=False)
    op.create_index("ix_user_notes_pinned", "user_notes", ["pinned"], unique=False)

    op.create_table(
        "user_reminders",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("text", sa.String(length=240), nullable=False),
        sa.Column("category", sa.String(length=24), nullable=False, server_default="rule"),
        sa.Column("done", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_reminders_user_id", "user_reminders", ["user_id"], unique=False)
    op.create_index("ix_user_reminders_done", "user_reminders", ["done"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_user_reminders_done", table_name="user_reminders")
    op.drop_index("ix_user_reminders_user_id", table_name="user_reminders")
    op.drop_table("user_reminders")

    op.drop_index("ix_user_notes_pinned", table_name="user_notes")
    op.drop_index("ix_user_notes_user_id", table_name="user_notes")
    op.drop_table("user_notes")
