import { GoalType, MealType } from '../../types';
import {
  GeminiFoodAnalysisResult,
  GeminiModelId,
  HandMeasurements,
  ParsedFoodDraft,
} from '../ai/types';
import { lookupCachedBarcode, saveCachedBarcode } from '../foodReferenceDb';
import { fetchOpenFoodFactsByBarcode } from '../ai/barcodeClient';
import {
  callGeminiWithFallback,
  extractJsonObject,
  makeDraftId,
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
  sanitizeFoodItemMacros,
  USER_NOTE_DATA_GUARD,
  wrapUserNoteXml,
} from './foodParser';

export interface FormZoneRating {
  zone: string;
  score: number;
  comment: string;
}

export interface FormCheckResult {
  score: number;
  bodyFatEstimate: string;
  verdictTitle: string;
  vTaperScore: number;
  symmetryScore: number;
  definitionScore: number;
  strengths: string[];
  focusAreas: string[];
  keepTip: string;
  improveTip: string;
  nutritionTip: string;
  detailedBreakdown?: string;
  zoneRatings?: FormZoneRating[];
  modelUsed: string;
}

export const DEFAULT_FORM_CHECK_PROMPT = [
  'Ты — элитный тренер по гипертрофии, биомеханике и судья Classic Physique. Проведи объективную, честную и практичную оценку физической формы по 1–10 фото для любой цели атлета (набор массы, сушка, рекомпозиция, сила, эстетика, осанка, исправление отстающих групп).',
  'ФИЛЬТР КАДРА И АБСОЛЮТНАЯ ЧЕСТНОСТЬ:',
  '1) Если в кадре вообще нет человека (стена, еда, пустая комната, чёрный экран) — верни isValid: false и rejectionReason в 5–7 слов.',
  '2) Если в кадре ТОЛЬКО лицо/голова/шея и вообще нет тела, рук или мышц — НЕ ВЫДУМЫВАЙ оценки! Верни isValid: true, score: 0, vTaperScore: 0, symmetryScore: 0, definitionScore: 0, bodyFatEstimate: "?", strengths: [], focusAreas: [], zoneRatings: [], verdictTitle: "В кадре только лицо — тела не видно", improveTip: "Покажи в кадре торс, плечи, руки или спину."',
  '3) Если в кадре видно ЛЮБУЮ часть тела или мышц (торс, плечи, спина, бицепс/рука крупным планом, ноги) — ДАЖЕ В ОДЕЖДЕ (футболка, лонгслив, кофта, майка) — ОБЯЗАТЕЛЬНО проведи полноценную честную оценку видимой формы! Оценивай максимально объективно без занижения и завышения (шкала: 35–49 база/новичок, 50–64 любитель, 65–76 крепкий тонус, 77–87 выраженная атлетичная форма, 88–95 про-уровень).',
  '4) По видимой части тела (в том числе через одежду, по контуру, объёму и наполненности) поставь реальные честные баллы 1–10: vTaperScore (пропорции/силуэт или объём видимой зоны), symmetryScore (симметрия/баланс видимой зоны), definitionScore (видимый рельеф, плотность или контур мышцы). Всегда заполняй strengths (2–3 пункта), focusAreas (2–3 пункта) и zoneRatings (1–6 реально видимых зон, например Бицепс, Предплечье, Плечо). Для bodyFatEstimate: дай честную примерную вилку, если можно прикинуть (например "~14–17%"), а если плотная одежда полностью скрывает жир — напиши "в одежде".',
  'ПРАВИЛА ЧЕСТНОГО РАЗБОРА (БЕЗ ВОДЫ, ЛЕСТИ И ГАЛЛЮЦИНАЦИЙ):',
  '1) СНАЧАЛА заполни поле frame_observation: перечисли, сколько фото загружено, какие ракурсы/позы и какие конкретные мышечные группы реально видны в кадре (учти свет и памп, если указаны).',
  '2) Оценивай СТРОГО ТОЛЬКО видимые зоны! Если ног или спины нет на фото — НЕ выдумывай их состояние и не включай в zoneRatings.',
  '3) Если загружено несколько фото (2–10), сопоставь их вместе: симметрия лево/право, баланс перед/зад (грудь vs спина, передние vs задние дельты), пропорции верх/низ, глубина рельефа при разном освещении.',
  '4) Используй грамотный спортивный русский (бицепс, трицепс, брахиалис, средние/задние дельты, верх грудных, широчайшие, трапеция, разгибатели спины, пресс/талия, квадрицепс, бицепс бедра). Без корявых калек и пустых комплиментов.',
  '5) В zoneRatings верни от 3 до 6 реально видимых зон с честной оценкой 1–10 и конкретным комментарием (1 короткое предложение).',
  '6) В detailedBreakdown дай структурированный разбор строго из 4 блоков через \n:',
  '1. Пропорции, симметрия и % жира (строго по факту фото);',
  '2. Разбор отстающих и сильных групп (что даст максимальный визуальный скачок);',
  '3. Конкретный тренинг: упражнения, недельный объём подходов и RIR на отстающие зоны;',
  '4. Питание и рекомпозиция: точные ориентиры по ккал (профицит/дефицит/поддержка) и белку в граммах.',
].join('\n');

