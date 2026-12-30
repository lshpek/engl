export type VocabStatus = "new" | "learning" | "passive" | "active";

export interface VaultLexiconRow {
  lexicon_item_id: number;
  headword: string;
  pos: string;
  cefr_level: string;
  ipa: string;
  chunk_en: string;
  chunk_ru: string;
  audio_path: string | null;
  source: string;
  status: VocabStatus;
  stability: number | null;
  active_uses_count: number;
  lapses_count: number;
  is_leech: boolean;
}

export interface VaultLexiconResponse {
  total: number;
  items: VaultLexiconRow[];
}

export interface VaultGapRow {
  id: number;
  original_attempt: string;
  corrected_chunk_en: string;
  explanation_ru: string;
  error_category: string;
  promoted_to_card_id: number | null;
  created_at: string;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface ForecastDay {
  date: string;
  due_count: number;
}

export interface VaultOverviewResponse {
  cefr_level: string;
  total_lexicon: number;
  passive_count: number;
  active_count: number;
  stable_21d_count?: number;
  stable_90d_count?: number;
  passive_to_active_pct?: number;
  estimated_wpm?: number | null;
  avg_pron_score?: number | null;
  error_density_per_100_words?: number;
  interday_reviews_count: number;
  optimizer_required_reviews: number;
  optimizer_ready: boolean;
  has_custom_weights: boolean;
  top_error_categories: CategoryCount[];
  recent_gaps: VaultGapRow[];
  forecast_7d: ForecastDay[];
}

export interface FSRSOptimizeResponse {
  optimized: boolean;
  interday_reviews_count: number;
  required_reviews: number;
  cards_rescheduled: number;
  detail: string;
  weights: number[];
}
