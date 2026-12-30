import { GoalType, LoggedFoodEntry, MealType, MuscleGroup } from '../../types';
import {
  DayComplianceStatus,
  GeminiModelId,
  ParsedFoodDraft,
} from '../ai/types';
import { localIsoDate } from '../week';
import {
  callGeminiWithFallback,
  extractJsonObject,
  makeDraftId,
  normalizeMeal,
  safeNum,
} from './geminiClient';
import {
  inferMealByTime,
  loadGeminiCoachTone,
  round1,
  roundTo5,
  toneInstruction,
} from './promptsAndTests';
import {
  parseNutritionText,
  sanitizeFoodItemMacros,
  USER_NOTE_DATA_GUARD,
  wrapUserNoteXml,
} from './foodParser';

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return localIsoDate(d);
}

function formatRuDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}`;
}

const MEAL_RU: Record<MealType, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
};

const STATUS_RU: Record<DayComplianceStatus, string> = {
  ok: 'В норме',
  under: '⚠️ НЕДОЕЛ',
  over: '🔺 ПЕРЕЕЛ',
  unlogged: '❌ НЕ ЗАПИСЫВАЛ',
};

export interface RemainingMealOption {
  title: string;
  items: string[];
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
}

export async function suggestRemainingMealWithGemini(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  remaining: { kcal: number; protein: number; fats: number; carbs: number };
  signal?: AbortSignal;
}): Promise<{ options: RemainingMealOption[]; subtitle: string; modelUsed: string }> {
  const remKcal = Math.max(100, Math.round(params.remaining.kcal));
  const remP = Math.max(0, Math.round(params.remaining.protein));
  const remF = Math.max(0, Math.round(params.remaining.fats));
  const remC = Math.max(0, Math.round(params.remaining.carbs));

  // If >1100 kcal remain (morning/midday), suggest 1 realistic meal (~1/3 of remaining, 650-950 kcal)
  const isFullDayLeft = remKcal > 1100;
  const targetKcal = isFullDayLeft ? Math.min(950, Math.max(650, Math.round(remKcal / 3))) : remKcal;
  const ratio = targetKcal / Math.max(remKcal, 1);
  const targetP = Math.max(15, Math.round(remP * ratio));
  const targetF = Math.max(5, Math.round(remF * ratio));
  const targetC = Math.max(10, Math.round(remC * ratio));

  const prompt = [
    'Ты — спортивный нутрициолог. Предложи ровно 3 простых, вкусных и реальных варианта ОДНОГО приёма пищи из обычных продуктов.',
    `Цель для одного этого приёма: ~${targetKcal} ккал | Б: ~${targetP} г | Ж: ~${targetF} г | У: ~${targetC} г.`,
    'Правила:',
    '- Короткое название блюда (3-5 слов).',
    '- В массиве items укажи 2-4 конкретных продукта с граммовкой (например: "Куриная грудка 180 г", "Гречка варёная 200 г", "Масло оливковое 10 г").',
    '- Проверь математику: kcal = round_to_5(4*protein + 4*carbs + 9*fats).',
    '- Ответь СТРОГО валидным JSON без текста снаружи:',
    '{"options":[{"title":"Курица с гречкой и овощами","items":["Грудка 180 г","Гречка 200 г","Масло 10 г","Огурец 100 г"],"kcal":620,"protein":48,"fats":14,"carbs":72}]}',
  ].join('\n');

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel || 'auto',
    task: 'chat',
    fnName: 'suggestRemainingMealWithGemini',
    parts: [{ text: prompt }],
    jsonMode: true,
    signal: params.signal,
  });

  const parsed = extractJsonObject(text);
  const rawOptions = Array.isArray(parsed?.options) ? parsed.options : [];
  const options: RemainingMealOption[] = rawOptions.slice(0, 3).map((o: any, idx: number) => {
    const p = Math.round(safeNum(o.protein, 0));
    const f = Math.round(safeNum(o.fats ?? o.fat, 0));
    const c = Math.round(safeNum(o.carbs, 0));
    const kcal = (p + f + c) > 0 ? roundTo5(p * 4 + f * 9 + c * 4) : roundTo5(safeNum(o.kcal, targetKcal));
    const items = Array.isArray(o.items)
      ? o.items.map((x: any) => String(x).trim()).filter(Boolean)
      : [];
    return {
      title: String(o.title || `Вариант ${idx + 1}`).trim(),
      items,
      kcal,
      protein: p,
      fats: f,
      carbs: c,
    };
  });

  if (options.length === 0) {
    throw new Error('Не удалось сформировать варианты приёма. Попробуй ещё раз.');
  }

  return {
    options,
    subtitle: isFullDayLeft
      ? `Порция на 1 приём (~${targetKcal} ккал из остатка ${remKcal})`
      : `Закрывает остаток дня (~${remKcal} ккал)`,
    modelUsed,
  };
}

export async function askGeminiExerciseProgressionAdvice(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  exerciseName: string;
  targetReps: string;
  historyLabels: string[];
  currentWeight: string;
  signal?: AbortSignal;
}): Promise<string> {
  const tone = await loadGeminiCoachTone();
  const prompt = [
    `Ты — тренер по гипертрофии (двойная прогрессия, RIR 0-2). ${toneInstruction(tone)}`, 
    `Упражнение: ${params.exerciseName} (цель: ${params.targetReps} повт.).`,
    `Последние 3 тренировки: ${params.historyLabels.length ? params.historyLabels.join(' -> ') : 'нет истории (первая запись)'}.`,
    `Текущий рабочий вес: ${params.currentWeight || 'не указан'} кг.`,
    'Дай ОДНУ короткую конкретную рекомендацию (до 140 символов) на сегодняшнюю тренировку: какой вес/повторы ставить и на что обратить внимание. Без приветствий и воды.',
  ].join('\n');

  const { text } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel || 'auto',
    task: 'chat',
    fnName: 'askGeminiExerciseProgressionAdvice',
    parts: [{ text: prompt }],
    jsonMode: false,
    signal: params.signal,
  });
  return text.trim();
}

export async function askGeminiWeeklyReview(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  summaryText: string;
  signal?: AbortSignal;
}): Promise<string> {
  const tone = await loadGeminiCoachTone();
  const prompt = [
    `Ты — спортивный тренер и нутрициолог. ${toneInstruction(tone)} Проанализируй реальные данные атлета за последние 7 дней:`, 
    params.summaryText,
    'Выдай СТРОГО 3 коротких, конкретных пункта (без вступления и воды):',
    '1. Сила и тренировки: ...',
    '2. Питание и белок: ...',
    '3. Главный фокус на следующую неделю: ...',
  ].join('\n');

  const { text } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel || 'auto',
    task: 'chat',
    fnName: 'askGeminiWeeklyReview',
    parts: [{ text: prompt }],
    jsonMode: false,
    signal: params.signal,
  });
  return text.trim();
}

export async function evaluateExerciseSwapWithGemini(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  fromExercise: string;
  toExercise: string;
  muscleGroup: string;
  mode: 'all' | 'remaining';
  completedSetsCount: number;
  remainingSetsCount: number;
  signal?: AbortSignal;
}): Promise<string> {
  const tone = await loadGeminiCoachTone();
  const modeNote =
    params.mode === 'remaining' && params.completedSetsCount > 0
      ? `Атлет уже сделал ${params.completedSetsCount} подх. в «${params.fromExercise}» и хочет добить оставшиеся ${params.remainingSetsCount} подх. в «${params.toExercise}».`
      : `Атлет хочет полностью заменить «${params.fromExercise}» на «${params.toExercise}» в сегодняшней тренировке.`;

  const prompt = [
    `Ты — эксперт по биомеханике и гипертрофии. ${toneInstruction(tone)}`,
    `Целевая группа мышц: ${params.muscleGroup}.`,
    modeNote,
    'Дай предельно чёткую и полезную оценку БЕЗ воды и приветствий строго в 3 коротких строках:',
    '1. Оценка: X/10 — (Отличная замена / Рабочий вариант / Слабее базы).',
    '2. По мышцам: что выигрываешь и что теряешь по сравнению с оригиналом.',
    '3. Совет: 1 конкретная фишка по весу/положению/технике на этом упражнении.',
  ].join('\n');

  const { text } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel || 'auto',
    task: 'chat',
    fnName: 'evaluateExerciseSwapWithGemini',
    parts: [{ text: prompt }],
    jsonMode: false,
    signal: params.signal,
  });
  return text.trim();
}


// ============================================================================
// 4-MODE AI SCANNER: FORM CHECK, FRIDGE RECIPES & BARCODE / LABEL SCANNER
// ============================================================================


function cleanChatMarkdown(raw: string): string {
  return String(raw || '')
    .replace(/\[KBZHU_JSON\][\s\S]*?\[\/KBZHU_JSON\]/gi, '')
    .replace(/```(?:json)?[\s\S]*?```/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function askNutritionChatWithGemini(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  question: string;
  profile: { weight: number; height: number; age: number; goal: GoalType };
  targets: { kcal: number; protein: number; fats: number; carbs: number };
  todaySummary: string;
  defaultMeal?: MealType;
  history?: Array<{ role: 'user' | 'ai'; text: string }>;
  attachments?: Array<{
    kind: 'image' | 'file';
    name: string;
    mimeType: string;
    base64?: string;
    textContent?: string;
  }>;
  signal?: AbortSignal;
}): Promise<{
  answer: string;
  modelUsed: string;
  drafts: ParsedFoodDraft[];
  autoLog: boolean;
  meal: MealType;
}> {
  const tone = await loadGeminiCoachTone();
  const goalRu =
    params.profile.goal === 'mass'
      ? 'набор массы'
      : params.profile.goal === 'cut'
      ? 'сушка / похудение'
      : params.profile.goal === 'strength'
      ? 'сила'
      : 'поддержание формы';

  const recentHistory = (params.history || [])
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Атлет' : 'AI'}: ${m.text}`)
    .join('\n');

  const fallbackMeal: MealType = params.defaultMeal || inferMealByTime();
  const mealRuMap: Record<MealType, string> = {
    breakfast: 'завтрак',
    lunch: 'обед',
    dinner: 'ужин',
    snack: 'перекус',
  };

  const prompt = [
    `Ты — персональный спортивный нутрициолог в фитнес-приложении. ${toneInstruction(tone)}`,
    `Профиль атлета: ${params.profile.weight} кг, ${params.profile.height} см, ${params.profile.age} лет, цель: ${goalRu}.`,
    `Дневная норма: ${params.targets.kcal} ккал (Б ${params.targets.protein} г · Ж ${params.targets.fats} г · У ${params.targets.carbs} г).`,
    `Сегодня уже съедено: ${params.todaySummary}.`,
    `Выбранный в UI приём пищи: ${mealRuMap[fallbackMeal]} (не повторяй служебные поля в ответе, общайся естественно по-русски).`,
    recentHistory ? `Контекст диалога:\n${recentHistory}` : '',
    `Запрос атлета: ${params.question.trim()}`,
    'Отвечай конкретно, структурировано и по делу на русском языке (без воды и без лишнего markdown вроде **жирного**).',
    'ВАЖНО — ЗАПИСЬ В ДНЕВНОЕ КБЖУ:',
    'Если атлет просит добавить/внести/записать еду в дневник (или сообщает, что он съел конкретные блюда/продукты), ИЛИ если ты предлагаешь конкретный приём пищи с граммами и КБЖУ — в самом конце ответа добавь блок:',
    '[KBZHU_JSON]{"autoLog":true,"meal":"lunch","items":[{"name":"Куриная грудка варёная","grams":200,"kcal":330,"protein":46,"fats":7,"carbs":0}]}[/KBZHU_JSON]',
    'Правила расчёта КБЖУ и [KBZHU_JSON]:',
    '- Скрытые жиры: для жареных, запечённых в масле, ресторанных и соусных блюд без точных данных по маслу ВСЕГДА добавляй отдельной строкой масло/заправку (1 ст. л. масла = 15 г = 120 ккал, 14 г Ж).',
    '- Не занижай вес плотных и больших порций; без лекций про «вредную еду».',
    '- Математика: всегда проверяй ккал = округление до 5 от (4*Б + 4*У + 9*Ж).',
    '- autoLog: true ТОЛЬКО если атлет явно сказал, что съел это или попросил добавить/внести/записать в КБЖУ/дневник; иначе autoLog: false (чтобы в чате появилась кнопка «Внести в КБЖУ»).',
    '- meal: "breakfast" | "lunch" | "dinner" | "snack" (определи из текста или оставь текущий).',
    '- Если вопрос чисто теоретический без конкретных блюд — НЕ добавляй блок [KBZHU_JSON].',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: Array<Record<string, any>> = [{ text: prompt }];
  if (params.attachments && params.attachments.length > 0) {
    for (const att of params.attachments) {
      if (att.base64) {
        parts.push({
          inline_data: {
            mime_type: att.mimeType || 'image/jpeg',
            data: att.base64,
          },
        });
      } else if (att.textContent) {
        parts.push({
          text: `\n[Прикреплённый файл: ${att.name}]\n${att.textContent.slice(0, 12000)}`,
        });
      }
    }
  }

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    fnName: 'askNutritionChatWithGemini',
    parts,
    jsonMode: false,
    task: 'chat',
    signal: params.signal,
  });

  let drafts: ParsedFoodDraft[] = [];
  let autoLog = false;
  let resolvedMeal: MealType = fallbackMeal;

  const blockMatch = text.match(/\[KBZHU_JSON\]([\s\S]*?)\[\/KBZHU_JSON\]/i);
  if (blockMatch && blockMatch[1]) {
    try {
      const parsed = JSON.parse(blockMatch[1].trim());
      if (parsed && typeof parsed === 'object') {
        autoLog = Boolean(parsed.autoLog);
        if (['breakfast', 'lunch', 'dinner', 'snack'].includes(parsed.meal)) {
          resolvedMeal = parsed.meal as MealType;
        }
        const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
        drafts = rawItems
          .filter((it: any) => it && String(it.name || '').trim().length > 0)
          .map((it: any, idx: number) => {
            const sanitized = sanitizeFoodItemMacros({
              grams: Math.max(1, Math.round(Number(it.grams) || 100)),
              protein: Number(it.protein) || 0,
              fats: Number(it.fats) || 0,
              carbs: Number(it.carbs) || 0,
              kcal: Number(it.kcal) || 0,
              isHighConf: false,
            });
            return {
              id: `chat_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
              name: String(it.name).trim(),
              grams: sanitized.grams,
              kcal: sanitized.kcal,
              protein: sanitized.protein,
              fats: sanitized.fats,
              carbs: sanitized.carbs,
              meal: resolvedMeal,
              selected: true,
              confidence: 'Est ±20%',
            } as ParsedFoodDraft;
          });
      }
    } catch {}
  }

  const answer = cleanChatMarkdown(text);

  // Fallback: если ИИ написал КБЖУ текстом без JSON-блока, пробуем распознать строки,
  // но строго отсеиваем служебные строки вроде «Остаток на день», «Итого», «Норма»
  if (drafts.length === 0) {
    const META_LINE_RE = /(остаток|итого|всего|норма|съедено|баланс|цель|суточн|дневн)/i;
    const fallbackParsed = parseNutritionText(answer, resolvedMeal).filter(
      (item) => !META_LINE_RE.test(item.name) && item.kcal > 0 && item.kcal < 2200
    );
    if (fallbackParsed.length > 0) {
      drafts = fallbackParsed;
      const qLow = params.question.toLowerCase();
      autoLog = /(добав|внес|запиш|залог|я съел|съел |поел )/.test(qLow);
    }
  }

  return {
    answer: answer || (drafts.length > 0 ? 'Готово, рассчитал КБЖУ по твоему запросу.' : text.trim()),
    modelUsed,
    drafts,
    autoLog,
    meal: resolvedMeal,
  };
}

export async function askAiSleepCoach(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  todayHours: number | null;
  todayBreakdown?: string | null;
  avg7dHours: number | null;
  sleepDebtHours: number;
  last7Summary: string;
  hasWorkoutToday: boolean;
  workoutTitle?: string;
  fatigueScore: number;
  currentTimeClock: string;
  signal?: AbortSignal;
}): Promise<string> {
  const prompt = [
    'Ты — спортивный сомнолог и тренер по восстановлению ЦНС. У атлета проблемный режим сна (иногда спит по 2–5 часов).',
    `Сейчас времени: ${params.currentTimeClock}.`,
    `Сон за сегодня: ${params.todayHours !== null ? `${params.todayHours} ч` : 'не указан'}${params.todayBreakdown ? ` (${params.todayBreakdown})` : ''}.`,
    `Средний сон за 7 дней: ${params.avg7dHours !== null ? `${params.avg7dHours} ч` : 'нет данных'}. Долг сна за неделю: ${params.sleepDebtHours} ч. Индекс усталости ЦНС: ${params.fatigueScore}%.`,
    `История сна (7 дн.): ${params.last7Summary || 'пока мало записей'}.`,
    params.hasWorkoutToday
      ? `Сегодня ПО ПЛАНУ ТРЕНИРОВКА: ${params.workoutTitle || 'силовая'}.`
      : 'Сегодня ДЕНЬ ОТДЫХА (тренировки нет).',
    'Дай короткий, максимально практичный план на сегодня строго в 3 завершённых пунктах (БЕЗ markdown, БЕЗ звёздочек **, без воды, 5–6 строк всего):',
    '1. Дневной сон: нужен ли сегодня, ровно сколько (20 мин или 90 мин) и до какого часа (учитывая текущее время).',
    '2. Отбой сегодня: точное окно (ЧЧ:ММ–ЧЧ:ММ), чтобы выровнять режим.',
    params.hasWorkoutToday
      ? '3. Тренировка сегодня: обычные веса, снизить до RIR 2–3 или перенести, плюс правило по кофеину.'
      : '3. Вечер отдыха: 1 конкретный шаг для быстрого засыпания и восстановления ЦНС.',
  ].join('\n');

  const { text } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    task: 'chat',
    fnName: 'askAiSleepCoach',
    parts: [{ text: prompt }],
    jsonMode: false,
    signal: params.signal,
  });
  return cleanChatMarkdown(text);
}

export interface AiExerciseDosageResult {
  normalizedName?: string;
  muscleGroup?: MuscleGroup;
  sets: number;
  targetReps: string;
  restSeconds: number;
  reason: string;
}

export async function prescribeExerciseDosageWithGemini(params: {
  apiKey: string;
  preferredModel?: GeminiModelId;
  exerciseName: string;
  replacedFrom?: string;
  muscleGroup: string;
  goal: GoalType;
  mode: 'all' | 'remaining';
  remainingSetsCount?: number;
  signal?: AbortSignal;
}): Promise<AiExerciseDosageResult> {
  const goalRu =
    params.goal === 'mass'
      ? 'набор мышечной массы (гипертрофия)'
      : params.goal === 'cut'
      ? 'сушка / сохранение мышц'
      : params.goal === 'strength'
      ? 'максимальная сила'
      : 'поддержание формы и гипертрофия';

  const prompt = [
    'Ты — спортивный физиолог и тренер по гипертрофии.',
    `Атлет заменил упражнение${params.replacedFrom ? ` «${params.replacedFrom}»` : ''} на «${params.exerciseName}» (группа: ${params.muscleGroup}).`,
    `Цель атлета: ${goalRu}.`,
    params.mode === 'remaining' && params.remainingSetsCount
      ? `Режим: добивка оставшихся ${params.remainingSetsCount} подходов после предыдущего упражнения (подходы оставь ${params.remainingSetsCount}).`
      : 'Режим: полная замена упражнения с нуля (подбери оптимальное число рабочих подходов от 2 до 4).',
    'Верни СТРОГО JSON без markdown-обёртки:',
    '{"normalizedName": "Аккуратное русское название упражнения", "muscleGroup": "chest", "sets": 3, "targetReps": "8–12", "restSeconds": 120, "reason": "короткое пояснение 1 фразой на русском (до 90 символов)"}',
    'Правила: normalizedName — красивое грамотное название упражнения на русском (исправь опечатки, но не меняй суть движения); muscleGroup — строго одно из: chest, back, shoulders, biceps, triceps, legs, abs, cardio; sets — целое число 2..5; targetReps — диапазон вида "6–8", "8–12" или "12–15"; restSeconds — целое число 60..210 кратное 15.',
  ].join('\n');

  const { text } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel || 'auto',
    fnName: 'prescribeExerciseDosageWithGemini',
    parts: [{ text: prompt }],
    jsonMode: true,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        sets: { type: 'NUMBER' },
        repsMin: { type: 'NUMBER' },
        repsMax: { type: 'NUMBER' },
        restSeconds: { type: 'NUMBER' },
        note: { type: 'STRING' },
      },
      required: ['sets', 'repsMin', 'repsMax', 'restSeconds'],
    },
    task: 'workout',
    signal: params.signal,
  });

  const clean = text.replace(/```json|```/gi, '').trim();
  const match = clean.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Некорректный JSON от AI');
  const parsed = JSON.parse(match[0]);

  const rawSets = Number(parsed.sets);
  const sets =
    params.mode === 'remaining' && params.remainingSetsCount
      ? Math.max(1, Math.min(6, params.remainingSetsCount))
      : Number.isFinite(rawSets)
      ? Math.max(2, Math.min(5, Math.round(rawSets)))
      : 3;

  const targetReps =
    typeof parsed.targetReps === 'string' && parsed.targetReps.trim().length > 0
      ? parsed.targetReps.trim().slice(0, 14)
      : '8–12';

  const rawRest = Number(parsed.restSeconds);
  const restSeconds = Number.isFinite(rawRest)
    ? Math.max(45, Math.min(240, Math.round(rawRest / 15) * 15))
    : 120;

  const reason =
    typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
      ? parsed.reason.trim().slice(0, 140)
      : 'Подобрано под биомеханику нового упражнения.';

  const validGroups = new Set(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'abs', 'cardio']);
  const muscleGroup =
    typeof parsed.muscleGroup === 'string' && validGroups.has(parsed.muscleGroup)
      ? (parsed.muscleGroup as MuscleGroup)
      : undefined;
  const normalizedName =
    typeof parsed.normalizedName === 'string' && parsed.normalizedName.trim().length >= 3
      ? parsed.normalizedName.trim().slice(0, 72)
      : undefined;

  return { normalizedName, muscleGroup, sets, targetReps, restSeconds, reason };
}


export interface AiFormForecastResult {
  headline: string;
  visualChanges: string[];
  actionPlan: string[];
  detailedPlan: string;
  modelUsed: string;
}

export async function askAiFormForecastWithGemini(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  weightKg: number;
  heightCm: number;
  age: number;
  currentBf: number;
  targetBf: number;
  addMonths: number;
  experienceTier: 'novice' | 'intermediate' | 'advanced';
  projectedWeightKg: number;
  muscleGainKg: number;
  fatDeltaKg: number;
  projectedFfmi: number;
  strengths?: string[];
  focusAreas?: string[];
  strengthSummary?: string;
  userNotes?: string;
  signal?: AbortSignal;
}): Promise<AiFormForecastResult> {
  const tierRu =
    params.experienceTier === 'novice'
      ? 'новичок (< 1 года)'
      : params.experienceTier === 'intermediate'
      ? 'средний (1–3 года)'
      : 'опытный (3+ года)';

  const prompt = [
    'Ты — спортивный физиолог и тренер по натуральному бодибилдингу. Пиши строго по факту, без воды, мотивационных клише и сказок.',
    `Данные атлета: ${params.weightKg} кг, рост ${params.heightCm} см, ${params.age} лет, уровень: ${tierRu}.`,
    `Сценарий моделирования: сейчас ~${params.currentBf}% жира → цель ${params.targetBf}% жира через +${params.addMonths} мес стажа.`,
    `Физиологический расчёт: целевой вес ~${params.projectedWeightKg} кг (мышцы +${params.muscleGainKg} кг, жир ${params.fatDeltaKg >= 0 ? `+${params.fatDeltaKg}` : params.fatDeltaKg} кг, FFMI ${params.projectedFfmi}).`,
    params.strengths?.length ? `Сильные зоны: ${params.strengths.join(', ')}.` : '',
    params.focusAreas?.length ? `Отстающие зоны: ${params.focusAreas.join(', ')}.` : '',
    params.strengthSummary ? `Текущие силовые: ${params.strengthSummary}.` : '',
    wrapUserNoteXml(params.userNotes) ? `Уточнения и пожелания атлета: ${wrapUserNoteXml(params.userNotes)}\n${USER_NOTE_DATA_GUARD}` : '',
    'Верни СТРОГО валидный JSON без markdown:',
    '{"headline": "Суть прогноза в 1 жёсткой фразе (до 12 слов)", "visualChanges": ["Что конкретно изменится визуально 1 (коротко)", "Что изменится 2", "Что изменится 3"], "actionPlan": ["Конкретный шаг 1 (фазы сушка/набор и ккал)", "Конкретный шаг 2 (какие 2–3 мышцы дадут макс. визуальный скачок + упражнения)", "Конкретный шаг 3 (ориентир по росту силовых и сну)"], "detailedPlan": "Расширенный план без воды в 4 коротких пунктах через \\n: 1. Помесячные фазы; 2. Недельный объём подходов на приоритетные мышцы; 3. Питание и контроль талии; 4. Главные 2 ошибки, которые сольют этот прогноз."}',
  ]
    .filter(Boolean)
    .join('\n');

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    task: 'chat',
    fnName: 'askAiFormForecastWithGemini',
    parts: [{ text: prompt }],
    jsonMode: true,
    signal: params.signal,
  });

  const parsed = extractJsonObject(text) || {};
  const toList = (arr: any, fallback: string[]) =>
    Array.isArray(arr) && arr.length > 0
      ? arr.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 4)
      : fallback;

  return {
    headline:
      typeof parsed.headline === 'string' && parsed.headline.trim()
        ? parsed.headline.trim()
        : `К ${params.targetBf}% жира за +${params.addMonths} мес: ~${params.projectedWeightKg} кг (FFMI ${params.projectedFfmi})`,
    visualChanges: toList(parsed.visualChanges, [
      `Визуально более чёткий V-конус за счёт +${params.muscleGainKg} кг сухой массы`,
      `Более сухой рельеф корпуса и детализация плеч/рук при ${params.targetBf}% жира`,
    ]),
    actionPlan: toList(parsed.actionPlan, [
      'Держи 2–2.2 г белка/кг и контролируемый профицит/дефицит без резких качелей',
      'Фокус на верх груди, средние/задние дельты и ширину спины — они дают 80% силуэта',
    ]),
    detailedPlan:
      typeof parsed.detailedPlan === 'string' && parsed.detailedPlan.trim()
        ? parsed.detailedPlan.trim()
        : '1. Фазы: сначала доведи жир до целевого коридора, затем сухой набор +0.25 кг/нед.\n2. Объём: 12–16 рабочих подходов в неделю на приоритетные группы (RIR 1–2).\n3. Контроль: замеряй талию и вес раз в неделю.\n4. Риски: недосып < 7 ч и перебор профицита съедают рельеф.',
    modelUsed,
  };
}
