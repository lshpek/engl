import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_MODEL_CASCADE, GeminiModelId } from '../ai/types';
import {
  LAST_FAST_GEMINI_STORAGE,
  LAST_FAST_OR_STORAGE,
  appendAiLog,
  classifyHttpError,
  humanizeAiError,
  isExplicitKeyErrorMessage,
  isOpenRouterDailyLimit,
  extractJsonObject,
  isModelCoolingDown,
  markModelCooldown,
  modelCooldownUntil,
  getLastFastGeminiModel,
  setLastFastGeminiModel,
} from './loggingAndErrors';

export type AiTaskType = 'food' | 'barcode' | 'fridge' | 'form' | 'video' | 'workout' | 'chat';

export const AI_TIMEOUT_MS = {
  test: 25_000,
  chat: 25_000,
  workout: 25_000,
  photo: 40_000,
  video: 60_000,
  total: 90_000,
  totalVideo: 130_000,
} as const;

export function resolvePerAttemptTimeout(task: AiTaskType | undefined, hasImage: boolean, explicit?: number): number {
  if (typeof explicit === 'number' && explicit > 0) return explicit;
  if (task === 'video') return AI_TIMEOUT_MS.video;
  if (hasImage || task === 'food' || task === 'barcode' || task === 'fridge' || task === 'form') {
    return AI_TIMEOUT_MS.photo;
  }
  return AI_TIMEOUT_MS.chat;
}

export const OPENROUTER_VISION_MODELS = [
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'openrouter/free',
];

export const OPENROUTER_TEXT_MODELS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
];

const OR_LIVE_CACHE_KEY = 'moya_or_live_models_v1';
let liveOrCache: { ts: number; vision: string[]; text: string[] } | null = null;
let lastFastOpenRouterModel: string | null = null;
let lastFastOrLoaded = false;
let lastFastGeminiLoaded = false;

export async function ensureLastFastGeminiLoaded(): Promise<Exclude<GeminiModelId, 'auto'> | null> {
  if (lastFastGeminiLoaded) return getLastFastGeminiModel();
  lastFastGeminiLoaded = true;
  try {
    const saved = await AsyncStorage.getItem(LAST_FAST_GEMINI_STORAGE);
    if (saved && AUTO_MODEL_CASCADE.includes(saved as Exclude<GeminiModelId, 'auto'>)) {
      setLastFastGeminiModel(saved as Exclude<GeminiModelId, 'auto'>);
    }
  } catch {}
  return getLastFastGeminiModel();
}

export function rememberFastGeminiModel(model: Exclude<GeminiModelId, 'auto'>): void {
  setLastFastGeminiModel(model);
  lastFastGeminiLoaded = true;
  AsyncStorage.setItem(LAST_FAST_GEMINI_STORAGE, model).catch(() => {});
}

export async function ensureLastFastOrLoaded(): Promise<string | null> {
  if (lastFastOrLoaded) return lastFastOpenRouterModel;
  lastFastOrLoaded = true;
  try {
    const saved = await AsyncStorage.getItem(LAST_FAST_OR_STORAGE);
    if (saved && saved.trim()) {
      lastFastOpenRouterModel = saved.trim();
    }
  } catch {}
  return lastFastOpenRouterModel;
}

export function rememberFastOrModel(model: string): void {
  if (!model) return;
  lastFastOpenRouterModel = model;
  lastFastOrLoaded = true;
  AsyncStorage.setItem(LAST_FAST_OR_STORAGE, model).catch(() => {});
}

/**
 * Dynamically discovers live :free OpenRouter models (cached 6h) so model rotations
 * on OpenRouter never break Vision (food/form/technique) or Chat.
 * Strictly separates models with image input_modalities for photo requests.
 */
