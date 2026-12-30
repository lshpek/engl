import {
  ExerciseTemplate,
  GenderType,
  GoalType,
  MuscleGroup,
  PerformedSet,
  ProgramTemplate,
  WorkoutDayTemplate,
  WorkoutSessionLog,
} from '../types';

export interface PlateBreakdown {
  barWeight: number;
  perSideWeight: number;
  platesPerSide: number[];
  remainder: number;
}

export interface ProgressionSuggestion {
  recommendedWeight: string;
  recommendedReps: string;
  reason: string;
  badge: 'increase_weight' | 'increase_reps' | 'maintain';
}

export interface PlateauAlert {
  isStalled: boolean;
  sessionsStalled: number;
  advice: string;
}

function parseLocalizedNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function formatRestTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function playUiFeedbackSound(
  _type: 'tap' | 'startSet' | 'finishSet' | 'timerDone' = 'tap'
): void {
  // На мобильных устройствах используется нативный тактильный отклик Haptics.
}

export function parseTargetRepRange(repsStr: string): {
  min: number;
  max: number;
} {
  const cleaned = (repsStr || '').replace('–', '-').replace('—', '-');
  const matchRange = cleaned.match(/(\d+)\s*-\s*(\d+)/);
  if (matchRange) {
    const a = parseInt(matchRange[1], 10);
    const b = parseInt(matchRange[2], 10);
    return { min: Math.min(a, b), max: Math.max(a, b) };
  }
  const single = cleaned.match(/(\d+)/);
  if (single) {
    const val = parseInt(single[1], 10);
    return { min: val, max: val };
  }
  return { min: 8, max: 12 };
}

export function calculatePlatesForWeight(
  totalWeight: number,
  barWeight: number = 20
): PlateBreakdown {
  const availablePlates = [25, 20, 15, 10, 5, 2.5, 1.25];
  if (totalWeight <= barWeight) {
    return { barWeight, perSideWeight: 0, platesPerSide: [], remainder: 0 };
  }
  let remainingSide = (totalWeight - barWeight) / 2;
  const perSideWeight = Math.round(remainingSide * 100) / 100;
  const platesPerSide: number[] = [];

  for (const plate of availablePlates) {
    while (remainingSide >= plate - 0.001) {
      platesPerSide.push(plate);
      remainingSide = Math.round((remainingSide - plate) * 100) / 100;
    }
  }

  return {
    barWeight,
    perSideWeight,
    platesPerSide,
    remainder: Math.round(remainingSide * 100) / 100,
  };
}

export function buildWarmupSets(
  workingWeight: number,
  exerciseId: string = 'ex',
  usesBodyweight: boolean = false
): PerformedSet[] {
  const stamp = Date.now();
  if (usesBodyweight || !Number.isFinite(workingWeight) || workingWeight <= 0) {
    return [
      {
        id: `${exerciseId}_w1_${stamp}`,
        setNumber: 1,
        weight: '0',
        reps: '8',
        rir: 4,
        status: 'W',
        completed: false,
      },
      {
        id: `${exerciseId}_w2_${stamp}`,
        setNumber: 2,
        weight: '0',
        reps: '5',
        rir: 3,
        status: 'W',
        completed: false,
      },
    ];
  }
  const roundStep = workingWeight >= 20 ? 2.5 : 1;
  const w1 = Math.max(roundStep, Math.round((workingWeight * 0.5) / roundStep) * roundStep);
  const w2 = Math.max(w1, Math.round((workingWeight * 0.7) / roundStep) * roundStep);
  const w3 = Math.max(w2, Math.round((workingWeight * 0.85) / roundStep) * roundStep);
  return [
    {
      id: `${exerciseId}_w1_${stamp}`,
      setNumber: 1,
      weight: String(w1),
      reps: '10',
      rir: 4,
      status: 'W',
      completed: false,
    },
    {
      id: `${exerciseId}_w2_${stamp}`,
      setNumber: 2,
      weight: String(w2),
      reps: '6',
      rir: 3,
      status: 'W',
      completed: false,
    },
    {
      id: `${exerciseId}_w3_${stamp}`,
      setNumber: 3,
      weight: String(w3),
      reps: '3',
      rir: 3,
      status: 'W',
      completed: false,
    },
  ];
}

