import type { UnitDetailResponse, WordTimestamp } from "../../shared/types/mvp";

export interface ShadowingItem {
  idx: number;
  textEn: string;
  textRu: string;
  chunkLabel: string;
  audioPath: string | null;
  timestamps: WordTimestamp[] | null;
}

export function buildUnitShadowingItems(unit: UnitDetailResponse): ShadowingItem[] {
  const items: ShadowingItem[] = [];

  unit.lexicon_items.forEach((lex, index) => {
    const fullSentence = lex.cloze_sentence_en
      .replace("___", lex.cloze_target)
      .replace(/\s+([,.;!?])/g, "$1").replace(/\s{2,}/g, " ")
      .trim();
    items.push({
      idx: index,
      textEn: fullSentence,
      textRu: lex.sentence_ru,
      chunkLabel: lex.chunk_en,
      audioPath: lex.audio_path,
      timestamps: null,
    });
  });

  if (items.length === 0) {
    items.push({
      idx: 0,
      textEn: unit.story_text,
      textRu: unit.story_translation,
      chunkLabel: unit.title,
      audioPath: unit.story_audio_path,
      timestamps: unit.story_timestamps_json,
    });
  }

  return items;
}