export async function getLiveOpenRouterModelPool(isTextOnly: boolean): Promise<string[]> {
  await ensureLastFastOrLoaded();
  const baseDefaults = isTextOnly ? OPENROUTER_TEXT_MODELS : OPENROUTER_VISION_MODELS;
  const now = Date.now();
  const TTL = 6 * 3600_000;

  if (!liveOrCache) {
    try {
      const raw = await AsyncStorage.getItem(OR_LIVE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.ts === 'number' && Array.isArray(parsed.vision) && Array.isArray(parsed.text)) {
          liveOrCache = parsed;
        }
      }
    } catch {}
  }

  if (!liveOrCache || now - liveOrCache.ts > TTL) {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
      const resp = await fetch('https://openrouter.ai/api/v1/models', {
        method: 'GET',
        ...(ctrl ? { signal: ctrl.signal } : {}),
      });
      if (t) clearTimeout(t);
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        const list = Array.isArray(data?.data) ? data.data : [];
        const freeVision: string[] = [];
        const freeText: string[] = [];
        const SKIP_RE = /(content-safety|guard|shield|embed|whisper|tts|audio-only|lyria|moderation)/i;

        for (const m of list) {
          const id = String(m?.id || '').trim();
          if (!id || SKIP_RE.test(id)) continue;
          const pIn = Number(m?.pricing?.prompt);
          const pOut = Number(m?.pricing?.completion);
          const isFree = id.endsWith(':free') || (pIn === 0 && pOut === 0);
          if (!isFree) continue;
          const mods: string[] = Array.isArray(m?.architecture?.input_modalities)
            ? m.architecture.input_modalities.map((x: any) => String(x).toLowerCase())
            : [];
          if (mods.includes('image')) {
            freeVision.push(id);
          } else {
            freeText.push(id);
          }
        }

        if (freeVision.length > 0 || freeText.length > 0) {
          liveOrCache = {
            ts: now,
            vision: freeVision.slice(0, 12),
            text: [...freeText, ...freeVision].slice(0, 12),
          };
          AsyncStorage.setItem(OR_LIVE_CACHE_KEY, JSON.stringify(liveOrCache)).catch(() => {});
        }
      }
    } catch {}
  }

  const discovered = liveOrCache ? (isTextOnly ? liveOrCache.text : liveOrCache.vision) : [];
  const merged: string[] = [];
  const pushUnique = (id: string) => {
    if (id && !merged.includes(id)) merged.push(id);
  };

  if (lastFastOpenRouterModel) {
    // When images are present, never promote a text-only lastFast model
    const allowedFast = isTextOnly
      ? (baseDefaults.includes(lastFastOpenRouterModel) || discovered.includes(lastFastOpenRouterModel))
      : (OPENROUTER_VISION_MODELS.includes(lastFastOpenRouterModel) || (liveOrCache?.vision || []).includes(lastFastOpenRouterModel));
    if (allowedFast) pushUnique(lastFastOpenRouterModel);
  }
  baseDefaults.forEach(pushUnique);
  discovered.forEach(pushUnique);
  if (isTextOnly) pushUnique('openrouter/free');
  return merged;
}

export function parseRetryAfterMs(headerVal: string | null | undefined): number {
  if (!headerVal) return 0;
  const trimmed = String(headerVal).trim();
  const secs = Number(trimmed);
  if (Number.isFinite(secs) && secs > 0) {
    return Math.min(30 * 60_000, Math.round(secs * 1000));
  }
  const ts = Date.parse(trimmed);
  if (Number.isFinite(ts) && ts > Date.now()) {
    return Math.min(30 * 60_000, ts - Date.now());
  }
  return 0;
}

export function describeGeminiEmptyReason(json: any, candidate: any, partsArr: any[]): string {
  const blockReason = json?.promptFeedback?.blockReason;
  if (blockReason) return `promptFeedback=${blockReason}`;
  if (!candidate) return 'нет candidates в ответе';
  const fr = candidate?.finishReason ? `finishReason=${candidate.finishReason}` : '';
  const thoughtCount = Array.isArray(partsArr) ? partsArr.filter((p: any) => !!p?.thought).length : 0;
  if (thoughtCount > 0) {
    return `только thought-блоки (${thoughtCount})${fr ? ', ' + fr : ''}`;
  }
  if (!Array.isArray(partsArr) || partsArr.length === 0) {
    return `пустой parts[]${fr ? ' (' + fr + ')' : ''}`;
  }
  return fr ? `пустой текст (${fr})` : 'пустой текст без причины';
}

export function describeOpenRouterEmptyReason(json: any, choice: any, msgObj: any): string {
  if (!choice) return 'нет choices в ответе';
  const fr = choice?.finish_reason ? `finish_reason=${choice.finish_reason}` : '';
  const hasReasoning = Boolean(msgObj?.reasoning || msgObj?.reasoning_content);
  if (hasReasoning) return `контент пуст, только reasoning${fr ? ' (' + fr + ')' : ''}`;
  return fr ? `пустой content (${fr})` : 'пустой content без причины';
}