export function inferMuscleGroup(
  exerciseName: string,
  explicitGroup?: MuscleGroup
): MuscleGroup {
  if (explicitGroup) return explicitGroup;
  const name = (exerciseName || '').toLocaleLowerCase('ru-RU');
  if (name.includes('кардио') || name.includes('ходьба') || name.includes('дорожк') || name.includes('вело') || name.includes('эллипс') || name.includes('степпер')) return 'cardio';
  if (name.includes('пресс') || name.includes('скручив') || name.includes('планк') || name.includes('подъём ног') || name.includes('подъем ног') || name.includes('молитв') || name.includes('ролик')) return 'abs';
  if (name.includes('обратн') && name.includes('бабочк')) return 'shoulders';
  if (name.includes('жим') && (name.includes('лёжа') || name.includes('лежа') || name.includes('груд') || name.includes('наклон') || name.includes('бабочк') || name.includes('кроссовер') || name.includes('отжим') && name.includes('брус'))) return 'chest';
  if (name.includes('бабочк') || name.includes('сведен') && name.includes('груд') || name.includes('пек-дек')) return 'chest';
  if (name.includes('подтяг') || name.includes('тяга') && !name.includes('румын') && !name.includes('мертв') && !name.includes('мёртв') && !name.includes('подбород') || name.includes('пуловер') || name.includes('рычажн') || name.includes('шраг')) return 'back';
  if (name.includes('присед') || name.includes('нож') || name.includes('ног') || name.includes('выпад') || name.includes('румын') || name.includes('голен') || name.includes('икр') || name.includes('гакк') || name.includes('разгибан') && name.includes('сидя') || name.includes('сгибан') && name.includes('лежа')) return 'legs';
  if (name.includes('мах') || name.includes('дельт') || name.includes('плеч') || name.includes('армейск') || name.includes('жим сидя') || name.includes('жим стоя') || name.includes('протяжк') || name.includes('задн') && name.includes('луковиц')) return 'shoulders';
  if (name.includes('бицепс') || name.includes('сгибан') && (name.includes('рук') || name.includes('гантел') || name.includes('штан') || name.includes('скотт') || name.includes('молот'))) return 'biceps';
  if (name.includes('трицепс') || name.includes('француз') || name.includes('разгибан') && (name.includes('блок') || name.includes('канат') || name.includes('рук')) || name.includes('брус')) return 'triceps';
  if (name.includes('пресс') || name.includes('скручив') || name.includes('планк') || name.includes('подъём ног') || name.includes('подъем ног') || name.includes('молитв')) return 'abs';
  return 'chest';
}

export function getPreviousExerciseSets(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): PerformedSet[] {
  const normalizedTarget = (exerciseName || '').trim().toLocaleLowerCase('ru-RU');
  const matchingSessions = sessions
    .filter((s) => s.profileId === profileId)
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime());

  for (const sess of matchingSessions) {
    const found = sess.exercises.find(
      (e) =>
        (exerciseId && e.exerciseId === exerciseId) ||
        e.name.trim().toLocaleLowerCase('ru-RU') === normalizedTarget
    );
    if (found && found.sets.some((st) => st.completed && st.status !== 'W')) {
      return found.sets.filter((st) => st.status !== 'W');
    }
  }
  return [];
}


export function estimateOneRepMax(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(reps) || reps <= 0) return 0;
  if (reps <= 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + Math.min(reps, 30) / 30) * 10) / 10;
}

export function inferEquipmentStep(exerciseName: string, weightLabel: string = ''): number {
  const n = `${exerciseName || ''} ${weightLabel || ''}`.toLocaleLowerCase('ru-RU');
  if (n.includes('мах') || n.includes('развед') || n.includes('задн') && n.includes('дельт') || n.includes('концентрир')) {
    return n.includes('блок') || n.includes('кроссовер') ? 2.5 : 1;
  }
  if (n.includes('блок') || n.includes('кроссовер') || n.includes('гравитрон') || n.includes('плитк') || n.includes('тренаж') || n.includes('хаммер')) {
    return 5;
  }
  if (n.includes('гантел') || n.includes('молот') || n.includes('бицепс')) {
    return 2;
  }
  return 2.5;
}

