export type ErrorCategory =
  | "tense"
  | "article"
  | "preposition"
  | "vocab"
  | "word_order"
  | "collocation"
  | "register";

export type FeedbackMode = "explicit" | "balanced" | "recast_debrief";

export interface TargetChunkChip {
  lexicon_item_id: number;
  chunk_en: string;
  chunk_ru: string;
  used: boolean;
}

export interface CriticalErrorOut {
  gap_id: number | null;
  original: string;
  natural_recast: string;
  rule_ru: string;
  error_category: ErrorCategory;
  promoted_to_card_id: number | null;
}

export interface SparringMessageOut {
  id: number;
  role: "user" | "assistant";
  content_text: string;
  audio_path: string | null;
  recast_text: string | null;
  critical_error: CriticalErrorOut | null;
  detected_target_ids: number[];
  created_at: string;
}

export interface SparringStartRequest {
  unit_id: number;
}

export interface SparringSessionResponse {
  session_id: number;
  unit_id: number;
  scenario_title: string;
  user_goal_ru: string;
  cefr_level: string;
  status: "active" | "completed";
  turn_count: number;
  max_turns: number;
  targets: TargetChunkChip[];
  messages: SparringMessageOut[];
  feedback_mode?: FeedbackMode;
  debrief?: CriticalErrorOut[];
  nudge_hint_en: string | null;
  sparring_done_today: boolean;
}

export interface PromoteGapResponse {
  gap_id: number;
  lexicon_item_id: number;
  card_id: number;
  chunk_en: string;
}
