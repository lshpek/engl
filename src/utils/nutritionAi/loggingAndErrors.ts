import { MealType } from '../../types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AiLogEntry, ApiProviderType, GeminiModelId, HttpErrorKind } from '../ai/types';

const AI_LOG_STORAGE = 'moya_ai_log_v1';
export const LAST_FAST_GEMINI_STORAGE = 'moya_last_fast_gemini_model_v1';
export const LAST_FAST_OR_STORAGE = 'moya_last_fast_or_model_v1';

const AI_LOG_MAX = 100;
let aiLogMemory: AiLogEntry[] | null = null;

export function sanitizeLogError(raw?: string): string | undefined {
  if (!raw) return undefined;
  return String(raw)
    .replace(/AIza[0-9A-Za-z_\-]{10,}/g, '***')
    .replace(/sk-or-v1-[0-9A-Za-z]{10,}/g, '***')
    .replace(/sk-[0-9A-Za-z_\-]{16,}/g, '***')
    .replace(/key=[^&\s]+/gi, 'key=***')
    .replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/gi, '[image]')
    .slice(0, 180);
}

export async function appendAiLog(entry: AiLogEntry): Promise<void> {
  try {
    const clean: AiLogEntry = {
      ...entry,
      error: sanitizeLogError(entry.error),
    };
    if (!aiLogMemory) {
      const raw = await AsyncStorage.getItem(AI_LOG_STORAGE);
      const parsed = raw ? JSON.parse(raw) : [];
      aiLogMemory = Array.isArray(parsed) ? parsed : [];
    }
    aiLogMemory = [clean, ...aiLogMemory].slice(0, AI_LOG_MAX);
    await AsyncStorage.setItem(AI_LOG_STORAGE, JSON.stringify(aiLogMemory));
  } catch {}
}