export function getHistoricalBest1RM(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): number {
  const normalizedTarget = (exerciseName || '').trim().toLocaleLowerCase('ru-RU');
  let best = 0;
  sessions
    .filter((s) => s.profileId === profileId)
    .forEach((sess) => {
      sess.exercises.forEach((ex) => {
        if (!(exerciseId && ex.exerciseId === exerciseId) && ex.name.trim().toLocaleLowerCase('ru-RU') !== normalizedTarget) return;
        ex.sets.forEach((st) => {
          if (!st.completed || st.status === 'W' || st.status === 'drop') return;
          const w = parseLocalizedNumber(st.weight) || 0;
          const r = parseLocalizedNumber(st.reps) || 0;
          const rm = estimateOneRepMax(w, r);
          if (rm > best) best = rm;
        });
      });
    });
  return best;
}

export function getSmartRestSeconds(
  baseRest: number,
  rir: number | undefined,
  isWarmup: boolean
): number {
  if (!baseRest || baseRest <= 0) return 0;
  if (isWarmup) return Math.min(baseRest, 60);
  // Строго уважаем заданный отдых упражнения (1:30 = 1:30, 2:00 = 2:00).
  // Только при истинном отказе (RIR 0) добавляем скромные +15 с к базе.
  if (rir === 0) return baseRest + 15;
  return baseRest;
}

export function getHistoricalBestWorkingWeight(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): number {
  const normalizedTarget = (exerciseName || '').trim().toLocaleLowerCase('ru-RU');
  let best = 0;
  sessions
    .filter((s) => s.profileId === profileId)
    .forEach((sess) => {
      sess.exercises.forEach((ex) => {
        if (!(exerciseId && ex.exerciseId === exerciseId) && ex.name.trim().toLocaleLowerCase('ru-RU') !== normalizedTarget) return;
        ex.sets.forEach((st) => {
          if (!st.completed || st.status === 'W' || st.status === 'drop') return;
          const w = parseLocalizedNumber(st.weight) || 0;
          const r = parseLocalizedNumber(st.reps) || 0;
          if (r > 0 && w > best) best = w;
        });
      });
    });
  return best;
}

export function getProgressionAdviceForExercise(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId: string | undefined,
  targetReps: string,
  weightLabel: string = '',
  targetSetsCount: number = 3,
  usesBodyweight: boolean = false
): { suggestedWeight?: string; isWeightUp: boolean; badge: string } | null {
  const prevSets = getPreviousExerciseSets(sessions, profileId, exerciseName, exerciseId);
  const range = parseTargetRepRange(targetReps);

  if (!prevSets || prevSets.length === 0) {
    return null;
  }

  const completedWorking = prevSets.filter((s) => s.completed && s.status !== 'W' && s.status !== 'drop');
  if (completedWorking.length === 0) return null;

  const weights = completedWorking.map((s) => parseLocalizedNumber(s.weight) || 0);
  const topWeight = Math.max(...weights);
  const topSets = completedWorking.filter((s) => (parseLocalizedNumber(s.weight) || 0) >= topWeight - 0.01);
  const topReps = topSets.map((s) => parseLocalizedNumber(s.reps) || 0);
  const minRepsAtTop = Math.min(...topReps);
  const rirs = topSets.map((s) => (typeof s.rir === 'number' ? s.rir : 1));
  const avgRir = rirs.reduce((a, b) => a + b, 0) / Math.max(1, rirs.length);

  const step = inferEquipmentStep(exerciseName, weightLabel);
  const minSetsRequired = Math.max(2, targetSetsCount);
  const reqRepsForJump = step >= 5 && topWeight > 0 && step / topWeight > 0.12 ? range.max + 1 : range.max;

  // Строгая двойная прогрессия: повышаем вес ТОЛЬКО если закрыты ВСЕ рабочие подходы
  // по верхней границе диапазона с контролем техники (средний RIR >= 0.5).
  if (
    !usesBodyweight &&
    topSets.length >= minSetsRequired &&
    minRepsAtTop >= reqRepsForJump &&
    avgRir >= 0.5
  ) {
    const nextWeight = Math.round((topWeight + step) * 100) / 100;
    return {
      suggestedWeight: String(nextWeight),
      isWeightUp: true,
      badge: `↑ +${step} кг → ${nextWeight} кг × ${range.min}`,
    };
  }

  if (minRepsAtTop < range.min) {
    return {
      suggestedWeight: topWeight > 0 ? String(topWeight) : undefined,
      isWeightUp: false,
      badge: `Закрепи: ${topWeight > 0 ? `${topWeight} кг × ` : ''}${range.min} повт.`,
    };
  }

  const targetNextRep = Math.min(reqRepsForJump, Math.max(range.min, minRepsAtTop + 1));
  return {
    suggestedWeight: topWeight > 0 ? String(topWeight) : undefined,
    isWeightUp: false,
    badge: `Цель: ${topWeight > 0 ? `${topWeight} кг × ` : ''}${targetNextRep} во всех сетах`,
  };
}

