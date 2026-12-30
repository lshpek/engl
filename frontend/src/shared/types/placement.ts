export type PlacementLevel = "A0" | "A1" | "A2" | "B1" | "B2";

export interface PlacementQuestion {
  id: string;
  level: PlacementLevel;
  skill: string;
  prompt_ru: string;
  prompt_en: string;
  options: string[];
}

export interface PlacementQuestionsResponse {
  total: number;
  questions: PlacementQuestion[];
}

export interface PlacementAnswer {
  question_id: string;
  selected_index: number;
}

export interface PlacementLevelScore {
  level: PlacementLevel;
  correct: number;
  total: number;
}

export interface PlacementResult {
  recommended_level: PlacementLevel;
  score: number;
  total: number;
  accuracy_pct: number;
  summary_ru: string;
  breakdown: PlacementLevelScore[];
  applied: boolean;
}