export async function callSingleOpenRouterModel(params: {
  apiKey: string;
  model: string;
  content: Array<Record<string, unknown>>;
  jsonMode?: boolean;
  timeoutMs: number;
  signal?: AbortSignal;
  fnName?: string;
}): Promise<{ text: string; modelUsed: string }> {
  const { apiKey, model, content, jsonMode, timeoutMs, signal } = params;
  const shortName = model.replace(':free', '');
  const t0 = Date.now();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tHandle = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  const onAbort = () => ctrl?.abort();
  if (signal && ctrl) {
    if (signal.aborted) {
      if (tHandle) clearTimeout(tHandle);
      throw new Error('Запрос отменён.');
    }
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const body: Record<string, unknown> = {
      model,
      messages: [{ role: 'user', content }],
      temperature: jsonMode ? 0.15 : 0.3,
      max_tokens: 8192,
      reasoning: { effort: 'low' },
    };

    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
        'HTTP-Referer': 'https://omega-fitness.app',
        'X-Title': 'OMEGA Fitness App',
      },
      body: JSON.stringify(body),
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });

    const durationMs = Math.max(1, Date.now() - t0);
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = json?.error?.message || `HTTP ${resp.status}`;
      const kind = classifyHttpError(resp.status, msg, 'openrouter');
      void appendAiLog({
        ts: new Date().toISOString(),
        fn: params.fnName || 'openrouter',
        provider: 'openrouter',
        model: shortName,
        status: resp.status,
        ok: false,
        durationMs,
        error: msg,
      });

      if (kind === 'auth_key') {
        const authErr: any = new Error(`HTTP ${resp.status}: ${msg}`);
        authErr.fatalAuth = true;
        throw authErr;
      }
      if (kind === 'daily_limit') {
        const limErr: any = new Error(`Достигнут дневной лимит бесплатных запросов OpenRouter (HTTP ${resp.status}): ${msg}`);
        limErr.fatalDailyLimit = true;
        throw limErr;
      }
      if (kind === 'model_not_found' || kind === 'rate_limit' || kind === 'server_error') {
        const retryMs = parseRetryAfterMs(resp.headers?.get?.('retry-after'));
        if (retryMs > 0) {
          modelCooldownUntil.set(model, Date.now() + retryMs);
        } else {
          markModelCooldown(model, resp.status);
        }
      }
      const err: any = new Error(`${shortName} (HTTP ${resp.status}): ${msg}`);
      err.httpStatus = resp.status;
      err.errorKind = kind;
      throw err;
    }

    const choice = json?.choices?.[0];
    const finishReason = String(choice?.finish_reason || '').toLowerCase();
    if (finishReason === 'length') {
      void appendAiLog({
        ts: new Date().toISOString(),
        fn: params.fnName || 'openrouter',
        provider: 'openrouter',
        model: shortName,
        status: resp.status,
        ok: false,
        durationMs,
        finishReason,
        error: 'truncated (finish_reason: length)',
      });
      throw new Error(`${shortName}: ответ обрезан (finish_reason: length)`);
    }
    if (finishReason === 'content_filter') {
      void appendAiLog({
        ts: new Date().toISOString(),
        fn: params.fnName || 'openrouter',
        provider: 'openrouter',
        model: shortName,
        status: resp.status,
        ok: false,
        durationMs,
        finishReason,
        error: 'content_filter',
      });
      throw new Error(`${shortName}: safety / content_filter`);
    }

    const msgObj = choice?.message || {};
    let text = '';
    if (typeof msgObj.content === 'string') {
      text = msgObj.content.trim();
    } else if (Array.isArray(msgObj.content)) {
      text = msgObj.content
        .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
        .join('\n')
        .trim();
    }
    if (!text) {
      const reasoningTxt = String(msgObj.reasoning || msgObj.reasoning_content || '').trim();
      if (reasoningTxt && (!jsonMode || extractJsonObject(reasoningTxt))) {
        text = reasoningTxt;
      }
    }

    if (!text) {
      const emptyReason = describeOpenRouterEmptyReason(json, choice, msgObj);
      markModelCooldown(model, 503);
      void appendAiLog({
        ts: new Date().toISOString(),
        fn: params.fnName || 'openrouter',
        provider: 'openrouter',
        model: shortName,
        status: resp.status,
        ok: false,
        durationMs,
        finishReason: finishReason || undefined,
        error: `empty: ${emptyReason}`,
      });
      throw new Error(`${shortName}: пустой ответ (${emptyReason})`);
    }

    if (jsonMode && !extractJsonObject(text)) {
      void appendAiLog({
        ts: new Date().toISOString(),
        fn: params.fnName || 'openrouter',
        provider: 'openrouter',
        model: shortName,
        status: resp.status,
        ok: false,
        durationMs,
        finishReason: finishReason || undefined,
        error: 'invalid JSON',
      });
      throw new Error(`${shortName}: некорректный JSON`);
    }

    rememberFastOrModel(model);
    const resolvedModel = String(json?.model || model).replace(':free', '');
    void appendAiLog({
      ts: new Date().toISOString(),
      fn: params.fnName || 'openrouter',
      provider: 'openrouter',
      model: resolvedModel,
      status: resp.status,
      ok: true,
      durationMs,
      finishReason: finishReason || undefined,
    });
    return { text, modelUsed: `OR · ${resolvedModel}` };
  } catch (err: any) {
    if (signal?.aborted) {
      throw new Error('Запрос отменён.');
    }
    const isAbort = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('abort');
    if (isAbort) {
      const durationMs = Math.max(1, Date.now() - t0);
      void appendAiLog({
        ts: new Date().toISOString(),
        fn: params.fnName || 'openrouter',
        provider: 'openrouter',
        model: shortName,
        status: 'TIMEOUT',
        ok: false,
        durationMs,
        error: `timeout ${Math.round(timeoutMs / 1000)}s`,
      });
      throw new Error(`${shortName}: превышено время ожидания (${Math.round(timeoutMs / 1000)} с)`);
    }
    throw err;
  } finally {
    if (tHandle) clearTimeout(tHandle);
    if (signal && ctrl) signal.removeEventListener('abort', onAbort);
  }
}