export function detectExercisePlateau(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): string | null {
  const normalizedTarget = (exerciseName || '').trim().toLocaleLowerCase('ru-RU');
  const history: { weight: number; maxReps: number }[] = [];

  const sorted = sessions
    .filter((s) => s.profileId === profileId)
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime());

  for (const sess of sorted) {
    const ex = sess.exercises.find(
      (e) =>
        (exerciseId && e.exerciseId === exerciseId) ||
        e.name.trim().toLocaleLowerCase('ru-RU') === normalizedTarget
    );
    if (!ex) continue;
    const working = ex.sets.filter((s) => s.completed && s.status !== 'W' && s.status !== 'drop');
    if (working.length === 0) continue;
    let topW = 0;
    let topR = 0;
    working.forEach((s) => {
      const w = parseLocalizedNumber(s.weight) || 0;
      const r = parseLocalizedNumber(s.reps) || 0;
      if (w > topW || (w === topW && r > topR)) {
        topW = w;
        topR = r;
      }
    });
    if (topW > 0) history.push({ weight: topW, maxReps: topR });
    if (history.length >= 3) break;
  }

  if (history.length < 3) {
    return null;
  }

  const [s0, s1, s2] = history;
  if (s0.weight <= s1.weight && s1.weight <= s2.weight && s0.maxReps <= s1.maxReps && s1.maxReps <= s2.maxReps) {
    return `Плато 3 сессии на ${s0.weight} кг — попробуй добавить 1 повтор или сделать разгрузку −10%.`;
  }

  return null;
}

/**
 * Спортивный расчёт дневных ориентиров КБЖУ для каждого из 5 режимов:
 * Эталонные значения (для профиля 70 кг / 175 см / 16 лет):
 * - Набор массы (mass):       2800 ккал | Б: 140 г | Ж: 80 г | У: 380 г
 * - Рекомпозиция (recomp):    2350 ккал | Б: 150 г | Ж: 70 г | У: 280 г
 * - Сила и результат (strength): 2600 ккал | Б: 140 г | Ж: 70 г | У: 350 г
 * - Поддержание формы (maintenance): 2400 ккал | Б: 140 г | Ж: 70 г | У: 300 г
 * - Снижение жира (cut):      1950 ккал | Б: 155 г | Ж: 60 г | У: 200 г
 * При изменении собственного веса/роста/возраста ориентиры плавно масштабируются.
 */
