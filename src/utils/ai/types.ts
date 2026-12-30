import { LoggedFoodEntry, MealType } from '../../types';

export type GeminiModelId =
  | 'auto'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-3.8-flash'
  | 'gemini-3.6-flash'
  | 'gemini-3.5-flash'
  | 'gemini-3-flash-preview'
  | 'gemini-3.5-flash-lite';

export const AUTO_MODEL_CASCADE: Exclude<GeminiModelId, 'auto'>[] = [
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
];

export type SmartReportRange = 3 | 7 | 30 | 'all';

export interface ParsedFoodDraft {
  id: string;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
  meal: MealType;
  confidence?: string;
  note?: string;
  selected: boolean;
}

export interface GeminiFoodAnalysisResult {
  items: ParsedFoodDraft[];
  summary: string;
  modelUsed: string;
}

export type DayComplianceStatus = 'ok' | 'under' | 'over' | 'unlogged';

export interface SmartReportDay {
  date: string;
  entries: LoggedFoodEntry[];
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
  kcalDelta: number;
  proteinDelta: number;
  status: DayComplianceStatus;
  lowProtein: boolean;
}

export interface SmartNutritionReport {
  range: SmartReportRange;
  rangeLabel: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  loggedDays: number;
  unloggedDays: number;
  okDays: number;
  underDays: number;
  overDays: number;
  lowProteinDays: number;
  disciplinePct: number;
  currentStreak: number;
  avgLogged: {
    kcal: number;
    protein: number;
    fats: number;
    carbs: number;
  };
  totalKcalDelta: number;
  days: SmartReportDay[];
  textReport: string;
}

export interface HandMeasurements {
  handLengthCm: string;
  palmWidthCm: string;
}

export type ApiProviderType = 'gemini' | 'openrouter';

export interface BackupApiKeyEntry {
  id: string;
  provider: ApiProviderType;
  key: string;
  label?: string;
}

export interface AiLogEntry {
  ts: string;
  fn: string;
  provider: ApiProviderType;
  model: string;
  status: number | string;
  ok: boolean;
  durationMs: number;
  finishReason?: string;
  error?: string;
}

export type HttpErrorKind =
  | 'model_not_found'
  | 'bad_request'
  | 'auth_key'
  | 'geo_blocked'
  | 'daily_limit'
  | 'rate_limit'
  | 'server_error'
  | 'unknown';