export async function callOpenRouterVision(params: {
  apiKey: string;
  parts: Array<Record<string, unknown>>;
  task?: AiTaskType;
  jsonMode?: boolean;
  timeoutMs?: number;
  deadlineMs?: number;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  fnName?: string;
}): Promise<{ text: string; modelUsed: string; geminiFallbackReason?: string }> {
  const content: Array<Record<string, unknown>> = [];
  for (const p of params.parts) {
    if (typeof p.text === 'string' && p.text.trim()) {
      content.push({ type: 'text', text: p.text });
    } else if (p.inline_data && typeof (p.inline_data as any).data === 'string') {
      const idata = p.inline_data as any;
      content.push({
        type: 'image_url',
        image_url: {
          url: `data:${idata.mime_type || 'image/jpeg'};base64,${idata.data}`,
        },
      });
    }
  }

  const hasImage = content.some((c) => c.type === 'image_url');
  const isTextOnly = !hasImage;
  const fullPool = await getLiveOpenRouterModelPool(isTextOnly);
  // For images, strictly exclude openrouter/free if concrete vision models are available,
  // and keep ONLY models from the vision pool.
  const visionSafePool = hasImage
    ? fullPool.filter((m) => OPENROUTER_VISION_MODELS.includes(m) || (liveOrCache?.vision || []).includes(m))
    : fullPool;
  const poolToUse = visionSafePool.length > 0 ? visionSafePool : fullPool;
  const healthy = poolToUse.filter((m) => !isModelCoolingDown(m));
  // Sequential execution: 1 model at a time, max 3 attempts.
  const queue = (healthy.length > 0 ? healthy : poolToUse).slice(0, 3);
  const perTimeout = resolvePerAttemptTimeout(params.task, hasImage, params.timeoutMs);

  let lastErr = 'OpenRouter не ответил';

  for (let i = 0; i < queue.length; i++) {
    if (params.signal?.aborted) throw new Error('Запрос отменён.');
    const remaining = params.deadlineMs ? params.deadlineMs - Date.now() : perTimeout;
    if (params.deadlineMs && remaining <= 800) {
      throw new Error('Превышен общий лимит ожидания (90 с).');
    }
    const hasMoreOr = i < queue.length - 1;
    const reserveOr = hasMoreOr && params.deadlineMs ? Math.min(15_000, Math.floor(remaining * 0.35)) : 0;
    const attemptTimeout = params.deadlineMs
      ? Math.max(Math.min(remaining, 12_000), Math.min(perTimeout, remaining - reserveOr))
      : perTimeout;
    const model = queue[i];
    const shortName = model.replace(':free', '');
    params.onProgress?.(`OpenRouter (${i + 1}/${queue.length}): ${shortName}…`);

    try {
      const res = await callSingleOpenRouterModel({
        apiKey: params.apiKey,
        model,
        content,
        jsonMode: params.jsonMode,
        timeoutMs: attemptTimeout,
        signal: params.signal,
        fnName: params.fnName,
      });
      params.onProgress?.(`Ответ получен от ${res.modelUsed} — разбираю данные…`);
      return res;
    } catch (err: any) {
      if (params.signal?.aborted) throw new Error('Запрос отменён.');
      if (err?.fatalAuth || err?.fatalDailyLimit) throw err;
      lastErr = err?.message || lastErr;
    }
  }

  throw new Error(lastErr);
}


