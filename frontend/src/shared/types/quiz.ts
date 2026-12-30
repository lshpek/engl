import type { FSRSReviewResponse } from "./mvp";

export type QuizKind = "choice_meaning" | "choice_context" | "choice_translation" | "typing_context";

export interface QuizQuestion {
  card_id: number;
  lexicon_item_id: number;
  kind: QuizKind;
  prompt: string;
  prompt_ru?: string;
  options: string[];
  hint: string;
  cefr_level: string;
  pos: string;
  audio_path: string | null;
  audio_text: string;
  is_retry: boolean;
}

export interface QuizSessionResponse {
  total_due: number;
  questions: QuizQuestion[];
}

export interface QuizAnswerRequest {
  card_id: number;
  kind: QuizKind;
  answer: string;
  review_duration_ms: number;
  is_retry: boolean;
}

export interface QuizAnswerResponse {
  correct: boolean;
  correct_answer: string;
  headword: string;
  chunk_en: string;
  chunk_ru: string;
  sentence_ru: string;
  usage_tip_ru: string;
  ipa: string;
  audio_path: string | null;
  review: FSRSReviewResponse;
  retry_question: QuizQuestion | null;
}
