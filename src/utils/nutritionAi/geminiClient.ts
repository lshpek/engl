import { MealType } from '../../types';
import {
  AUTO_MODEL_CASCADE,
  BackupApiKeyEntry,
  GeminiModelId,
} from '../ai/types';
import {
  detectApiKeyProvider,
  loadBackupApiKeys,
  loadGeminiApiKey,
  loadGeminiModel,
} from '../../storage/aiKeyStorage';
import {
  appendAiLog,
  classifyHttpError,
  humanizeAiError,
  isExplicitGeoMessage,
  isExplicitKeyErrorMessage,
  makeDraftId,
  normalizeMeal,
  safeNum,
  extractJsonObject,
  isModelCoolingDown,
  markModelCooldown,
  modelCooldownUntil,
} from './loggingAndErrors';
export { makeDraftId, normalizeMeal, safeNum, extractJsonObject, isModelCoolingDown, markModelCooldown };
import {
  AI_TIMEOUT_MS,
  AiTaskType,
  callOpenRouterVision,
  describeGeminiEmptyReason,
  ensureLastFastGeminiLoaded,
  parseRetryAfterMs,
  rememberFastGeminiModel,
  resolvePerAttemptTimeout,
} from './openRouterClient';

export async function callGeminiWithFallback(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  task?: AiTaskType;
  parts: Array<Record<string, unknown>>;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
  timeoutMs?: number;
  totalTimeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  fnName?: string;
}): Promise<{ text: string; modelUsed: string; geminiFallbackReason?: string }> {
  const primaryKey = params.apiKey.trim();
  const backups = await loadBackupApiKeys();

  const geminiKeys: string[] = [];
  const openRouterKeys: string[] = [];

  if (primaryKey) {
    if (detectApiKeyProvider(primaryKey) === 'openrouter') openRouterKeys.push(primaryKey);
    else geminiKeys.push(primaryKey);
  }
  for (const b of backups) {
    const k = b.key.trim();
    if (!k) continue;
    if (b.provider === 'openrouter' || detectApiKeyProvider(k) === 'openrouter') {
      if (!openRouterKeys.includes(k)) openRouterKeys.push(k);
    } else {
      if (!geminiKeys.includes(k)) geminiKeys.push(k);
    }
  }

  if (geminiKeys.length === 0 && openRouterKeys.length === 0) {
    throw new Error('Вставь бесплатный API-ключ (Gemini или OpenRouter) в «Профиль → Настройки AI».');
  }

  const hasImage = params.parts.some((p) => !!(p as any)?.inline_data);
  const perAttemptTimeout = resolvePerAttemptTimeout(params.task, hasImage, params.timeoutMs);
  const totalBudget =
    params.totalTimeoutMs ?? (params.task === 'video' ? AI_TIMEOUT_MS.totalVideo : AI_TIMEOUT_MS.total);
  const deadlineMs = Date.now() + totalBudget;

  const rememberedGemini = await ensureLastFastGeminiLoaded();
  const pref: GeminiModelId = params.preferredModel || 'auto';
  const autoSeed: Exclude<GeminiModelId, 'auto'>[] = [];
  const pushM = (m: Exclude<GeminiModelId, 'auto'> | null) => {
    if (m && !autoSeed.includes(m)) autoSeed.push(m);
  };
  const isHighAccuracyVision =
    hasImage ||
    params.task === 'food' ||
    params.task === 'form' ||
    params.task === 'video' ||
    params.task === 'fridge' ||
    params.task === 'barcode';
  const isTopTierModel = (m: Exclude<GeminiModelId, 'auto'> | null) =>
    !!m &&
    (m.startsWith('gemini-4-') || m === 'gemini-3.8-flash' || m === 'gemini-3.6-flash');

  if (pref === 'auto') {
    if (isHighAccuracyVision) {
      // For food/form/video, always prioritize top-tier models (Hydrogen -> Neon -> Carbon -> 3.8 -> 3.6)
      if (isTopTierModel(rememberedGemini)) pushM(rememberedGemini);
      AUTO_MODEL_CASCADE.forEach(pushM);
    } else {
      pushM(rememberedGemini);
      AUTO_MODEL_CASCADE.forEach(pushM);
    }
  } else {
    pushM(pref);
    if (isTopTierModel(rememberedGemini) || !isHighAccuracyVision) {
      pushM(rememberedGemini);
    }
    AUTO_MODEL_CASCADE.forEach(pushM);
  }
  // Demote cooling-down / recently failed models to the END of the queue
  const healthyModels = autoSeed.filter((m) => !isModelCoolingDown(m));
  const coolingModels = autoSeed.filter((m) => isModelCoolingDown(m));
  const modelsToTry: Exclude<GeminiModelId, 'auto'>[] = [...healthyModels, ...coolingModels];

  let lastError = 'Не удалось связаться с нейросетью';
  let geoBlockedNow = false;

  // 1. Try Gemini keys (never disable Gemini for minutes on a single timeout/network blip)
  for (let keyIdx = 0; keyIdx < geminiKeys.length; keyIdx++) {
    if (geoBlockedNow) break;
    const key = geminiKeys[keyIdx];
    const keyTag = keyIdx === 0 ? '' : ` (ключ #${keyIdx + 1})`;

    for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
      const model = modelsToTry[mIdx];
      if (params.signal?.aborted) {
        throw new Error('Запрос отменён.');
      }
      const remaining = deadlineMs - Date.now();
      if (remaining <= 800) {
        throw new Error(`Превышен общий лимит ожидания (${Math.round(totalBudget / 1000)} с).`);
      }
      const hasMoreAfterThis =
        mIdx < modelsToTry.length - 1 ||
        keyIdx < geminiKeys.length - 1 ||
        openRouterKeys.length > 0;
      const reservedForNext = hasMoreAfterThis ? Math.min(18_000, Math.floor(remaining * 0.4)) : 0;
      const attemptTimeout = Math.max(
        Math.min(remaining, 15_000),
        Math.min(perAttemptTimeout, remaining - reservedForNext)
      );

      const attemptOnce = async (useSchema: boolean): Promise<{ ok: true; text: string } | { ok: false; action: 'next_model' | 'next_key' | 'geo_stop' | 'retry_no_schema' | 'fatal_400'; errMsg: string }> => {
        const t0 = Date.now();
        params.onProgress?.(`Запрос к ${model}${keyTag}…`);
        const body: Record<string, unknown> = {
          contents: [{ parts: params.parts }],
          safetySettings: [
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
          ],
        };
        const genCfg: Record<string, unknown> = params.jsonMode
          ? {
              responseMimeType: 'application/json',
              temperature: 0.15,
              maxOutputTokens: 8192,
            }
          : {
              temperature: 0.35,
              maxOutputTokens: 8192,
            };
        if (params.jsonMode && useSchema && params.responseSchema) {
          genCfg.responseSchema = params.responseSchema;
        }
        body.generationConfig = genCfg;

        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutHandle = ctrl ? setTimeout(() => ctrl.abort(), attemptTimeout) : null;
        const onExternalAbort = () => ctrl?.abort();
        if (params.signal && ctrl) {
          params.signal.addEventListener('abort', onExternalAbort, { once: true });
        }

        let resp: Response;
        try {
          resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
              body: JSON.stringify(body),
              ...(ctrl ? { signal: ctrl.signal } : {}),
            }
          );
        } catch (err: any) {
          const durationMs = Math.max(1, Date.now() - t0);
          if (params.signal?.aborted) {
            throw new Error('Запрос отменён.');
          }
          const errMsg = String(err?.message || err?.name || 'network error');
          const isAbort = err?.name === 'AbortError' || errMsg.toLowerCase().includes('abort');
          void appendAiLog({
            ts: new Date().toISOString(),
            fn: params.fnName || params.task || 'gemini',
            provider: 'gemini',
            model,
            status: isAbort ? 'TIMEOUT' : 'NETWORK',
            ok: false,
            durationMs,
            error: errMsg,
          });
          // Demote failed model to end of queue without banning Gemini provider
          if (isAbort) markModelCooldown(model, 504);
          return {
            ok: false,
            action: 'next_model',
            errMsg: isAbort
              ? `${model}: таймаут (${Math.round(attemptTimeout / 1000)} с)`
              : `${model}: ${errMsg}`,
          };
        } finally {
          if (timeoutHandle) clearTimeout(timeoutHandle);
          if (params.signal && ctrl) {
            params.signal.removeEventListener('abort', onExternalAbort);
          }
        }

        const durationMs = Math.max(1, Date.now() - t0);
        const json = await resp.json().catch(() => ({}));

        if (!resp.ok) {
          const msg = json?.error?.message || `HTTP ${resp.status}`;
          const kind = classifyHttpError(resp.status, msg, 'gemini');
          void appendAiLog({
            ts: new Date().toISOString(),
            fn: params.fnName || params.task || 'gemini',
            provider: 'gemini',
            model,
            status: resp.status,
            ok: false,
            durationMs,
            error: msg,
          });

          // If responseSchema caused a 400 schema error, retry the same model once without responseSchema
          if (
            resp.status === 400 &&
            useSchema &&
            params.responseSchema &&
            /schema|response_schema|responseSchema/i.test(msg)
          ) {
            return { ok: false, action: 'retry_no_schema', errMsg: `HTTP 400: ${msg}` };
          }

          if (kind === 'model_not_found') {
            markModelCooldown(model, 404);
            params.onProgress?.(`${model}: HTTP 404 → следующая модель…`);
            return { ok: false, action: 'next_model', errMsg: `HTTP 404 (${model}): ${msg}` };
          }
          if (kind === 'geo_blocked') {
            params.onProgress?.('Ограничение региона Google AI → переключаюсь на OpenRouter…');
            return { ok: false, action: 'geo_stop', errMsg: `HTTP ${resp.status} (${model}): ${msg}` };
          }
          if (kind === 'auth_key') {
            params.onProgress?.(`Ключ Gemini${keyTag || ' #1'} (HTTP ${resp.status}) → следующий ключ…`);
            return { ok: false, action: 'next_key', errMsg: `HTTP ${resp.status} (${model}): ${msg}` };
          }
          if (kind === 'rate_limit' || kind === 'server_error') {
            markModelCooldown(model, resp.status);
            params.onProgress?.(`${model}: HTTP ${resp.status} → следующая модель…`);
            return { ok: false, action: 'next_model', errMsg: `HTTP ${resp.status} (${model}): ${msg}` };
          }
          // HTTP 400 bad_request: surface the REAL reason directly (do not mislabel as invalid key)
          return { ok: false, action: 'fatal_400', errMsg: `HTTP ${resp.status} (${model}): ${msg}` };
        }

        const candidate = json?.candidates?.[0];
        const finishReason = String(candidate?.finishReason || '').toUpperCase();
        if (finishReason === 'MAX_TOKENS' || finishReason === 'LENGTH') {
          void appendAiLog({
            ts: new Date().toISOString(),
            fn: params.fnName || params.task || 'gemini',
            provider: 'gemini',
            model,
            status: resp.status,
            ok: false,
            durationMs,
            finishReason,
            error: `truncated (${finishReason})`,
          });
          params.onProgress?.(`${model}: ответ обрезан (${finishReason}) → следующая модель…`);
          return { ok: false, action: 'next_model', errMsg: `${model}: ответ обрезан (finishReason: ${finishReason})` };
        }
        if (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT') {
          void appendAiLog({
            ts: new Date().toISOString(),
            fn: params.fnName || params.task || 'gemini',
            provider: 'gemini',
            model,
            status: resp.status,
            ok: false,
            durationMs,
            finishReason,
            error: `blocked (${finishReason})`,
          });
          return { ok: false, action: 'next_model', errMsg: `${model}: заблокировано (finishReason: ${finishReason})` };
        }

        const partsArr = candidate?.content?.parts || [];
        const nonThoughtParts = partsArr.filter((p: any) => !p?.thought && typeof p?.text === 'string');
        const effectiveParts = nonThoughtParts;
        const text = effectiveParts
          .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
          .join('\n')
          .trim();

        if (!text) {
          const emptyReason = describeGeminiEmptyReason(json, candidate, partsArr);
          markModelCooldown(model, 503);
          void appendAiLog({
            ts: new Date().toISOString(),
            fn: params.fnName || params.task || 'gemini',
            provider: 'gemini',
            model,
            status: resp.status,
            ok: false,
            durationMs,
            finishReason: finishReason || undefined,
            error: `empty: ${emptyReason}`,
          });
          params.onProgress?.(`${model}: пустой ответ (${emptyReason}) → следующая модель…`);
          return { ok: false, action: 'next_model', errMsg: `${model}: пустой ответ (${emptyReason})` };
        }

        if (params.jsonMode && !extractJsonObject(text)) {
          void appendAiLog({
            ts: new Date().toISOString(),
            fn: params.fnName || params.task || 'gemini',
            provider: 'gemini',
            model,
            status: resp.status,
            ok: false,
            durationMs,
            finishReason: finishReason || undefined,
            error: 'invalid JSON',
          });
          params.onProgress?.(`${model}: некорректный JSON → следующая модель…`);
          return { ok: false, action: 'next_model', errMsg: `${model}: ответ не в формате JSON` };
        }

        void appendAiLog({
          ts: new Date().toISOString(),
          fn: params.fnName || params.task || 'gemini',
          provider: 'gemini',
          model,
          status: resp.status,
          ok: true,
          durationMs,
          finishReason: finishReason || undefined,
        });
        return { ok: true, text };
      };

      let outcome = await attemptOnce(true);
      if (!outcome.ok && outcome.action === 'retry_no_schema') {
        outcome = await attemptOnce(false);
      }

      if (outcome.ok) {
        rememberFastGeminiModel(model);
        modelCooldownUntil.delete(model);
        params.onProgress?.(`Ответ получен от ${model}${keyTag} — разбираю результат…`);
        return { text: outcome.text, modelUsed: `${model}${keyTag}` };
      }

      lastError = outcome.errMsg;
      if (outcome.action === 'geo_stop') {
        geoBlockedNow = true;
        break;
      }
      if (outcome.action === 'next_key') {
        break;
      }
      if (outcome.action === 'fatal_400') {
        throw new Error(humanizeAiError(outcome.errMsg));
      }
    }
  }

  // 2. Automatic failover to OpenRouter keys (sequential, max 3 models, vision-only for photos)
  for (let orIdx = 0; orIdx < openRouterKeys.length; orIdx++) {
    if (params.signal?.aborted) throw new Error('Запрос отменён.');
    const remaining = deadlineMs - Date.now();
    if (remaining <= 800) {
      throw new Error('Превышен общий лимит ожидания (90 с).');
    }
    const orKey = openRouterKeys[orIdx];
    try {
      params.onProgress?.(`Переключаюсь на OpenRouter #${orIdx + 1}…`);
      const orRes = await callOpenRouterVision({
        apiKey: orKey,
        parts: params.parts,
        task: params.task,
        jsonMode: params.jsonMode,
        timeoutMs: params.timeoutMs,
        deadlineMs,
        signal: params.signal,
        onProgress: params.onProgress,
        fnName: params.fnName || params.task || 'openrouter',
      });
      const fallbackNote =
        geminiKeys.length > 0 && lastError && lastError !== 'Не удалось связаться с нейросетью'
          ? lastError.slice(0, 110)
          : undefined;
      return { ...orRes, geminiFallbackReason: fallbackNote };
    } catch (err: any) {
      if (params.signal?.aborted) throw new Error('Запрос отменён.');
      if (err?.fatalDailyLimit) {
        throw new Error(err.message);
      }
      lastError = err?.message || lastError;
    }
  }

  throw new Error(humanizeAiError(lastError));
}