export interface TechniqueVideoResult {
  score: number;
  exerciseName: string;
  verdictTitle: string;
  mistakes: string[];
  fixes: string[];
  goodPoints: string[];
  detailedBreakdown: string;
  modelUsed: string;
}

export interface FridgeRecipe {
  id: string;
  title: string;
  ingredientsText: string;
  grams: number;
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
  cookMinutes: number;
}

export interface FridgeAnalysisResult {
  detectedProducts: string[];
  summary: string;
  recipes: FridgeRecipe[];
  modelUsed: string;
}

export async function analyzePhysiqueFormWithGemini(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  imageBase64: string;
  imageMimeType?: string;
  extraImages?: Array<{ base64: string; mimeType?: string }>;
  userNote?: string;
  customPrompt?: string;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  profile: { weight: number; height: number; goal: string };
}): Promise<FormCheckResult> {
  const goalRu =
    params.profile.goal === 'mass'
      ? 'набор сухой мышечной массы (гипертрофия и ширина верха)'
      : params.profile.goal === 'cut'
      ? 'сушка (рельеф и сохранение мышц)'
      : params.profile.goal === 'strength'
      ? 'силовая прогрессия и плотность мышц'
      : params.profile.goal === 'recomp'
      ? 'рекомпозиция (суше талия, больше мышц)'
      : 'поддержание эстетичной формы';

  const photoCount = 1 + (Array.isArray(params.extraImages) ? Math.min(9, params.extraImages.filter((x) => !!x?.base64).length) : 0);
  const baseFormPrompt = (params.customPrompt && params.customPrompt.trim().length > 20)
    ? params.customPrompt.trim()
    : DEFAULT_FORM_CHECK_PROMPT;
  const prompt = [
    baseFormPrompt,
    `Атлет: ${params.profile.weight} кг, рост ${params.profile.height} см, цель: ${goalRu}. Загружено фото: ${photoCount} шт.`,
    wrapUserNoteXml(params.userNote) ? `Задача / комментарий атлета: ${wrapUserNoteXml(params.userNote)}\n${USER_NOTE_DATA_GUARD}` : '',
    'ТРЕБОВАНИЯ К ПОЛЯМ ОТВЕТА:',
    '- verdictTitle: ракурс + суть в 5–8 слов.',
    '- strengths: 2–4 коротких пункта (3–6 слов). focusAreas: 2–4 конкретных приоритета роста (3–6 слов).',
    '- keepTip (1 строка), improveTip (конкретное упражнение + подходы/повторы/RIR, 1 строка), nutritionTip (ккал и белок в г, 1 строка).',
    '- Верни СТРОГО валидный JSON без markdown и текста снаружи:',
    '{"isValid": true, "frame_observation": "2 фото: анфас и спина; видны дельты, грудь, руки, широчайшие, талия", "score": 76, "bodyFatEstimate": "13–15%", "verdictTitle": "Сильные дельты и спина, приоритет — верх груди", "vTaperScore": 8, "symmetryScore": 7, "definitionScore": 7, "strengths": ["Широкие средние дельты", "Узкая талия"], "focusAreas": ["Верхняя часть грудных", "Толщина середины спины"], "zoneRatings": [{"zone": "Дельты", "score": 8, "comment": "Хорошая ширина средних пучков, задним добавить объёма."}], "keepTip": "Текущий объём на плечи даёт хорошую ширину — сохраняй.", "improveTip": "Начинай грудь с жима гантелей 30° (3×6–10, RIR 1) + 2 сета кроссовера снизу вверх.", "nutritionTip": "Держи 2 г белка/кг (~145 г) и мягкий профицит +200 ккал.", "detailedBreakdown": "1. Пропорции: ...\\n2. Группы: ...\\n3. Тренинг: ...\\n4. Питание: ..."}',
  ]
    .filter(Boolean)
    .join('\n');

  const formParts: Array<Record<string, unknown>> = [
    { text: prompt },
    {
      inline_data: {
        mime_type: params.imageMimeType || 'image/jpeg',
        data: params.imageBase64,
      },
    },
  ];
  if (Array.isArray(params.extraImages) && params.extraImages.length > 0) {
    params.extraImages.slice(0, 9).forEach((img) => {
      if (img?.base64) {
        formParts.push({
          inline_data: {
            mime_type: img.mimeType || 'image/jpeg',
            data: img.base64,
          },
        });
      }
    });
  }

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    task: 'form',
    fnName: 'analyzePhysiqueFormWithGemini',
    parts: formParts,
    jsonMode: true,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        isValid: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        frame_observation: { type: 'STRING' },
        score: { type: 'NUMBER' },
        bodyFatEstimate: { type: 'STRING' },
        verdictTitle: { type: 'STRING' },
        vTaperScore: { type: 'NUMBER' },
        symmetryScore: { type: 'NUMBER' },
        definitionScore: { type: 'NUMBER' },
        strengths: { type: 'ARRAY', items: { type: 'STRING' } },
        focusAreas: { type: 'ARRAY', items: { type: 'STRING' } },
        zoneRatings: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              zone: { type: 'STRING' },
              score: { type: 'NUMBER' },
              comment: { type: 'STRING' },
            },
            required: ['zone', 'score', 'comment'],
          },
        },
        keepTip: { type: 'STRING' },
        improveTip: { type: 'STRING' },
        nutritionTip: { type: 'STRING' },
        detailedBreakdown: { type: 'STRING' },
      },
      required: ['isValid', 'frame_observation'],
    },
    signal: params.signal,
    onProgress: params.onProgress,
  });

  const parsed = extractJsonObject(text) || {};
  if (parsed.isValid === false) {
    throw new Error(
      typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
        ? parsed.rejectionReason.trim()
        : 'На фото не видно физической формы тела. Сделай снимок торса, спины или силуэта.'
    );
  }

  const rawScore = Math.round(safeNum(parsed.score, 0));
  const rawVTaper = Math.round(safeNum(parsed.vTaperScore, 0));
  const rawSym = Math.round(safeNum(parsed.symmetryScore, 0));
  const rawDef = Math.round(safeNum(parsed.definitionScore, 0));

  return {
    score: rawScore > 0 ? Math.max(1, Math.min(100, rawScore)) : 0,
    bodyFatEstimate:
      typeof parsed.bodyFatEstimate === 'string' && parsed.bodyFatEstimate.trim()
        ? parsed.bodyFatEstimate.trim()
        : '?',
    verdictTitle:
      typeof parsed.verdictTitle === 'string' && parsed.verdictTitle.trim()
        ? parsed.verdictTitle.trim()
        : rawScore > 0 ? 'Оценка формы готова' : 'Тело не видно в кадре',
    vTaperScore: rawVTaper > 0 ? Math.max(1, Math.min(10, rawVTaper)) : 0,
    symmetryScore: rawSym > 0 ? Math.max(1, Math.min(10, rawSym)) : 0,
    definitionScore: rawDef > 0 ? Math.max(1, Math.min(10, rawDef)) : 0,
    strengths: Array.isArray(parsed.strengths)
      ? parsed.strengths.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [],
    focusAreas: Array.isArray(parsed.focusAreas)
      ? parsed.focusAreas.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [],
    keepTip:
      typeof parsed.keepTip === 'string' && parsed.keepTip.trim()
        ? parsed.keepTip.trim()
        : '',
    improveTip:
      typeof parsed.improveTip === 'string' && parsed.improveTip.trim()
        ? parsed.improveTip.trim()
        : rawScore > 0 ? '' : 'Сделай фото так, чтобы был виден торс или плечи.',
    nutritionTip:
      typeof parsed.nutritionTip === 'string' && parsed.nutritionTip.trim()
        ? parsed.nutritionTip.trim()
        : '',
    detailedBreakdown:
      typeof parsed.detailedBreakdown === 'string' && parsed.detailedBreakdown.trim()
        ? parsed.detailedBreakdown.trim()
        : undefined,
    zoneRatings: Array.isArray(parsed.zoneRatings)
      ? parsed.zoneRatings
          .map((z: any) => ({
            zone: String(z?.zone || '').trim(),
            score: Math.max(0, Math.min(10, Math.round(safeNum(z?.score, 0)))),
            comment: String(z?.comment || '').trim(),
          }))
          .filter((z: FormZoneRating) => z.zone.length > 0 && z.comment.length > 0)
          .slice(0, 8)
      : undefined,
    modelUsed,
  };
}

