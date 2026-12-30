export type WordErrorType =
  | "None"
  | "Mispronunciation"
  | "Omission"
  | "Insertion"
  | "Monotone";

export interface PhonemeScore {
  phoneme: string;
  accuracy_score: number;
}

export interface WordPronunciationDetail {
  word: string;
  spoken_word: string | null;
  accuracy_score: number;
  error_type: WordErrorType;
  phonemes: PhonemeScore[];
}

export interface ShadowingEvaluateResponse {
  attempt_id: number;
  unit_id: number;
  sentence_idx: number;
  provider: "azure_f0" | "groq_jiwer";
  pron_score: number;
  accuracy_score: number;
  fluency_score: number;
  prosody_score: number | null;
  completeness_score: number;
  transcript: string;
  words: WordPronunciationDetail[];
  shadowing_done_today: boolean;
}

export interface ShadowingAttemptSummary {
  id: number;
  unit_id: number;
  sentence_idx: number;
  provider: string;
  pron_score: number;
  accuracy_score: number;
  fluency_score: number;
  prosody_score: number | null;
  completeness_score: number;
  created_at: string;
}