export function calculateNutritionTargets(
  weight: number,
  height: number,
  age: number,
  goal: GoalType,
  activeProgram?: ProgramTemplate,
  cardioEnabled: boolean = true,
  gender: GenderType = 'male'
): {
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
  waterLiters: number;
  liftingBurnKcal: number;
  cardioBurnKcal: number;
  daysPerWeek: number;
} {
  const clampNum = (v: number, fallback: number, min: number, max: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
    return Math.min(max, Math.max(min, n));
  };
  const safeWeight = clampNum(weight, 70, 25, 350);
  const safeHeightCm = clampNum(height, 175, 100, 250);
  const safeAge = clampNum(age, 16, 10, 110);
  const daysPerWeek = Math.max(0, Math.min(7, activeProgram?.days.length || 3));
  const avgSetsPerDay = activeProgram && activeProgram.days.length > 0
    ? activeProgram.days.reduce((acc, day) => acc + day.exercises
        .filter((exercise) => !exercise.isCardio)
        .reduce((sum, exercise) => sum + (exercise.targetSets || 3), 0), 0) / activeProgram.days.length
    : 22;

  const liftingSessionBurn = Math.round(avgSetsPerDay * 12.5);
  const liftingBurnKcal = Math.round((liftingSessionBurn * daysPerWeek) / 7);
  const cardioSessionBurn = cardioEnabled ? Math.round(safeWeight * 2.2) : 0;
  const cardioBurnKcal = Math.round((cardioSessionBurn * daysPerWeek) / 7);

  // Эталонная таблица целей (под базу 70 кг / 175 см / 16 лет):
  const PRESETS: Record<GoalType, { kcal: number; protein: number; fats: number; carbs: number }> = {
    mass:        { kcal: 2800, protein: 140, fats: 80, carbs: 380 },
    recomp:      { kcal: 2350, protein: 150, fats: 70, carbs: 280 },
    strength:    { kcal: 2600, protein: 140, fats: 70, carbs: 350 },
    maintenance: { kcal: 2400, protein: 140, fats: 70, carbs: 300 },
    cut:         { kcal: 1950, protein: 155, fats: 60, carbs: 200 },
  };

  const preset = PRESETS[goal] || PRESETS.maintenance;

  // Если вес около 70 кг (±0.5 кг), рост около 175 см и мужской профиль — отдаём точные эталонные цифры 1-в-1:
  const isReferenceProfile =
    gender === 'male' &&
    Math.abs(safeWeight - 70) < 0.6 &&
    Math.abs(safeHeightCm - 175) <= 2;

  let kcal = preset.kcal;
  let protein = preset.protein;
  let fats = preset.fats;
  let carbs = preset.carbs;

  if (!isReferenceProfile) {
    // Плавное масштабирование относительно эталона (BMR 70 кг / 175 см / 16 лет = 1718.75)
    const bmr = gender === 'female'
      ? 10 * safeWeight + 6.25 * safeHeightCm - 5 * safeAge - 161
      : 10 * safeWeight + 6.25 * safeHeightCm - 5 * safeAge + 5;
    const bmrRatio = bmr / 1718.75;
    const weightRatio = safeWeight / 70;

    kcal = Math.max(1400, Math.round((preset.kcal * bmrRatio) / 50) * 50);
    protein = Math.round((preset.protein * weightRatio) / 5) * 5;
    fats = Math.round((preset.fats * weightRatio) / 5) * 5;
    carbs = Math.max(80, Math.round(((kcal - protein * 4 - fats * 9) / 4) / 10) * 10);
  }

  const safeKcal = Math.max(1200, Math.min(8000, Math.round(Number.isFinite(kcal) ? kcal : 2200)));
  const safeProtein = Math.max(30, Math.min(400, Math.round(Number.isFinite(protein) ? protein : 140)));
  const safeFats = Math.max(25, Math.min(250, Math.round(Number.isFinite(fats) ? fats : 70)));
  const safeCarbs = Math.max(50, Math.min(1000, Math.round(Number.isFinite(carbs) ? carbs : 250)));
  const waterLiters = Math.max(1.2, Math.min(8.0, Math.round(safeWeight * 0.044 * 10) / 10));

  return {
    kcal: safeKcal,
    protein: safeProtein,
    fats: safeFats,
    carbs: safeCarbs,
    waterLiters,
    liftingBurnKcal: Math.max(0, Number.isFinite(liftingBurnKcal) ? liftingBurnKcal : 0),
    cardioBurnKcal: Math.max(0, Number.isFinite(cardioBurnKcal) ? cardioBurnKcal : 0),
    daysPerWeek,
  };
}

/**
 * Умный парсер программ из Excel (.xlsx), Google Таблиц (TSV), CSV или распознанного текста.
 * Поддерживает нумерацию (1, 2.), слитные форматы (4 × 6-8), время отдыха (3 мин / 90 с) и стартовый вес.
 */
function parseRestCellToSeconds(cell?: string): number | null {
  if (!cell) return null;
  const s = cell.trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  const mmss = s.match(/^(\d+):(\d{1,2})$/);
  if (mmss) return parseInt(mmss[1], 10) * 60 + parseInt(mmss[2], 10);
  if (s.includes('мин') || s.includes('min') || s.endsWith('м')) {
    const num = parseFloat(s);
    return Number.isFinite(num) ? Math.round(num * 60) : null;
  }
  if (s.includes('сек') || s.includes('sec') || s.endsWith('с') || s.endsWith('s')) {
    const num = parseFloat(s);
    return Number.isFinite(num) ? Math.round(num) : null;
  }
  return null;
}

