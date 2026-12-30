"""SQL statements used by the startup content-pack upsert."""

UNIT_UPSERT_SQL = """
INSERT INTO units (order_idx, slug, cefr_level, title, grammar_topic, grammar_micro_note,
                   story_text, story_translation, sparring_prompt_seed)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(slug) DO UPDATE SET
    cefr_level = excluded.cefr_level,
    title = excluded.title,
    grammar_topic = excluded.grammar_topic,
    grammar_micro_note = excluded.grammar_micro_note,
    story_text = excluded.story_text,
    story_translation = excluded.story_translation,
    sparring_prompt_seed = excluded.sparring_prompt_seed
"""

ITEM_UPSERT_SQL = """
INSERT INTO lexicon_items (unit_id, headword, pos, cefr_level, freq_rank, ipa, chunk_en, chunk_ru,
                           cloze_sentence_en, cloze_target, sentence_ru, usage_tip_ru, source,
                           register, slot_pattern, situation_tags, contrasts, source_layers, content_key)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(content_key) DO UPDATE SET
    unit_id = excluded.unit_id,
    headword = excluded.headword,
    pos = excluded.pos,
    cefr_level = excluded.cefr_level,
    freq_rank = excluded.freq_rank,
    ipa = excluded.ipa,
    chunk_en = excluded.chunk_en,
    chunk_ru = excluded.chunk_ru,
    cloze_sentence_en = excluded.cloze_sentence_en,
    cloze_target = excluded.cloze_target,
    sentence_ru = excluded.sentence_ru,
    usage_tip_ru = excluded.usage_tip_ru,
    source = excluded.source,
    register = excluded.register,
    slot_pattern = excluded.slot_pattern,
    situation_tags = excluded.situation_tags,
    contrasts = excluded.contrasts,
    source_layers = excluded.source_layers
"""
