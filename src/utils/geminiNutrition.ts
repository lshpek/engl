export {
  AUTO_MODEL_CASCADE,
} from './ai/types';
export type {
  GeminiModelId,
  SmartReportRange,
  ParsedFoodDraft,
  GeminiFoodAnalysisResult,
  DayComplianceStatus,
  SmartReportDay,
  SmartNutritionReport,
  HandMeasurements,
  ApiProviderType,
  BackupApiKeyEntry,
  AiLogEntry,
  HttpErrorKind,
} from './ai/types';

export {
  detectApiKeyProvider,
  maskApiKey,
  loadGeminiApiKey,
  saveGeminiApiKey,
  loadBackupApiKeys,
  saveBackupApiKeys,
  loadHandMeasurements,
  saveHandMeasurements,
  loadGeminiModel,
  saveGeminiModel,
  saveGeminiFoodPrompt,
} from '../storage/aiKeyStorage';

export { buildSmartNutritionReport } from './ai/nutritionReport';

export {
  loadAiLogs,
  clearAiLogs,
  isExplicitGeoMessage,
  isExplicitKeyErrorMessage,
  isOpenRouterDailyLimit,
  classifyHttpError,
  humanizeAiError,
} from './nutritionAi/loggingAndErrors';

export { AI_TIMEOUT_MS } from './nutritionAi/openRouterClient';
export type { AiTaskType } from './nutritionAi/openRouterClient';

export {
  DEFAULT_FOOD_PROMPT,
  CHAT_SHARE_PROMPT,
  inferMealByTime,
  loadGeminiFoodPrompt,
  loadGeminiCoachTone,
  saveGeminiCoachTone,
  testOpenRouterModels,
  testGeminiModels,
  testSingleBackupKeyModels,
  testSingleQuickAi,
  testGeminiConnection,
  testSingleBackupKey,
} from './nutritionAi/promptsAndTests';
export type { GeminiCoachTone, ModelPingResult } from './nutritionAi/promptsAndTests';

export { callGeminiWithFallback } from './nutritionAi/geminiClient';

export {
  analyzeFoodWithGemini,
  parseNutritionText,
  draftToLoggedEntry,
} from './nutritionAi/foodParser';

export {
  DEFAULT_FORM_CHECK_PROMPT,
  analyzePhysiqueFormWithGemini,
  analyzeFridgeWithGemini,
  analyzeBarcodeOrLabelWithGemini,
  askScannerFollowUpWithGemini,
  analyzeTechniqueVideoWithGemini,
} from './nutritionAi/visionAnalysis';
export type {
  FormZoneRating,
  FormCheckResult,
  TechniqueVideoResult,
  FridgeRecipe,
  FridgeAnalysisResult,
} from './nutritionAi/visionAnalysis';

export {
  suggestRemainingMealWithGemini,
  askGeminiExerciseProgressionAdvice,
  askGeminiWeeklyReview,
  evaluateExerciseSwapWithGemini,
  askNutritionChatWithGemini,
  askAiSleepCoach,
  prescribeExerciseDosageWithGemini,
  askAiFormForecastWithGemini,
} from './nutritionAi/coachingAi';
export type {
  RemainingMealOption,
  AiExerciseDosageResult,
  AiFormForecastResult,
} from './nutritionAi/coachingAi';