function parseSetsAndRepsCell(cell: string): { sets: number; reps: string } | null {
  const cleaned = cell.trim().replace(/[×хxX*]/g, 'x');
  const m = cleaned.match(/^(\d+)\s*x\s*([\d]+(?:\s*[-–—]\s*\d+)?)/i);
  if (!m) return null;
  return {
    sets: Math.max(1, Math.min(12, parseInt(m[1], 10) || 3)),
    reps: m[2].replace(/\s+/g, '').replace(/[–—]/g, '-'),
  };
}

export function parseSpreadsheetProgram(
  programName: string,
  rawText: string
): ProgramTemplate | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return null;

  const daysMap: Map<string, ExerciseTemplate[]> = new Map();
  let currentDayName = 'День 1: Основной';

  lines.forEach((line, idx) => {
    const lowerLine = line.toLowerCase();
    if (
      (lowerLine.includes('упражнение') || lowerLine.includes('название')) &&
      (lowerLine.includes('подх') || lowerLine.includes('повт') || lowerLine.includes('отдых'))
    ) {
      return;
    }

    let cols = line.includes('\t')
      ? line.split('\t').map((c) => c.trim())
      : line.includes(';')
      ? line.split(';').map((c) => c.trim())
      : line.includes('|')
      ? line.split('|').map((c) => c.trim())
      : line.split(',').map((c) => c.trim());

    cols = cols.filter((c, i) => !(i === cols.length - 1 && c === ''));
    if (cols.length === 0) return;

    if (cols.length === 1) {
      const single = cols[0];
      if (/^(день|тренировка|неделя|блок|сплит|day|push|pull|legs|upper|lower|full)/i.test(single) || !/\d/.test(single)) {
        currentDayName = single;
        if (!daysMap.has(currentDayName)) daysMap.set(currentDayName, []);
        return;
      }
    }

    // Убираем ведущий столбец с порядковым номером (напр. "1", "2.", "№3")
    if (cols.length >= 3 && /^(№\s*)?\d+\.?$/.test(cols[0])) {
      cols = cols.slice(1);
    }

    if (cols.length >= 2) {
      if (cols.length >= 3 && /^(день|тренировка|day)/i.test(cols[0])) {
        currentDayName = cols[0];
        cols = cols.slice(1);
      }

      const exName = cols[0];
      if (!exName || /^[-—_=]+$/.test(exName)) return;

      let setsNum = 3;
      let repsStr = '8-12';
      let restSec = 120;
      let startWeight = '';

      const combined = parseSetsAndRepsCell(cols[1]);
      if (combined) {
        setsNum = combined.sets;
        repsStr = combined.reps;
        for (let c = 2; c < cols.length; c++) {
          const rSec = parseRestCellToSeconds(cols[c]);
          if (rSec !== null) {
            restSec = rSec;
          } else if (!startWeight && /\d/.test(cols[c])) {
            startWeight = cols[c].replace(/кг/gi, '').trim();
          }
        }
      } else {
        setsNum = Math.max(1, Math.min(12, parseInt(cols[1], 10) || 3));
        repsStr = (cols[2] || '8-12').replace(/[–—]/g, '-');
        for (let c = 3; c < cols.length; c++) {
          const rSec = parseRestCellToSeconds(cols[c]);
          if (rSec !== null) {
            restSec = rSec;
          } else if (!startWeight && /\d/.test(cols[c])) {
            startWeight = cols[c].replace(/кг/gi, '').trim();
          }
        }
      }

      if (!daysMap.has(currentDayName)) daysMap.set(currentDayName, []);
      daysMap.get(currentDayName)!.push({
        id: `imp_ex_${Date.now()}_${idx}`,
        name: exName,
        targetSets: setsNum,
        targetReps: repsStr,
        defaultReps: repsStr,
        baselineReps: repsStr,
        defaultWeight: startWeight,
        restSeconds: restSec,
        muscleGroup: inferMuscleGroup(exName),
      });
    }
  });

  const days: WorkoutDayTemplate[] = [];
  let dIdx = 0;
  daysMap.forEach((exercises, title) => {
    if (exercises.length === 0) return;
    const hasCardio = exercises.some((e) => e.isCardio);
    const finalExercises = hasCardio
      ? exercises
      : [
          ...exercises,
          {
            id: `imp_cardio_${Date.now()}_${dIdx}`,
            name: 'Кардио: Ходьба на дорожке в наклоне',
            targetSets: 1,
            targetReps: '20 мин',
            defaultReps: '20 мин',
            restSeconds: 60,
            isCardio: true,
            muscleGroup: 'cardio' as MuscleGroup,
          },
        ];

    days.push({
      id: `imp_day_${Date.now()}_${dIdx}`,
      title,
      subtitle: 'Импортированный тренировочный день',
      exercises: finalExercises,
    });
    dIdx += 1;
  });

  if (days.length === 0) return null;

  return {
    id: 'prog_imported_' + Date.now(),
    name: programName.trim() || 'Импортированная программа',
    description: 'Персональный план, распознанный из таблицы или фото.',
    days,
  };
}