export async function loadAiLogs(): Promise<AiLogEntry[]> {
  try {
    if (aiLogMemory) return [...aiLogMemory];
    const raw = await AsyncStorage.getItem(AI_LOG_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    aiLogMemory = Array.isArray(parsed) ? parsed : [];
    return [...aiLogMemory];
  } catch {
    return [];
  }
}

export async function clearAiLogs(): Promise<void> {
  aiLogMemory = [];
  try {
    await AsyncStorage.removeItem(AI_LOG_STORAGE);
  } catch {}
}

export function isExplicitGeoMessage(msg: string): boolean {
  const low = String(msg || '').toLowerCase();
  return (
    low.includes('user location') ||
    low.includes('location is not supported') ||
    low.includes('not available in your country') ||
    low.includes('country') ||
    low.includes('location')
  );
}

export function isExplicitKeyErrorMessage(msg: string): boolean {
  const low = String(msg || '').toLowerCase();
  return (
    low.includes('api key not valid') ||
    low.includes('invalid api key') ||
    low.includes('api_key_invalid') ||
    low.includes('invalid x-api-key') ||
    low.includes('no auth credentials') ||
    low.includes('unauthorized') ||
    low.includes('неверный ключ')
  );
}

export function isOpenRouterDailyLimit(status: number, msg: string): boolean {
  const low = String(msg || '').toLowerCase();
  if (status === 402) return true;
  if (status === 429) {
    return (
      low.includes('free-models-per-day') ||
      low.includes('per day') ||
      low.includes('daily') ||
      low.includes('add 10 credits') ||
      low.includes('limit exceeded for today')
    );
  }
  return false;
}

/**
 * Classifies HTTP errors strictly by HTTP status code FIRST, before inspecting message text.
 */
export function classifyHttpError(
  status: number,
  msg: string,
  provider: ApiProviderType
): HttpErrorKind {
  if (status === 404) {
    return 'model_not_found';
  }
  if (status === 401) {
    return 'auth_key';
  }
  if (status === 403) {
    if (isExplicitGeoMessage(msg)) return 'geo_blocked';
    return 'auth_key';
  }
  if (status === 400) {
    if (isExplicitGeoMessage(msg)) return 'geo_blocked';
    if (isExplicitKeyErrorMessage(msg)) return 'auth_key';
    return 'bad_request';
  }
  if (status === 402) {
    return provider === 'openrouter' ? 'daily_limit' : 'bad_request';
  }
  if (status === 429) {
    if (provider === 'openrouter' && isOpenRouterDailyLimit(status, msg)) {
      return 'daily_limit';
    }
    return 'rate_limit';
  }
  if (status >= 500) {
    return 'server_error';
  }
  return 'unknown';
}

export function humanizeAiError(raw: string): string {
  const s = sanitizeLogError(String(raw || '').trim()) || '';
  const low = s.toLowerCase();
  if (!s) return 'Нет ответа от AI. Попробуй ещё раз.';
  if (low.includes('отменено') || low.includes('отменён')) return 'Запрос отменён.';

  if (
    s.startsWith('Вставь ') ||
    s.startsWith('В кадре') ||
    s.startsWith('На видео') ||
    s.startsWith('На фото') ||
    s.startsWith('Штрихкод') ||
    s.startsWith('Не удалось прочитать') ||
    s.startsWith('Не удалось распознать') ||
    s.startsWith('Достигнут дневной лимит') ||
    s.startsWith('Превышен общий лимит') ||
    s.startsWith('HTTP ')
  ) {
    return s;
  }

  const codeMatch = s.match(/\bHTTP\s*(\d{3})\b/i);
  const code = codeMatch ? Number(codeMatch[1]) : 0;

  if (code === 404) {
    return `HTTP 404 (модель недоступна): ${s}`;
  }
  if (code === 400) {
    if (isExplicitGeoMessage(s)) {
      return `HTTP 400 (ограничение региона): ${s}. Включи VPN или используй OpenRouter.`;
    }
    if (isExplicitKeyErrorMessage(s)) {
      return `Неверный API-ключ (HTTP 400): ${s}`;
    }
    return `HTTP 400 (ошибка запроса): ${s}`;
  }
  if (code === 401 || isExplicitKeyErrorMessage(s)) {
    return `Неверный API-ключ (${code ? `HTTP ${code}` : 'авторизация'}): ${s}`;
  }
  if (code === 403) {
    if (isExplicitGeoMessage(s)) {
      return `HTTP 403 (регион не поддерживается): ${s}. Включи VPN или используй OpenRouter.`;
    }
    return `Нет доступа к ключу/проекту (HTTP 403): ${s}`;
  }
  if (code === 402 || (code === 429 && isOpenRouterDailyLimit(code, s))) {
    return `Достигнут дневной лимит бесплатных запросов OpenRouter (HTTP ${code}): ${s}`;
  }
  if (code === 429 || low.includes('quota') || low.includes('rate limit') || low.includes('resource_exhausted')) {
    return `Лимит запросов (HTTP 429): ${s}`;
  }
  if ((code >= 500 && code < 600) || low.includes('overloaded') || low.includes('unavailable')) {
    return `Сервер нейросети перегружен (HTTP ${code || 503}): ${s}`;
  }
  if (low.includes('обрезан') || low.includes('max_tokens') || low.includes('finish_reason: length')) {
    return `Ответ нейросети был обрезан (${s}). Повтори запрос.`;
  }
  if (low.includes('abort') || low.includes('timeout') || low.includes('превышено время') || low.includes('таймаут')) {
    return `Таймаут ожидания ответа: ${s}`;
  }
  if (low.includes('failed to fetch') || low.includes('network request failed') || low.includes('networkerror')) {
    return `Сетевая ошибка (${s}) — проверь интернет или VPN.`;
  }
  if (low.includes('safety') || low.includes('prohibited') || low.includes('recitation')) {
    return `Фильтр нейросети отклонил ответ: ${s}`;
  }
  if (low.includes('пустой ответ') || low.includes('empty')) {
    return `Модель вернула пустой ответ (${s}). Повтори запрос.`;
  }
  return `Ошибка AI: ${s}`;
}


export function makeDraftId(idx: number): string {
  return `ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeMeal(raw: unknown, fallback: MealType): MealType {
  if (typeof raw !== 'string') return fallback;
  const s = raw.toLowerCase().trim();
  if (s === 'breakfast' || s.includes('завтрак')) return 'breakfast';
  if (s === 'lunch' || s.includes('обед')) return 'lunch';
  if (s === 'dinner' || s.includes('ужин')) return 'dinner';
  if (s === 'snack' || s.includes('перекус')) return 'snack';
  return fallback;
}

export function safeNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, val);
  if (typeof val === 'string') {
    const n = Number(val.replace(',', '.').replace(/[^0-9.\-]/g, ''));
    if (Number.isFinite(n)) return Math.max(0, n);
  }
  return fallback;
}

export function extractJsonObject(raw: string): any | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      try {
        return { items: JSON.parse(cleaned.slice(arrStart, arrEnd + 1)) };
      } catch {
        return null;
      }
    }
    return null;
  }
}

// Fast-path model health cache: avoids wasting 5-15s retrying 404/429 models on every request
export const modelCooldownUntil = new Map<string, number>();
let lastFastGeminiModel: Exclude<GeminiModelId, 'auto'> | null = null;
let geminiGeoBlockedUntil = 0;

export function getLastFastGeminiModel(): Exclude<GeminiModelId, 'auto'> | null {
  return lastFastGeminiModel;
}
export function setLastFastGeminiModel(m: Exclude<GeminiModelId, 'auto'> | null): void {
  lastFastGeminiModel = m;
}
export function getGeminiGeoBlockedUntil(): number {
  return geminiGeoBlockedUntil;
}
export function setGeminiGeoBlockedUntil(ts: number): void {
  geminiGeoBlockedUntil = ts;
}

export function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

export function markModelCooldown(model: string, status: number) {
  const ms = status === 404 ? 30 * 60_000 : status === 429 ? 3 * 60_000 : 90_000;
  modelCooldownUntil.set(model, Date.now() + ms);
  if (lastFastGeminiModel === model) lastFastGeminiModel = null;
}