export async function analyzeFridgeWithGemini(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  imageBase64?: string;
  imageMimeType?: string;
  extraImages?: Array<{ base64: string; mimeType?: string }>;
  userNote?: string;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  remaining: { kcal: number; protein: number; fats: number; carbs: number };
}): Promise<FridgeAnalysisResult> {
  const prompt = [
    'Ты — точный спортивный нутрициолог-повар. Распознай реальные продукты на фото холодильника/стола и предложи до 3 практичных рецептов СТРОГО из найденных продуктов (можно добавлять базовую соль/специи/воду и масло, но масло обязательно учитывай в КБЖУ: 1 ст. л. = 15 г = 120 ккал, 14 г Ж).',
    `Остаток КБЖУ на сегодня: ~${Math.max(200, Math.round(params.remaining.kcal))} ккал, Б ${Math.max(15, Math.round(params.remaining.protein))} г, Ж ${Math.max(5, Math.round(params.remaining.fats))} г, У ${Math.max(20, Math.round(params.remaining.carbs))} г.`,
    wrapUserNoteXml(params.userNote) ? `Уточнение пользователя: ${wrapUserNoteXml(params.userNote)}\n${USER_NOTE_DATA_GUARD}` : '',
    'СТРОГАЯ ПРОВЕРКА РЕЖИМА «ХОЛОДИЛЬНИК»:',
    '1) СНАЧАЛА заполни inventory_reasoning — перечисли по полкам только реально видимые продукты/упаковки. Если на фото НЕТ холодильника или продуктов (лицо, селфи, стена, тело, пустой стол) — верни isValid: false и пустые массивы.',
    '2) Каждый найденный продукт запиши отдельным коротким элементом в detectedProducts (1–2 слова).',
    '3) В каждом рецепте проверяй строгую математику: kcal = round_to_5(4*protein + 4*carbs + 9*fats), реальные граммовки, без воды и нотаций.',
    'Верни СТРОГО валидный JSON без markdown:',
    '{"isValid": true, "inventory_reasoning": "Верхняя полка: лоток яиц, творог; средняя: филе курицы, огурцы", "detectedProducts": ["Яйца", "Курица", "Творог", "Огурец"], "summary": "Короткий вывод по найденным продуктам", "recipes": [{"title": "Название блюда", "ingredientsText": "Курица 180 г, гречка 150 г, масло 10 г, огурец 100 г", "grams": 440, "kcal": 580, "protein": 48, "fats": 18, "carbs": 58, "cookMinutes": 15}]}',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (params.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: params.imageMimeType || 'image/jpeg',
        data: params.imageBase64,
      },
    });
  }
  if (Array.isArray(params.extraImages) && params.extraImages.length > 0) {
    params.extraImages.slice(0, 9).forEach((img) => {
      if (img?.base64) {
        parts.push({
          inline_data: {
            mime_type: img.mimeType || 'image/jpeg',
            data: img.base64,
          },
        });
      }
    });
  }

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    task: 'fridge',
    fnName: 'analyzeFridgeWithGemini',
    parts,
    jsonMode: true,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        isValid: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        inventory_reasoning: { type: 'STRING' },
        detectedProducts: { type: 'ARRAY', items: { type: 'STRING' } },
        summary: { type: 'STRING' },
        recipes: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              ingredientsText: { type: 'STRING' },
              grams: { type: 'NUMBER' },
              kcal: { type: 'NUMBER' },
              protein: { type: 'NUMBER' },
              fats: { type: 'NUMBER' },
              carbs: { type: 'NUMBER' },
              cookMinutes: { type: 'NUMBER' },
            },
            required: ['title', 'ingredientsText', 'grams', 'kcal', 'protein', 'fats', 'carbs'],
          },
        },
      },
      required: ['isValid', 'inventory_reasoning'],
    },
    signal: params.signal,
    onProgress: params.onProgress,
  });

  const parsed = extractJsonObject(text) || {};
  if (parsed.isValid === false) {
    throw new Error(
      typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
        ? parsed.rejectionReason.trim()
        : 'На фото нет холодильника или набора продуктов. Сфоткай открытый холодильник.'
    );
  }

  const rawProducts: string[] = Array.isArray(parsed.detectedProducts)
    ? parsed.detectedProducts
        .flatMap((p: any) => String(p).split(/[,;]+/))
        .map((s: string) => s.trim())
        .filter((s: string) => s.length > 0 && s.length <= 32)
        .slice(0, 12)
    : [];

  const recipes: FridgeRecipe[] = Array.isArray(parsed.recipes)
    ? parsed.recipes.slice(0, 3).map((r: any, idx: number) => {
        const protein = Math.round(safeNum(r.protein, 25));
        const fats = Math.round(safeNum(r.fats, 10));
        const carbs = Math.round(safeNum(r.carbs, 40));
        const kcal =
          protein + fats + carbs > 0
            ? roundTo5(protein * 4 + fats * 9 + carbs * 4)
            : roundTo5(safeNum(r.kcal, 350));
        return {
          id: `fridge_${Date.now()}_${idx}`,
          title: String(r.title || `Рецепт ${idx + 1}`).trim(),
          ingredientsText: String(r.ingredientsText || '').trim(),
          grams: Math.max(50, Math.round(safeNum(r.grams, 300))),
          kcal,
          protein,
          fats,
          carbs,
          cookMinutes: Math.max(2, Math.round(safeNum(r.cookMinutes, 10))),
        };
      })
    : [];

  if (rawProducts.length === 0 && recipes.length === 0) {
    throw new Error('Не удалось распознать продукты на фото. Сделай снимок холодильника чуть светлее и ближе.');
  }

  return {
    detectedProducts: rawProducts,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Подобрал рецепты строго из найденных продуктов.',
    recipes,
    modelUsed,
  };
}