export interface ExerciseHistoryPoint {
  date: string;
  weight: number;
  reps: number;
  minReps: number;
  avgReps: number;
  avgRir: number;
  setsCount: number;
  e1rm: number;
  label: string;
}

/** Returns the last up to 3 completed workout performances for an exercise (oldest -> newest), sorted chronologically. */
export function getExerciseRecentHistory3(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): ExerciseHistoryPoint[] {
  const normName = exerciseName.trim().toLocaleLowerCase('ru-RU');
  const sorted = [...sessions]
    .filter((s) => s.profileId === profileId)
    .sort((a, b) => new Date(b.finishedAt || b.startedAt).getTime() - new Date(a.finishedAt || a.startedAt).getTime());

  const points: ExerciseHistoryPoint[] = [];
  for (const s of sorted) {
    const match = (s.exercises || []).find(
      (ex) =>
        (exerciseId && ex.exerciseId === exerciseId) ||
        ex.name.trim().toLocaleLowerCase('ru-RU') === normName
    );
    if (!match) continue;
    const workSets = (match.sets || []).filter(
      (st) => st.completed && st.status !== 'W' && st.status !== 'drop'
    );
    if (!workSets.length) continue;

    let bestW = 0;
    for (const st of workSets) {
      const w = parseLocalizedNumber(st.weight) || 0;
      if (w > bestW) bestW = w;
    }

    const topSets = bestW > 0
      ? workSets.filter((st) => (parseLocalizedNumber(st.weight) || 0) >= bestW - 0.01)
      : workSets;
    const repsList = topSets.map((st) => parseLocalizedNumber(st.reps) || 0).filter((r) => r > 0);
    if (!repsList.length) continue;

    const maxR = Math.max(...repsList);
    const minR = Math.min(...repsList);
    const avgR = Math.round((repsList.reduce((a, b) => a + b, 0) / repsList.length) * 10) / 10;
    const rirList = topSets.map((st) => (typeof st.rir === 'number' ? st.rir : 1));
    const avgRir = Math.round((rirList.reduce((a, b) => a + b, 0) / rirList.length) * 10) / 10;
    const e1rm = bestW > 0 ? estimateOneRepMax(bestW, avgR) : avgR;

    const repsSpan = minR === maxR ? `${maxR}` : `${minR}-${maxR}`;
    points.push({
      date: s.finishedAt || s.startedAt,
      weight: bestW,
      reps: maxR,
      minReps: minR,
      avgReps: avgR,
      avgRir,
      setsCount: topSets.length,
      e1rm,
      label: bestW > 0 ? `${bestW}×${repsSpan}` : `${repsSpan}п`,
    });
    if (points.length >= 3) break;
  }
  return points.reverse();
}

export interface DoubleProgressionHint {
  nextWeight: number;
  nextReps: number;
  deltaKg: number;
  badgeText: string;
  kind: 'weight_up' | 'reps_up' | 'deload' | 'consolidate';
  actionable: boolean;
}

