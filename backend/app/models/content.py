from typing import Any

from sqlalchemy import ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Unit(Base):
    __tablename__ = "units"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_idx: Mapped[int] = mapped_column(Integer, nullable=False, unique=True, index=True)
    cefr_level: Mapped[str] = mapped_column(String(4), nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    grammar_topic: Mapped[str] = mapped_column(String(200), nullable=False)
    grammar_micro_note: Mapped[str] = mapped_column(Text, nullable=False)
    story_text: Mapped[str] = mapped_column(Text, nullable=False)
    story_translation: Mapped[str] = mapped_column(Text, nullable=False)
    story_audio_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    story_timestamps_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    sparring_prompt_seed: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    lexicon_items: Mapped[list["LexiconItem"]] = relationship(
        back_populates="unit", cascade="all, delete-orphan"
    )


class LexiconItem(Base):
    __tablename__ = "lexicon_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    unit_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("units.id", ondelete="SET NULL"), nullable=True, index=True
    )
    headword: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    pos: Mapped[str] = mapped_column(String(32), nullable=False)
    cefr_level: Mapped[str] = mapped_column(String(4), nullable=False, index=True)
    freq_rank: Mapped[int] = mapped_column(Integer, nullable=False, default=9999)
    ipa: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    chunk_en: Mapped[str] = mapped_column(String(255), nullable=False)
    chunk_ru: Mapped[str] = mapped_column(String(255), nullable=False)
    cloze_sentence_en: Mapped[str] = mapped_column(Text, nullable=False)
    cloze_target: Mapped[str] = mapped_column(String(120), nullable=False)
    sentence_ru: Mapped[str] = mapped_column(Text, nullable=False)
    usage_tip_ru: Mapped[str] = mapped_column(Text, nullable=False, default="")
    audio_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    word_timestamps_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    source: Mapped[str] = mapped_column(String(32), nullable=False, default="oxford3k")
    register: Mapped[str] = mapped_column(
        String(16), nullable=False, default="neutral", server_default="neutral"
    )
    slot_pattern: Mapped[str] = mapped_column(String(255), nullable=False, default="", server_default="")
    situation_tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True, default=list)
    contrasts: Mapped[list[str] | None] = mapped_column(JSON, nullable=True, default=list)
    source_layers: Mapped[list[str] | None] = mapped_column(JSON, nullable=True, default=list)
    content_key: Mapped[str | None] = mapped_column(
        String(255), nullable=True, unique=True, index=True
    )

    unit: Mapped[Unit | None] = relationship(back_populates="lexicon_items")