export async function analyzeBarcodeOrLabelWithGemini(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  imageBase64?: string;
  imageMimeType?: string;
  userNote?: string;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  defaultMeal: MealType;
}): Promise<GeminiFoodAnalysisResult> {
  // 1. Direct manual barcode digits -> Open Food Facts immediately (no LLM needed!)
  const directDigits = (params.userNote || '').replace(/\D/g, '');
  if (!params.imageBase64 && directDigits.length >= 8 && directDigits.length <= 14) {
    const cached = await lookupCachedBarcode(directDigits);
    if (cached && cached.grams >= 35) {
      const f = cached.grams / 100;
      return {
        items: [{
          id: makeDraftId(0),
          name: cached.name,
          grams: cached.grams,
          kcal: Math.round(cached.kcalPer100g * f),
          protein: round1(cached.proteinPer100g * f),
          fats: round1(cached.fatsPer100g * f),
          carbs: round1(cached.carbsPer100g * f),
          meal: params.defaultMeal,
          confidence: 'Эталон EAN',
          note: `Из локального кэша · ${cached.kcalPer100g} ккал/100 г`,
          selected: true,
        }],
        summary: `Штрихкод ${directDigits} найден мгновенно в локальной базе.`,
        modelUsed: 'Локальная база',
      };
    }
    params.onProgress?.(`Ищу штрихкод ${directDigits} в базе Open Food Facts…`);
    const offItem = await fetchOpenFoodFactsByBarcode(directDigits, params.signal);
    if (offItem) {
      offItem.meal = params.defaultMeal;
      void saveCachedBarcode(directDigits, offItem);
      return {
        items: [offItem],
        summary: `Штрихкод EAN ${directDigits} (Open Food Facts · сохранён в локальную базу).`,
        modelUsed: 'OpenFoodFacts',
      };
    }
    throw new Error(`Штрихкод ${directDigits} не найден в базе Open Food Facts. Попробуй сфоткать таблицу КБЖУ в режиме «Блюдо».`);
  }

  // 2. STRICT BARCODE-ONLY MODE: extract exact EAN/UPC digits ONLY when real barcode bars/digits are visible!
  const prompt = [
    'Ты — СТРОГИЙ считыватель штрихкодов (EAN-13 / EAN-8 / UPC).',
    'ПРАВИЛА:',
    '1) Ищи на фото ТОЛЬКО реальный штрихкод (чёрно-белые вертикальные полосы и цифры под ними).',
    '2) Если на фото НЕТ штрихкода (например, обычная еда на тарелке, лицевая сторона пачки без штрихкода, лицо, стена) — КАТЕГОРИЧЕСКИ НЕ угадывай продукт по упаковке! Верни строго: {"isValid": false, "barcode": "", "rejectionReason": "На фото не видно штрихкода. Поверни упаковку стороной со штрихкодом (полоски и цифры) или перейди в режим «Блюдо»."}',
    '3) Если штрихкод виден — аккуратно прочитай ВСЕ его цифры без пробелов в поле "barcode". Если рядом также видна таблица КБЖУ на 100 г, дополнительно считай её в "labelFallback".',
    'Ответь СТРОГО валидным JSON:',
    '{"isValid": true, "barcode": "7622201777142", "labelFallback": {"name": "", "grams": 100, "kcal": 0, "protein": 0, "fats": 0, "carbs": 0}}',
  ].join('\n');

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (params.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: params.imageMimeType || 'image/jpeg',
        data: params.imageBase64,
      },
    });
  }

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    task: 'barcode',
    fnName: 'analyzeBarcodeOrLabelWithGemini',
    parts,
    jsonMode: true,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        isValid: { type: 'BOOLEAN' },
        barcode: { type: 'STRING' },
        rejectionReason: { type: 'STRING' },
        labelFallback: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            grams: { type: 'NUMBER' },
            kcal: { type: 'NUMBER' },
            protein: { type: 'NUMBER' },
            fats: { type: 'NUMBER' },
            carbs: { type: 'NUMBER' },
          },
        },
      },
      required: ['isValid'],
    },
    signal: params.signal,
    onProgress: params.onProgress,
  });

  const parsed = extractJsonObject(text) || {};
  if (parsed.isValid === false) {
    throw new Error(
      typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
        ? parsed.rejectionReason.trim()
        : 'Штрихкод не найден на фото. Наведи камеру на полоски и цифры штрихкода.'
    );
  }

  const detectedCode = typeof parsed.barcode === 'string' ? parsed.barcode.replace(/\D/g, '') : '';
  if (detectedCode.length < 8 || detectedCode.length > 14) {
    throw new Error('Не удалось чётко прочитать цифры штрихкода. Поднеси штрихкод ближе к камере при хорошем свете.');
  }

  // 3. Check local offline barcode cache first, then Open Food Facts!
  const cachedScan = await lookupCachedBarcode(detectedCode);
  if (cachedScan) {
    const f = cachedScan.grams / 100;
    return {
      items: [{
        id: makeDraftId(0),
        name: cachedScan.name,
        grams: cachedScan.grams,
        kcal: Math.round(cachedScan.kcalPer100g * f),
        protein: round1(cachedScan.proteinPer100g * f),
        fats: round1(cachedScan.fatsPer100g * f),
        carbs: round1(cachedScan.carbsPer100g * f),
        meal: params.defaultMeal,
        confidence: 'Эталон EAN',
        note: `Из локального кэша · ${cachedScan.kcalPer100g} ккал/100 г`,
        selected: true,
      }],
      summary: `Штрихкод ${detectedCode} найден в локальной базе.`,
      modelUsed: 'Локальная база',
    };
  }
  params.onProgress?.(`Штрихкод ${detectedCode} считан → проверяю базу Open Food Facts…`);
  const offItem = await fetchOpenFoodFactsByBarcode(detectedCode);
  if (offItem) {
    offItem.meal = params.defaultMeal;
    void saveCachedBarcode(detectedCode, offItem);
    return {
      items: [offItem],
      summary: `Штрихкод ${detectedCode} подтверждён в Open Food Facts и сохранён в локальную базу.`,
      modelUsed: `${modelUsed} → OpenFoodFacts`,
    };
  }

  // 4. Only if barcode is valid & absent from Open Food Facts, check if labelFallback had real printed macros
  const fb = parsed.labelFallback;
  if (fb && safeNum(fb.kcal, 0) > 0 && typeof fb.name === 'string' && fb.name.trim()) {
    const sanitizedFb = sanitizeFoodItemMacros({
      grams: Math.max(10, Math.round(safeNum(fb.grams, 100))),
      protein: safeNum(fb.protein, 0),
      fats: safeNum(fb.fats, 0),
      carbs: safeNum(fb.carbs, 0),
      kcal: safeNum(fb.kcal, 0),
      isHighConf: true,
    });
    const grams = sanitizedFb.grams;
    const protein = sanitizedFb.protein;
    const fats = sanitizedFb.fats;
    const carbs = sanitizedFb.carbs;
    const kcal = sanitizedFb.kcal;
    return {
      items: [
        {
          id: makeDraftId(0),
          name: fb.name.trim(),
          grams,
          kcal,
          protein,
          fats,
          carbs,
          meal: params.defaultMeal,
          confidence: `EAN ${detectedCode}`,
          note: 'Считано с таблицы КБЖУ рядом со штрихкодом',
          selected: true,
        },
      ],
      summary: `Штрихкод ${detectedCode} не найден в Open Food Facts, данные взяты с таблицы КБЖУ на обороте.`,
      modelUsed,
    };
  }

  throw new Error(
    `Штрихкод ${detectedCode} считан, но его нет в открытой базе Open Food Facts. Сфоткай таблицу КБЖУ в режиме «Блюдо».`
  );
}