/**
 * Evidence-Based Strict Double Progression (Olympia Hypertrophy Standard):
 * 1. Deload alert if e1RM drops 2 consecutive sessions (>3% drop).
 * 2. Increase weight ONLY when ALL working sets hit the top of the rep range with RIR >= 0.5.
 * 3. Otherwise build lagging sets (+1 rep to minReps) until every working set hits top of range.
 * 4. If below minReps or grinding RIR 0, consolidate current weight cleanly at minReps (RIR 1-2).
 */
export function getSmartDoubleProgressionHint(
  recent3: ExerciseHistoryPoint[],
  targetReps: string,
  stepKg: number,
  targetSetsCount: number = 3
): DoubleProgressionHint | null {
  if (!recent3.length) return null;
  const last = recent3[recent3.length - 1];
  const range = parseTargetRepRange(targetReps);
  const minR = range.min;
  const maxR = range.max;
  const minSetsRequired = Math.max(2, Math.min(targetSetsCount || 3, 4));

  // 1. Проверка усталости / спада 2 тренировки подряд
  if (recent3.length === 3) {
    const [p0, p1, p2] = recent3;
    if (p0.e1rm > 0 && p2.e1rm < p1.e1rm && p1.e1rm < p0.e1rm && (p0.e1rm - p2.e1rm) / p0.e1rm >= 0.03) {
      const deloadW = last.weight > 0
        ? Math.max(stepKg, Math.round((last.weight * 0.9) / stepKg) * stepKg)
        : 0;
      return {
        nextWeight: deloadW,
        nextReps: minR,
        deltaKg: deloadW - last.weight,
        badgeText: deloadW > 0
          ? `⚠ Спад 2 треши: разгрузка ${deloadW} кг × ${minR}`
          : `⚠ Спад 2 треши: сбавь 1 рабочий сет`,
        kind: 'deload',
        actionable: deloadW > 0,
      };
    }
  }

  // Если шаг веса большой относительно рабочего веса (>12%), просим +1 запасной повтор перед скачком
  const bigJump = last.weight > 0 && stepKg / last.weight > 0.12;
  const reqRepsForJump = bigJump ? maxR + 1 : maxR;

  // 2. Все рабочие подходы закрыты на верх диапазона с контролем техники (RIR >= 0.5) -> +вес и сброс в низ диапазона
  if (
    last.weight > 0 &&
    last.setsCount >= minSetsRequired &&
    last.minReps >= reqRepsForJump &&
    last.avgRir >= 0.5
  ) {
    const nextW = Math.round((last.weight + stepKg) * 10) / 10;
    return {
      nextWeight: nextW,
      nextReps: minR,
      deltaKg: stepKg,
      badgeText: `↑ Повышай вес: ${nextW} кг × ${minR} (+${stepKg} кг)`,
      kind: 'weight_up',
      actionable: true,
    };
  }

  // 3. Вес закрыт по повторам, но в грязный отказ (RIR 0) -> закрепить чище перед повышением
  if (last.weight > 0 && last.minReps >= reqRepsForJump && last.avgRir < 0.5) {
    return {
      nextWeight: last.weight,
      nextReps: maxR,
      deltaKg: 0,
      badgeText: `● Закрепи ${last.weight} кг × ${maxR} чище (RIR 1)`,
      kind: 'consolidate',
      actionable: true,
    };
  }

  // 4. Подходы в рабочем диапазоне, но не все дотянуты до верха -> выравниваем отстающие сеты (+1 повтор)
  if (last.minReps >= minR) {
    const nextR = Math.min(reqRepsForJump, Math.round(last.minReps + 1));
    return {
      nextWeight: last.weight,
      nextReps: nextR,
      deltaKg: 0,
      badgeText: last.minReps < last.reps
        ? `→ Выровняй все сеты: ${last.weight > 0 ? `${last.weight} кг × ` : ''}${nextR}`
        : `→ Добей +1 повт: ${last.weight > 0 ? `${last.weight} кг × ` : ''}${nextR}`,
      kind: 'reps_up',
      actionable: true,
    };
  }

  // 5. Ниже нижней границы -> держим вес и добираем базу
  return {
    nextWeight: last.weight,
    nextReps: minR,
    deltaKg: 0,
    badgeText: `● Закрепи базу: ${last.weight > 0 ? `${last.weight} кг × ` : ''}${minR} (RIR 1-2)`,
    kind: 'consolidate',
    actionable: true,
  };
}
