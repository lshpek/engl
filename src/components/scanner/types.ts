import { ScanBarcode, UserCheck, Utensils, Package } from 'lucide-react-native';
import { LoggedFoodEntry, MealType, UserProfile } from '../../types';
import { ParsedFoodDraft } from '../../utils/geminiNutrition';

export type ScannerMode = 'food' | 'barcode' | 'fridge' | 'form';
export type TimerSeconds = 0 | 3 | 5 | 10;

export interface FullScreenScannerModalProps {
  visible: boolean;
  selectedDate: string;
  activeProfile: UserProfile;
  targets: { kcal: number; protein: number; fats: number; carbs: number };
  onClose: () => void;
  onAddEntries: (entries: LoggedFoodEntry[], saveToCustomFoods?: boolean) => void;
  onSaveProgressPhoto?: (photoUri: string, note: string, poseId?: string, poseLabel?: string) => void;
}

export interface CapturedPhoto {
  uri: string;
  base64: string;
  mimeType: string;
}

export interface ReviewItem extends ParsedFoodDraft {
  baseGrams: number;
  baseKcal: number;
  baseProtein: number;
  baseFats: number;
  baseCarbs: number;
}

export interface ScanHistoryRecord {
  id: string;
  mode: ScannerMode;
  timeLabel: string;
  durationSec?: string;
  photoUri?: string | null;
  title: string;
  subtitle: string;
  modelUsed?: string;
}

export const MARBLE_BG = '#000000';
export const MARBLE_CARD = '#141416';
export const MARBLE_TEXT = '#F5F5F7';
export const SCAN_HISTORY_STORAGE_KEY = 'moya_ai_scan_history_v1';

export const MEAL_OPTIONS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Завтрак' },
  { id: 'lunch', label: 'Обед' },
  { id: 'dinner', label: 'Ужин' },
  { id: 'snack', label: 'Перекус' },
];

export const SCANNER_MODES: {
  id: ScannerMode;
  label: string;
  hint: string;
  analyzingTitle: string;
}[] = [
  { id: 'food', label: 'Блюдо', hint: 'Блюдо целиком в рамке', analyzingTitle: 'Анализирую блюдо' },
  { id: 'barcode', label: 'Штрихкод', hint: 'Наведи на штрихкод', analyzingTitle: 'Ищу товар по коду' },
  { id: 'fridge', label: 'Холодильник', hint: 'Покажи полки целиком', analyzingTitle: 'Подбираю рецепты' },
  { id: 'form', label: 'Форма', hint: '', analyzingTitle: 'Сохраняю фото формы' },
];

export const HUMAN_STAGES_BY_MODE: Record<ScannerMode, string[]> = {
  food: [
    'Подготавливаю кадр',
    'Определяю блюда и порции',
    'Считаю примерное КБЖУ',
    'Проверяю итог перед сохранением',
  ],
  barcode: [
    'Считываю штрихкод',
    'Ищу товар в базе Open Food Facts',
    'Рассчитываю КБЖУ на порцию',
    'Готовлю карточку продукта',
  ],
  fridge: [
    'Подготавливаю кадр холодильника',
    'Распознаю доступные продукты',
    'Подбираю рецепты под остаток КБЖУ',
    'Считаю граммовки и время готовки',
  ],
  form: [
    'Подготавливаю снимок формы',
    'Сохраняю локально в профиль',
  ],
};

export const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;

export const toReviewItems = (drafts: ParsedFoodDraft[]): ReviewItem[] =>
  drafts.map((d) => ({
    ...d,
    baseGrams: Math.max(1, d.grams || 100),
    baseKcal: d.kcal || 0,
    baseProtein: d.protein || 0,
    baseFats: d.fats || 0,
    baseCarbs: d.carbs || 0,
  }));

export const OFFLINE_SCAN_QUEUE_KEY = 'moya_offline_scan_queue_v1';
export interface OfflineQueuedScan {
  id: string;
  mode: ScannerMode;
  photo: CapturedPhoto;
  savedAt: string;
}

