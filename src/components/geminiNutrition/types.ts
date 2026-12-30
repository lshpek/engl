import { LoggedFoodEntry, MealType, UserProfile } from '../../types';
import { ParsedFoodDraft, SmartReportRange } from '../../utils/geminiNutrition';

export type GeminiModalTab = 'photo' | 'clipboard' | 'report';

export interface GeminiNutritionModalProps {
  visible: boolean;
  initialTab: GeminiModalTab;
  initialNote?: string;
  initialPhoto?: { uri: string; base64: string; mimeType: string } | null;
  onInitialPhotoConsumed?: () => void;
  selectedDate: string;
  activeProfile: UserProfile;
  targets: { kcal: number; protein: number; fats: number; carbs: number };
  onClose: () => void;
  onAddEntries: (entries: LoggedFoodEntry[], saveToCustomFoods?: boolean) => void;
  onSaveProgressPhoto?: (photoUri: string, note: string) => void;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  modelUsed?: string;
  drafts?: ParsedFoodDraft[];
  meal?: MealType;
  committed?: boolean;
  autoLogged?: boolean;
}

export const MEAL_LABEL_MAP: Record<MealType, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
};

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export const LEGACY_CHAT_STORAGE_PREFIX = 'moya_ai_chat_history_v1_';
export const CHAT_SESSIONS_STORAGE_PREFIX = 'moya_ai_chat_sessions_v1_';
export const ACTIVE_SESSION_STORAGE_PREFIX = 'moya_ai_active_session_v1_';
export const MAX_MESSAGES_PER_CHAT = 120;
export const MAX_CHARS_PER_CHAT = 60000;
export const MAX_SAVED_SESSIONS = 30;

export const isChatOverLimit = (msgs: ChatMessage[]): boolean => {
  if (msgs.length >= MAX_MESSAGES_PER_CHAT) return true;
  const totalChars = msgs.reduce((acc, m) => acc + (m.text?.length || 0), 0);
  return totalChars >= MAX_CHARS_PER_CHAT;
};

export const makeChatTitle = (msgs: ChatMessage[]): string => {
  const firstUser = msgs.find((m) => m.role === 'user' && m.text.trim());
  const raw = (firstUser?.text || 'Новый чат').replace(/\s+/g, ' ').trim();
  return raw.length > 42 ? `${raw.slice(0, 41)}…` : raw;
};

export const MEAL_OPTIONS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Завтрак' },
  { id: 'lunch', label: 'Обед' },
  { id: 'dinner', label: 'Ужин' },
  { id: 'snack', label: 'Перекус' },
];

export const QUICK_CHAT_PROMPTS = [
  'Чем добрать остаток белка сегодня без перебора жиров и калорий?',
  'Разбери мой рацион за сегодня: где просадки и что улучшить?',
  'Собери 3 быстрых варианта ужина под мой остаток КБЖУ (до 15 мин)',
  'Оцени питание и динамику веса за неделю: нужно ли менять калораж?',
];

export const REPORT_RANGES: { id: SmartReportRange; label: string }[] = [
  { id: 3, label: '3 дн' },
  { id: 7, label: '7 дн' },
  { id: 30, label: '30 дн' },
  { id: 'all', label: 'Всё' },
];

export const formatShortRu = (isoDate: string) => {
  const [, m, d] = isoDate.split('-');
  return `${d}.${m}`;
};

export const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;