export async function askScannerFollowUpWithGemini(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  mode: 'form' | 'food' | 'fridge' | 'barcode';
  scanContext: string;
  question: string;
}): Promise<{ answer: string; modelUsed: string }> {
  const modeRole =
    params.mode === 'form'
      ? 'Ты — строгий тренер по эстетике и гипертрофии.'
      : params.mode === 'fridge'
      ? 'Ты — спортивный нутрициолог-повар.'
      : 'Ты — точный спортивный нутрициолог и трекер КБЖУ.';

  const prompt = [
    modeRole,
    'Пользователь только что сделал скан и задаёт уточняющий вопрос или вносит правку.',
    `Контекст скана: ${params.scanContext}`,
    `Вопрос / уточнение пользователя: ${params.question.trim()}`,
    'Ответь строго, по делу, без воды и лести, на русском языке (2–4 коротких предложения; если просят пересчитать КБЖУ — дай точные новые цифры).',
  ].join('\n');

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    parts: [{ text: prompt }],
    jsonMode: false,
  });

  return { answer: text.trim(), modelUsed };
}



export async function analyzeTechniqueVideoWithGemini(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  exerciseHint?: string;
  frames?: Array<{ base64: string; mimeType?: string }>;
  videoBase64?: string;
  videoMimeType?: string;
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
}): Promise<TechniqueVideoResult> {
  const prompt = [
    'Ты — жёсткий тренер по биомеханике и технике силовых упражнений. Отвечай максимально конкретно, по факту и БЕЗ воды.',
    params.exerciseHint?.trim()
      ? `Упражнение (указал атлет): ${params.exerciseHint.trim()}.`
      : 'Упражнение не указано — определи его точно по кадрам/видео.',
    'ПРОВЕРКА КАДРОВ:',
    'Если на видео/кадрах НЕТ выполнения упражнения (пустая комната, просто лицо, еда, темнота) — верни строго: {"isValid": false, "rejectionReason": "На видео не видно выполнения упражнения. Поставь телефон так, чтобы в кадре был корпус и снаряд."}',
    'ПРАВИЛА РАЗБОРА ТЕХНИКИ:',
    '1) СНАЧАЛА заполни frame_sequence_reasoning: пошагово опиши, что происходит от старта к нижней точке и подъёму (угол локтей/коленей, нейтраль спины, траектория снаряда, контроль негатива, наличие читинга). Не выдумывай углы, которые не видны с этого ракурса.',
    '2) КРАТКИЙ РЕЖИМ (по умолчанию):',
    '   - verdictTitle: 4–7 слов, главная суть техники.',
    '   - mistakes: 2–3 самые важные ошибки короткими чёткими фразами (если техника идеальна — 1 пункт «Явных ошибок нет, держи контроль»).',
    '   - fixes: 2 конкретных кью на следующий подход (что именно сделать телом).',
    '   - goodPoints: 1–2 сильные стороны техники.',
    '3) РАСШИРЕННЫЙ РАЗБОР (detailedBreakdown): 4 коротких пункта с \\n — 1. Старт и стойка; 2. Опускание и нижняя точка; 3. Подъём и траектория; 4. Риск травмы и что подправить весом/темпом. Никакой воды и общих фраз.',
    'Верни СТРОГО валидный JSON:',
    '{"isValid": true, "score": 78, "exerciseName": "Жим гантелей на наклонной скамье 30°", "verdictTitle": "Хороший контроль, но локти уходят слишком широко", "mistakes": ["Локти разведены под 85–90° — лишняя нагрузка на плечевой сустав", "Недожимаешь нижнюю точку амплитуды"], "fixes": ["Уведи локти под 45° к корпусу и опускай к линии верха груди", "Делай чёткую паузу 0.5 сек внизу без отбива"], "goodPoints": ["Стабильные лопатки и ровный темп"], "detailedBreakdown": "1. Старт: ...\\n2. Негатив и низ: ...\\n3. Подъём: ...\\n4. Суставы и темп: ..."}',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (params.frames && params.frames.length > 0) {
    params.frames.slice(0, 6).forEach((fr) => {
      parts.push({
        inline_data: {
          mime_type: fr.mimeType || 'image/jpeg',
          data: fr.base64,
        },
      });
    });
  } else if (params.videoBase64) {
    parts.push({
      inline_data: {
        mime_type: params.videoMimeType || 'video/mp4',
        data: params.videoBase64,
      },
    });
  } else {
    throw new Error('Нет кадров или видео для разбора техники.');
  }

  const { text, modelUsed } = await callGeminiWithFallback({
    apiKey: params.apiKey,
    preferredModel: params.preferredModel,
    task: 'video',
    fnName: 'analyzeTechniqueVideoWithGemini',
    parts,
    jsonMode: true,
    responseSchema: {
      type: 'OBJECT',
      properties: {
        isValid: { type: 'BOOLEAN' },
        rejectionReason: { type: 'STRING' },
        frame_sequence_reasoning: { type: 'STRING' },
        score: { type: 'NUMBER' },
        exerciseName: { type: 'STRING' },
        verdictTitle: { type: 'STRING' },
        mistakes: { type: 'ARRAY', items: { type: 'STRING' } },
        fixes: { type: 'ARRAY', items: { type: 'STRING' } },
        goodPoints: { type: 'ARRAY', items: { type: 'STRING' } },
        detailedBreakdown: { type: 'STRING' },
      },
      required: ['isValid', 'frame_sequence_reasoning'],
    },
    signal: params.signal,
    onProgress: params.onProgress,
  });

  const parsed = extractJsonObject(text) || {};
  if (parsed.isValid === false) {
    throw new Error(
      typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
        ? parsed.rejectionReason.trim()
        : 'На видео не видно выполнения упражнения. Сними подход сбоку или под углом 45°.'
    );
  }

  const cleanList = (arr: any, fallback: string[]): string[] =>
    Array.isArray(arr) && arr.length > 0
      ? arr.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 4)
      : fallback;

  return {
    score: Math.max(10, Math.min(100, Math.round(safeNum(parsed.score, 76)))),
    exerciseName:
      typeof parsed.exerciseName === 'string' && parsed.exerciseName.trim()
        ? parsed.exerciseName.trim()
        : params.exerciseHint?.trim() || 'Упражнение',
    verdictTitle:
      typeof parsed.verdictTitle === 'string' && parsed.verdictTitle.trim()
        ? parsed.verdictTitle.trim()
        : 'Рабочая техника, есть что подправить',
    mistakes: cleanList(parsed.mistakes, ['Сними чуть дальше и под углом 45° для точной оценки траектории']),
    fixes: cleanList(parsed.fixes, ['Держи ровный темп 2–1–1 и полный контроль в нижней точке']),
    goodPoints: cleanList(parsed.goodPoints, ['Уверенный контроль снаряда']),
    detailedBreakdown:
      typeof parsed.detailedBreakdown === 'string' && parsed.detailedBreakdown.trim()
        ? parsed.detailedBreakdown.trim()
        : '1. Старт: фиксируй корпус и лопатки до первого повтора.\n2. Негатив: опускай подконтрольно 2 сек.\n3. Подъём: без рывка корпусом.\n4. Темп: держи RIR 1–2 без потери траектории.',
    modelUsed,
  };
}

