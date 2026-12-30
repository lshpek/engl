"""Initial 10-table schema for LexiQuest

Revision ID: 20261214_0001
Revises:
Create Date: 2026-12-14 09:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261214_0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("cefr_level", sa.String(length=4), nullable=False),
        sa.Column("daily_new_limit", sa.Integer(), nullable=False),
        sa.Column("desired_retention", sa.Float(), nullable=False),
        sa.Column("fsrs_weights_json", sa.JSON(), nullable=True),
        sa.Column("streak_days", sa.Integer(), nullable=False),
        sa.Column("freeze_available", sa.Boolean(), nullable=False),
        sa.Column("last_active_date", sa.Date(), nullable=True),
        sa.Column("push_subscription_json", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "units",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("order_idx", sa.Integer(), nullable=False),
        sa.Column("cefr_level", sa.String(length=4), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("grammar_topic", sa.String(length=200), nullable=False),
        sa.Column("grammar_micro_note", sa.Text(), nullable=False),
        sa.Column("story_text", sa.Text(), nullable=False),
        sa.Column("story_translation", sa.Text(), nullable=False),
        sa.Column("story_audio_path", sa.String(length=255), nullable=True),
        sa.Column("story_timestamps_json", sa.JSON(), nullable=True),
        sa.Column("sparring_prompt_seed", sa.JSON(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_index("ix_units_order_idx", "units", ["order_idx"], unique=True)
    op.create_index("ix_units_cefr_level", "units", ["cefr_level"], unique=False)

    op.create_table(
        "lexicon_items",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=True),
        sa.Column("headword", sa.String(length=120), nullable=False),
        sa.Column("pos", sa.String(length=32), nullable=False),
        sa.Column("cefr_level", sa.String(length=4), nullable=False),
        sa.Column("freq_rank", sa.Integer(), nullable=False),
        sa.Column("ipa", sa.String(length=120), nullable=False),
        sa.Column("chunk_en", sa.String(length=255), nullable=False),
        sa.Column("chunk_ru", sa.String(length=255), nullable=False),
        sa.Column("cloze_sentence_en", sa.Text(), nullable=False),
        sa.Column("cloze_target", sa.String(length=120), nullable=False),
        sa.Column("sentence_ru", sa.Text(), nullable=False),
        sa.Column("usage_tip_ru", sa.Text(), nullable=False),
        sa.Column("audio_path", sa.String(length=255), nullable=True),
        sa.Column("word_timestamps_json", sa.JSON(), nullable=True),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_lexicon_items_unit_id", "lexicon_items", ["unit_id"], unique=False)
    op.create_index("ix_lexicon_items_headword", "lexicon_items", ["headword"], unique=False)
    op.create_index("ix_lexicon_items_cefr_level", "lexicon_items", ["cefr_level"], unique=False)

    op.create_table(
        "fsrs_cards",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("lexicon_item_id", sa.Integer(), nullable=False),
        sa.Column("state", sa.Integer(), nullable=False),
        sa.Column("step", sa.Integer(), nullable=True),
        sa.Column("stability", sa.Float(), nullable=True),
        sa.Column("difficulty", sa.Float(), nullable=True),
        sa.Column("due", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_review", sa.DateTime(timezone=True), nullable=True),
        sa.Column("active_uses_count", sa.Integer(), nullable=False),
        sa.Column("is_suspended", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["lexicon_item_id"], ["lexicon_items.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "lexicon_item_id", name="uq_fsrs_user_lexicon"),
    )
    op.create_index("ix_fsrs_cards_user_id", "fsrs_cards", ["user_id"], unique=False)
    op.create_index("ix_fsrs_cards_lexicon_item_id", "fsrs_cards", ["lexicon_item_id"], unique=False)
    op.create_index("ix_fsrs_cards_due", "fsrs_cards", ["due"], unique=False)

    op.create_table(
        "fsrs_review_logs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("card_id", sa.Integer(), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("review_datetime", sa.DateTime(timezone=True), nullable=False),
        sa.Column("review_duration_ms", sa.Integer(), nullable=False),
        sa.Column("state_before", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["card_id"], ["fsrs_cards.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_fsrs_review_logs_card_id", "fsrs_review_logs", ["card_id"], unique=False)
    op.create_index("ix_fsrs_review_logs_review_datetime", "fsrs_review_logs", ["review_datetime"], unique=False)

    op.create_table(
        "shadowing_attempts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("sentence_idx", sa.Integer(), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("pron_score", sa.Float(), nullable=False),
        sa.Column("accuracy_score", sa.Float(), nullable=False),
        sa.Column("fluency_score", sa.Float(), nullable=False),
        sa.Column("prosody_score", sa.Float(), nullable=True),
        sa.Column("completeness_score", sa.Float(), nullable=False),
        sa.Column("word_breakdown_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_shadowing_attempts_user_id", "shadowing_attempts", ["user_id"], unique=False)
    op.create_index("ix_shadowing_attempts_unit_id", "shadowing_attempts", ["unit_id"], unique=False)
    op.create_index("ix_shadowing_attempts_created_at", "shadowing_attempts", ["created_at"], unique=False)

    op.create_table(
        "sparring_sessions",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("scenario_title", sa.String(length=200), nullable=False),
        sa.Column("cefr_level", sa.String(length=4), nullable=False),
        sa.Column("target_lexicon_ids", sa.JSON(), nullable=False),
        sa.Column("used_lexicon_ids", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("turn_count", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sparring_sessions_user_id", "sparring_sessions", ["user_id"], unique=False)
    op.create_index("ix_sparring_sessions_unit_id", "sparring_sessions", ["unit_id"], unique=False)

    op.create_table(
        "sparring_messages",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content_text", sa.Text(), nullable=False),
        sa.Column("audio_path", sa.String(length=255), nullable=True),
        sa.Column("recast_text", sa.Text(), nullable=True),
        sa.Column("errors_json", sa.JSON(), nullable=True),
        sa.Column("detected_target_ids", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["sparring_sessions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sparring_messages_session_id", "sparring_messages", ["session_id"], unique=False)

    op.create_table(
        "user_gaps",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("source_session_id", sa.Integer(), nullable=True),
        sa.Column("original_attempt", sa.Text(), nullable=False),
        sa.Column("corrected_chunk_en", sa.String(length=255), nullable=False),
        sa.Column("explanation_ru", sa.Text(), nullable=False),
        sa.Column("error_category", sa.String(length=32), nullable=False),
        sa.Column("promoted_to_card_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["promoted_to_card_id"], ["fsrs_cards.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["source_session_id"], ["sparring_sessions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_gaps_user_id", "user_gaps", ["user_id"], unique=False)
    op.create_index("ix_user_gaps_created_at", "user_gaps", ["created_at"], unique=False)

    op.create_table(
        "daily_quests",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("quest_date", sa.Date(), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=True),
        sa.Column("fsrs_done", sa.Boolean(), nullable=False),
        sa.Column("input_done", sa.Boolean(), nullable=False),
        sa.Column("shadowing_done", sa.Boolean(), nullable=False),
        sa.Column("sparring_done", sa.Boolean(), nullable=False),
        sa.Column("is_mini_mode", sa.Boolean(), nullable=False),
        sa.Column("minutes_spent", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "quest_date", name="uq_daily_quest_user_date"),
    )
    op.create_index("ix_daily_quests_user_id", "daily_quests", ["user_id"], unique=False)
    op.create_index("ix_daily_quests_quest_date", "daily_quests", ["quest_date"], unique=False)


def downgrade() -> None:
    op.drop_table("daily_quests")
    op.drop_table("user_gaps")
    op.drop_table("sparring_messages")
    op.drop_table("sparring_sessions")
    op.drop_table("shadowing_attempts")
    op.drop_table("fsrs_review_logs")
    op.drop_table("fsrs_cards")
    op.drop_table("lexicon_items")
    op.drop_table("units")
    op.drop_table("users")
