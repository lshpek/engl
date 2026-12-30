export interface UnitSummaryOut {
  id: number;
  order_idx: number;
  cefr_level: string;
  slug: string;
  title: string;
  grammar_topic: string;
}

export interface FSRSEnrollResponse {
  card_id: number;
  lexicon_item_id: number;
  created: boolean;
}

export interface IntervalPreview {
  again: string;
  hard: string;
  good: string;
  easy: string;
}

export interface FSRSQueueCard {
  card_id: number;
  lexicon_item_id: number;
  state: number;
  stability: number | null;
  due: string;
  active_uses_count: number;
  production_ready?: boolean;
  is_leech?: boolean;
  lapses_count?: number;
  retention_target?: number;
  headword: string;
  pos: string;
  cefr_level: string;
  ipa: string;
  chunk_en: string;
  chunk_ru: string;
  cloze_sentence_en: string;
  cloze_target: string;
  sentence_ru: string;
  usage_tip_ru: string;
  audio_path: string | null;
  intervals: IntervalPreview;
}

export interface FSRSQueueResponse {
  total_due: number;
  cards: FSRSQueueCard[];
}

export interface FSRSReviewRequest {
  card_id: number;
  rating: 1 | 2 | 3 | 4;
  review_duration_ms: number;
}

export interface FSRSReviewResponse {
  card_id: number;
  new_state: number;
  new_due: string;
  stability: number | null;
  difficulty: number | null;
  remaining_due: number;
  fsrs_done_today: boolean;
}

export interface QuestTodayResponse {
  quest_date: string;
  unit_id: number | null;
  unit_title: string | null;
  cefr_level: string;
  fsrs_done: boolean;
  input_done: boolean;
  shadowing_done: boolean;
  sparring_done: boolean;
  is_mini_mode: boolean;
  due_cards_count: number;
  streak_days: number;
  passive_vocab_count: number;
  active_vocab_count: number;
}

export interface UnitLexiconOut {
  id: number;
  headword: string;
  pos: string;
  cefr_level: string;
  ipa: string;
  chunk_en: string;
  chunk_ru: string;
  cloze_sentence_en: string;
  cloze_target: string;
  sentence_ru: string;
  usage_tip_ru: string;
  audio_path: string | null;
}

export interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

export interface UnitDetailResponse {
  id: number;
  order_idx: number;
  cefr_level: string;
  slug: string;
  title: string;
  grammar_topic: string;
  grammar_micro_note: string;
  story_text: string;
  story_translation: string;
  story_audio_path: string | null;
  story_timestamps_json: WordTimestamp[] | null;
  lexicon_items: UnitLexiconOut[];
}

export interface CompleteInputResponse {
  unit_id: number;
  input_done: boolean;
}
