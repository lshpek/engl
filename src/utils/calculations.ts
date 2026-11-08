import { WorkoutSessionLog, MuscleGroup, PerformedSet, GoalType, ProgramTemplate, ExerciseTemplate, GenderType } from '../types';
import { GOAL_LABELS } from '../constants/theme';
import { CARDIO_FINISHER_TEMPLATE } from '../constants/defaultPrograms';

function parseLocalizedNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(',', '.');
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeExerciseName(value: string): string {
  return value.trim().toLocaleLowerCase('ru-RU').replace(/\s+/g, ' ');
}

function sessionTime(value: string): number {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : 0;
}

function isCompletedWorkingSet(set: PerformedSet): boolean {
  return set.completed === true && set.status !== 'W' && set.status !== 'drop';
}

/**
 * Epley is a rough estimate, not a measured 1RM. It is intentionally limited
 * to 1–10 reps; high-rep sets are too noisy and can create misleading records.
 */
export function calculateEpley1RM(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 ||
      !Number.isInteger(reps) || reps < 1 || reps > 10) return 0;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function formatRestTime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function findMatchingExercise(
  session: WorkoutSessionLog,
  exerciseName: string,
  exerciseId?: string
) {
  if (exerciseId) {
    const byId = session.exercises.find((exercise) => exercise.exerciseId === exerciseId);
    if (byId) return byId;
  }
  return session.exercises.find(
    (exercise) => normalizeExerciseName(exercise.name) === normalizeExerciseName(exerciseName)
  );
}

function getExerciseSessions(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): { session: WorkoutSessionLog; exercise: WorkoutSessionLog['exercises'][number] }[] {
  const profileSessions = (Array.isArray(sessions) ? sessions : [])
    .filter((session) => session.profileId === profileId && sessionTime(session.finishedAt) > 0)
    .sort((a, b) => sessionTime(b.finishedAt) - sessionTime(a.finishedAt));

  // Prefer stable exercise IDs (they distinguish Monday/Friday variants of the
  // same movement). Fall back to the normalized name for old or imported logs.
  const exactIdExists = !!exerciseId && profileSessions.some((session) =>
    session.exercises.some((exercise) => exercise.exerciseId === exerciseId)
  );

  return profileSessions.flatMap((session) => {
    const exercise = exactIdExists
      ? session.exercises.find((candidate) => candidate.exerciseId === exerciseId)
      : findMatchingExercise(session, exerciseName);
    return exercise ? [{ session, exercise }] : [];
  });
}

function getValidCompletedSets(exercise: WorkoutSessionLog['exercises'][number]) {
  return [...(exercise.sets || [])]
    .filter((set) => isCompletedWorkingSet(set))
    .sort((a, b) => a.setNumber - b.setNumber)
    .filter((set) => {
      const weight = parseLocalizedNumber(set.weight);
      const reps = parseLocalizedNumber(set.reps);
      return weight !== null && weight >= 0 && reps !== null && reps >= 1 && Number.isInteger(reps);
    });
}

export function getPreviousExerciseSets(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): { weight: string; reps: string }[] {
  // Ignore a later session where the exercise was skipped completely. Otherwise
  // blank inputs from that session would hide the last useful working data.
  const latestWithWork = getExerciseSessions(sessions, profileId, exerciseName, exerciseId)
    .map((entry) => ({ entry, sets: getValidCompletedSets(entry.exercise) }))
    .find((entry) => entry.sets.length > 0);
  if (!latestWithWork) return [];
  return latestWithWork.sets.map((set) => ({
    weight: String(set.weight),
    reps: String(set.reps),
  }));
}

export function getHistoricalBest1RM(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): number {
  let best = 0;
  getExerciseSessions(sessions, profileId, exerciseName, exerciseId).forEach(({ exercise }) => {
    if (exercise.isCardio) return;
    getValidCompletedSets(exercise).forEach((set) => {
      const externalWeight = parseLocalizedNumber(set.weight) ?? 0;
      const bodyWeight = exercise.usesBodyweight ? Math.max(0, Number(exercise.bodyWeightAtSession) || 0) : 0;
      const totalLoad = externalWeight + bodyWeight;
      const reps = parseLocalizedNumber(set.reps) ?? 0;
      const estimate = calculateEpley1RM(totalLoad, reps);
      if (estimate > best) best = estimate;
    });
  });
  return best;
}

function parseRepRange(targetRepsStr: string): { min: number; max: number } {
  const text = String(targetRepsStr || '').trim().replace(/,/g, '.');
  const range = text.match(/(\d+)\s*[-–—]\s*(\d+)/);
  if (range) {
    const first = Number(range[1]);
    const second = Number(range[2]);
    if (first > 0 && second >= first) return { min: first, max: second };
  }
  const single = Number(text);
  return Number.isInteger(single) && single > 0
    ? { min: single, max: single }
    : { min: 8, max: 12 };
}

function nextLoadIncrement(weight: number, weightLabel: string, usesBodyweight: boolean): number {
  if (usesBodyweight) return 1.25;
  if (/гантел|на руку|\/\s*рука|одной рукой/i.test(weightLabel)) return 1;
  if (/штанг|barbell/i.test(weightLabel)) return 2.5;
  if (/блок|тренаж|machine|cable/i.test(weightLabel)) return weight >= 20 ? 2.5 : 1.25;
  if (weight >= 25) return 2.5;
  if (weight >= 10) return 1.25;
  return 0.5;
}

function progressionDecisionForSets(
  rawSets: PerformedSet[] | { weight: string; reps: string }[],
  targetRepsStr: string,
  weightLabel = '',
  targetSets = 3,
  usesBodyweight = false
): { badge: string; suggestedWeight?: string; isWeightUp: boolean } | null {
  const plannedSets = Math.max(1, Math.floor(targetSets || 3));
  const { min, max } = parseRepRange(targetRepsStr);
  const valid = [...(rawSets || [])]
    .filter((set) => {
      const weight = parseLocalizedNumber(set.weight);
      const reps = parseLocalizedNumber(set.reps);
      if (weight === null || weight < 0 || reps === null || reps < 1 || !Number.isInteger(reps)) return false;
      if ('completed' in set && set.completed !== true) return false;
      if ('status' in set && (set.status === 'W' || set.status === 'drop')) return false;
      return true;
    })
    .slice(0, plannedSets);

  if (valid.length < plannedSets) {
    return {
      badge: `В предыдущей тренировке записано ${valid.length} из ${plannedSets} рабочих подходов. Сначала выполни запланированные подходы; увеличение пока не предлагается.`,
      isWeightUp: false,
    };
  }

  const weights = valid.map((set) => parseLocalizedNumber(set.weight) ?? 0);
  const reps = valid.map((set) => parseLocalizedNumber(set.reps) ?? 0);
  if (weights.some((weight) => Math.abs(weight - weights[0]) >= 0.05)) {
    return {
      badge: 'В рабочих подходах использовались разные веса. Повтори нагрузку стабильнее, чтобы прогресс можно было сравнить корректно.',
      isWeightUp: false,
    };
  }

  if (reps.some((count) => count < min)) {
    return {
      badge: `Часть подходов ниже нижней границы (${min}). Сохрани текущий вес и сначала закрепи целевой диапазон.`,
      isWeightUp: false,
    };
  }

  if (hasFailureOrZeroRir(valid as PerformedSet[])) {
    return {
      badge: 'Один или несколько подходов выполнены до отказа. Не увеличивай вес автоматически; сначала повтори результат с запасом.',
      isWeightUp: false,
    };
  }

  const allSetsAtTop = reps.every((count) => count >= max);
  const currentWeight = weights[0];
  if (!allSetsAtTop) {
    const average = reps.reduce((sum, value) => sum + value, 0) / reps.length;
    const nextTarget = Math.min(max, Math.max(min, Math.ceil(average + 1)));
    return {
      badge: `Оставь ${currentWeight} кг и постепенно добавь повторения. Ближайший ориентир — около ${nextTarget} повторений в подходе.`,
      isWeightUp: false,
    };
  }

  if (currentWeight === 0 && !usesBodyweight) {
    return {
      badge: `Все подходы достигли ${max} повторений. Укажи фактическую нагрузку, чтобы рассчитать следующий шаг.`,
      isWeightUp: false,
    };
  }

  const increment = nextLoadIncrement(currentWeight, weightLabel, usesBodyweight);
  const nextWeight = Math.round((currentWeight + increment) * 100) / 100;
  const unit = /гантел|на руку|\/\s*рука/i.test(weightLabel) ? ' кг на руку' : ' кг';
  return {
    badge: `Все ${plannedSets} подходов достигли верхней границы (${max}). После подтверждения результата на двух тренировках следующий небольшой шаг — ${nextWeight}${unit}.`,
    suggestedWeight: String(nextWeight),
    isWeightUp: true,
  };
}

function hasFailureOrZeroRir(sets: PerformedSet[]): boolean {
  return sets.some((set) => set.status === 'F' || (typeof set.rir === 'number' && set.rir <= 0));
}

function sumReps(sets: PerformedSet[]): number {
  return sets.reduce((sum, set) => sum + (parseLocalizedNumber(set.reps) ?? 0), 0);
}

function allSameLoad(sets: PerformedSet[]): boolean {
  if (sets.length < 1) return false;
  const loads = sets.map((set) => parseLocalizedNumber(set.weight));
  return loads.every((load) => load !== null && Math.abs(load - (loads[0] as number)) < 0.05);
}

/**
 * Double progression with a conservative confirmation rule:
 * a load increase is suggested only after two consecutive completed exposures
 * at the same load, with every prescribed working set in range and no failure.
 * Warm-ups, drop sets, skipped exercises and partial sessions are ignored.
 */
export function getProgressionAdviceForExercise(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId: string | undefined,
  targetReps: string,
  weightLabel: string,
  targetSets: number,
  usesBodyweight = false
): { badge: string; suggestedWeight?: string; isWeightUp: boolean } | null {
  const plannedSets = Math.max(1, Math.floor(targetSets || 3));
  const { min } = parseRepRange(targetReps);
  const exposures = getExerciseSessions(sessions, profileId, exerciseName, exerciseId)
    .map(({ session, exercise }) => ({ session, exercise, sets: getValidCompletedSets(exercise) }))
    .filter((entry) => entry.sets.length >= plannedSets);

  if (exposures.length === 0) return null;

  const latest = exposures[0];
  const latestSets = latest.sets.slice(0, plannedSets);
  const advice = progressionDecisionForSets(latestSets, targetReps, weightLabel, plannedSets, usesBodyweight);
  if (!advice || !advice.isWeightUp) return advice;

  if (hasFailureOrZeroRir(latestSets)) {
    return {
      badge: 'Не увеличивай вес автоматически: последний подход был отмечен как отказ или без запаса. Сначала повтори результат с контролируемой техникой.',
      isWeightUp: false,
    };
  }

  const previous = exposures[1];
  if (!previous) {
    return {
      badge: 'Ты впервые достиг верхней границы повторений. Закрепи этот результат ещё на одной полноценной тренировке с тем же весом перед увеличением.',
      isWeightUp: false,
    };
  }

  const previousSets = previous.sets.slice(0, plannedSets);
  const previousReps = previousSets.map((set) => parseLocalizedNumber(set.reps) ?? 0);
  const previousIsInRange = previousReps.every((reps) => reps >= min);
  const sameLoadAcrossSessions = allSameLoad(latestSets) && allSameLoad(previousSets) &&
    Math.abs((parseLocalizedNumber(latestSets[0].weight) ?? 0) - (parseLocalizedNumber(previousSets[0].weight) ?? 0)) < 0.05;

  if (!sameLoadAcrossSessions || !previousIsInRange || hasFailureOrZeroRir(previousSets)) {
    return {
      badge: 'Верхняя граница достигнута. Повтори текущий вес ещё раз: предыдущая тренировка была с другой нагрузкой или не все подходы были в целевом диапазоне.',
      isWeightUp: false,
    };
  }

  if (sumReps(latestSets) < sumReps(previousSets)) {
    return {
      badge: 'Общее количество повторений снизилось относительно предыдущей тренировки. Сохрани вес и проверь восстановление, сон и технику.',
      isWeightUp: false,
    };
  }

  return advice;
}

/** Backward-compatible single-session helper used by legacy callers. */
export function getSmartProgressionAdvice(
  prevSets: { weight: string; reps: string }[],
  targetRepsStr: string,
  weightLabel: string = '',
  targetSets: number = 3,
  usesBodyweight = false
): { badge: string; suggestedWeight?: string; isWeightUp: boolean } | null {
  return progressionDecisionForSets(prevSets, targetRepsStr, weightLabel, targetSets, usesBodyweight);
}

/**
 * Plateau warning uses four completed exposures, not arbitrary recent sessions.
 * It only evaluates low-rep strength estimates (1–10 reps); high-rep sets are
 * deliberately excluded because an estimated 1RM would be misleading there.
 */
export function detectExercisePlateau(
  sessions: WorkoutSessionLog[],
  profileId: string,
  exerciseName: string,
  exerciseId?: string
): string | null {
  const exposures = getExerciseSessions(sessions, profileId, exerciseName, exerciseId)
    .map(({ exercise }) => ({ exercise, sets: getValidCompletedSets(exercise) }))
    .filter((entry) => !entry.exercise.isCardio && entry.sets.length > 0)
    .slice(0, 4);
  if (exposures.length < 4) return null;

  const estimates = exposures.map(({ exercise, sets }) => Math.max(0, ...sets.map((set) => {
    const externalWeight = parseLocalizedNumber(set.weight) ?? 0;
    const bodyWeight = exercise.usesBodyweight ? Math.max(0, Number(exercise.bodyWeightAtSession) || 0) : 0;
    const reps = parseLocalizedNumber(set.reps) ?? 0;
    return calculateEpley1RM(externalWeight + bodyWeight, reps);
  })));

  if (estimates.some((value) => value <= 0)) return null;
  const best = Math.max(...estimates);
  const worst = Math.min(...estimates);
  const latest = estimates[0];
  const spread = best > 0 ? (best - worst) / best : 1;
  if (spread <= 0.025 && latest <= best * 1.005) {
    return 'Силовой показатель почти не меняется в четырёх последних тренировках. Не повышай нагрузку автоматически: проверь восстановление, технику и качество выполнения.';
  }
  return null;
}

export function buildWarmupSets(
  workingWeight: number,
  exerciseId: string,
  usesBodyweight: boolean = false
): PerformedSet[] {
  const safeWeight = Number.isFinite(workingWeight) && workingWeight > 0 ? workingWeight : 0;

  // Bodyweight movements must never receive fabricated 30–60 kg warm-up loads.
  // Use unloaded, low-rep rehearsal sets instead.
  if (usesBodyweight && safeWeight === 0) {
    return [5, 3].map((reps, index) => ({
      id: `${exerciseId}_warmup_${index + 1}_${Date.now()}_${index}`,
      setNumber: index + 1,
      status: 'W',
      weight: '0',
      reps: String(reps),
      rir: 4,
      completed: false,
    }));
  }

  // If no working load is known, do not invent one. The user can add warm-ups
  // after entering the actual working weight.
  if (safeWeight <= 0) return [];

  const step = safeWeight >= 25 ? 2.5 : safeWeight >= 10 ? 1 : 0.5;
  const roundDown = (value: number) => Math.floor((value + 1e-8) / step) * step;
  const candidates = [0.5, 0.7, 0.85]
    .map((ratio) => Math.min(safeWeight, roundDown(safeWeight * ratio)))
    .filter((value, index, values) => value > 0 && value < safeWeight && values.indexOf(value) === index);
  const repPlan = candidates.length === 3 ? [8, 5, 3] : candidates.length === 2 ? [8, 5] : [5];

  return candidates.map((weight, index) => ({
    id: `${exerciseId}_warmup_${index + 1}_${Date.now()}_${index}`,
    setNumber: index + 1,
    status: 'W',
    weight: String(Math.round(weight * 100) / 100),
    reps: String(repPlan[index]),
    rir: 3,
    completed: false,
  }));
}

/**
 * Оценка энергопотребности. Для пользователей 9–18 лет используется EER-формула
 * National Academies; дни силовых и включённое кардио учитываются как недельная
 * средняя добавка, а не как расход одной тренировки каждый день.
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
  creatineGrams: number;
  waterLiters: number;
  liftingBurnKcal: number;
  cardioBurnKcal: number;
  daysPerWeek: number;
} {
  const safeWeight = Math.max(25, weight || 72);
  const safeHeightM = Math.max(1.2, height / 100 || 1.75);
  const safeAge = Math.max(9, age || 16);
  const daysPerWeek = Math.max(0, Math.min(7, activeProgram?.days.length || 3));
  const avgSetsPerDay = activeProgram && activeProgram.days.length > 0
    ? activeProgram.days.reduce((acc, day) => acc + day.exercises
        .filter((exercise) => !exercise.isCardio)
        .reduce((sum, exercise) => sum + (exercise.targetSets || 3), 0), 0) / activeProgram.days.length
    : 22;

  // Лёгкая/средняя повседневная активность. Тренировочный расход добавляется отдельно.
  const pa = 1.13;
  let dailyBase: number;
  if (safeAge <= 18) {
    dailyBase = gender === 'female'
      ? 135.3 - 30.8 * safeAge + pa * (10 * safeWeight + 934 * safeHeightM) + 25
      : 88.5 - 61.9 * safeAge + pa * (26.7 * safeWeight + 903 * safeHeightM) + 25;
  } else {
    const bmr = gender === 'female'
      ? 10 * safeWeight + 6.25 * height - 5 * safeAge - 161
      : 10 * safeWeight + 6.25 * height - 5 * safeAge + 5;
    dailyBase = bmr * pa;
  }

  const liftingSessionBurn = Math.round(avgSetsPerDay * 13.2);
  const liftingBurnKcal = Math.round(liftingSessionBurn * daysPerWeek / 7);
  const cardioSessionBurn = cardioEnabled ? Math.round(safeWeight * 2.3) : 0;
  const cardioBurnKcal = Math.round(cardioSessionBurn * daysPerWeek / 7);

  // Для несовершеннолетних не создаём автоматический дефицит или большой профицит.
  // Калорийность — стартовая оценка, затем сверяется с 2–3-недельной динамикой.
  const goalAdjustment = safeAge < 18 ? 0 : (goal === 'mass' ? 150 : goal === 'strength' ? 75 : goal === 'cut' ? -250 : 0);
  const kcal = Math.max(1800, Math.round((dailyBase + liftingBurnKcal + cardioBurnKcal + goalAdjustment) / 25) * 25);
  const protein = Math.round(safeWeight * (safeAge < 18 ? 1.8 : 1.7));
  const fats = Math.round((safeWeight * 1.32) / 5) * 5;
  const carbs = Math.max(100, Math.round((kcal - protein * 4 - fats * 9) / 4));
  const creatineGrams = safeAge < 18 ? 0 : 5;
  const waterLiters = Math.round(safeWeight * 0.044 * 10) / 10;

  return {
    kcal,
    protein,
    fats,
    carbs,
    creatineGrams,
    waterLiters,
    liftingBurnKcal,
    cardioBurnKcal,
    daysPerWeek,
  };
}

/**
 * Парсер программ из скопированных таблиц Google Sheets / Excel (TSV) или CSV.
 * Автоматически добавляет 20 мин кардио в конец каждого тренировочного дня.
 */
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
    // Пропускаем строку заголовка если она содержит слово "Упражнение"
    if (
      line.toLowerCase().includes('упражнение') &&
      (line.toLowerCase().includes('подх') || line.toLowerCase().includes('отдых'))
    ) {
      return;
    }

    // Разделитель: табуляция (Google Sheets / Excel copy-paste), точка с запятой или запятая
    const cols = line.includes('	')
      ? line.split('	').map((c) => c.trim())
      : line.includes(';')
      ? line.split(';').map((c) => c.trim())
      : line.split(',').map((c) => c.trim());

    // Если всего 1 колонка (например "Понедельник: жим"), считаем заголовком нового дня
    if (cols.length === 1 || (cols.length === 2 && !/\d/.test(cols[1]))) {
      currentDayName = cols[0].replace(/^📅\s*/, '').trim() || `День ${daysMap.size + 1}`;
      if (!daysMap.has(currentDayName)) {
        daysMap.set(currentDayName, []);
      }
      return;
    }

    // Если 4+ колонок: [День, Упражнение, Сеты×Повторы, Отдых] или [№, Упражнение, Сеты×Повторы, Отдых]
    let dayTitle = currentDayName;
    let exName = '';
    let setsRepsRaw = '3x8-12';
    let restRaw = '120';

    if (cols.length >= 4) {
      const firstIsNumber = /^\d+[а-яa-z]?$/i.test(cols[0]);
      if (firstIsNumber) {
        exName = cols[1];
        setsRepsRaw = cols[2];
        restRaw = cols[3];
      } else {
        dayTitle = cols[0] || currentDayName;
        exName = cols[1];
        setsRepsRaw = cols[2];
        restRaw = cols[3];
      }
    } else if (cols.length === 3) {
      exName = cols[0];
      setsRepsRaw = cols[1];
      restRaw = cols[2];
    } else if (cols.length === 2) {
      exName = cols[0];
      setsRepsRaw = cols[1];
    }

    if (!exName) return;

    let targetSets = 3;
    let targetReps = '8-12';
    const srMatch = setsRepsRaw.match(/(\d+)\s*[xх×*]\s*([0-9\-–]+)/i);
    if (srMatch) {
      targetSets = parseInt(srMatch[1], 10) || 3;
      targetReps = srMatch[2];
    } else if (/^\d+$/.test(setsRepsRaw)) {
      targetSets = parseInt(setsRepsRaw, 10) || 3;
    }

    let restSeconds = 120;
    const restLower = restRaw.toLowerCase();
    if (restLower.includes('мин')) {
      const num = parseFloat(restLower.replace(',', '.')) || 2;
      restSeconds = Math.round(num * 60);
    } else {
      const secNum = parseInt(restLower.replace(/\D/g, ''), 10);
      if (secNum > 0) {
        restSeconds = secNum <= 10 ? secNum * 60 : secNum;
      }
    }

    if (!daysMap.has(dayTitle)) {
      daysMap.set(dayTitle, []);
    }

    daysMap.get(dayTitle)!.push({
      id: `imp_ex_${Date.now()}_${idx}`,
      name: exName,
      muscleGroup: inferMuscleGroup(exName),
      targetSets,
      targetReps,
      restSeconds,
    });
  });

  if (daysMap.size === 0) return null;

  const days = Array.from(daysMap.entries()).map(([title, exList], dIdx) => ({
    id: `imp_day_${Date.now()}_${dIdx}`,
    title,
    subtitle: 'Импортировано из таблицы + 20 мин кардио под наклоном',
    exercises: [
      ...exList,
      {
        id: `imp_cardio_${Date.now()}_${dIdx}`,
        ...CARDIO_FINISHER_TEMPLATE,
      },
    ],
  }));

  return {
    id: `prog_excel_${Date.now()}`,
    name: programName.trim() || 'Импортированная программа (Excel / Sheets)',
    description: `Загружено из таблицы (${days.length} дн.) с учётом кардио и расхода КБЖУ.`,
    isDefault: false,
    days,
  };
}

export function calculateBarbellPlates(
  totalWeight: number,
  barWeight: number = 20
): { perSide: number[]; remainder: number } {
  if (totalWeight <= barWeight) return { perSide: [], remainder: 0 };
  let sideWeight = (totalWeight - barWeight) / 2;
  const availablePlates = [25, 20, 15, 10, 5, 2.5, 1.25];
  const result: number[] = [];

  for (const plate of availablePlates) {
    while (sideWeight >= plate - 0.001) {
      result.push(plate);
      sideWeight = Math.round((sideWeight - plate) * 100) / 100;
    }
  }
  return { perSide: result, remainder: sideWeight };
}

export function inferMuscleGroup(name: string, explicit?: MuscleGroup): MuscleGroup {
  if (explicit) return explicit;
  const lower = name.toLocaleLowerCase('ru-RU');

  if (lower.includes('кардио') || lower.includes('дорожк') || lower.includes('эллипс') || lower.includes('велотрен')) return 'cardio';
  if (lower.includes('разгибан') || lower.includes('трицепс') || lower.includes('француз')) return 'triceps';
  if (lower.includes('сгибан') || lower.includes('молотк') || lower.includes('бицепс')) return 'biceps';
  if (lower.includes('боковые') || lower.includes('дельт') || lower.includes('жим стоя') ||
      lower.includes('жим сидя с гантел') || lower.includes('заднюю дельту') ||
      lower.includes('задняя дельта') || lower.includes('face pull')) return 'shoulders';
  if (lower.includes('жим гантел') || lower.includes('жим от груди') || lower.includes('брусья') ||
      lower.includes('груд') || lower.includes('отжиман')) return 'chest';
  if (lower.includes('подтягив') || lower.includes('тяга') || lower.includes('верхнего блока') ||
      lower.includes('широчайш') || lower.includes('греб')) return 'back';
  if (lower.includes('ног') || lower.includes('румынск') || lower.includes('присед') ||
      lower.includes('бедр') || lower.includes('икр')) return 'legs';
  if (lower.includes('скручив') || lower.includes('пресс') || lower.includes('подъём ног') ||
      lower.includes('подъем ног')) return 'abs';
  return 'abs';
}

/**
 * Ненавязчивый премиальный микро-звук тактильного клика и завершения таймера (Web Audio API)
 */
export function playUiFeedbackSound(type: 'tap' | 'startSet' | 'finishSet' | 'timerDone'): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = (window as any).__ironAudioCtx || new AudioCtx();
    (window as any).__ironAudioCtx = ctx;

    const playTone = (freq: number, startOffset: number, duration: number, gainVal: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };

    if (type === 'tap') {
      playTone(540, 0, 0.035, 0.045);
    } else if (type === 'startSet') {
      playTone(620, 0, 0.06, 0.07);
      playTone(820, 0.05, 0.08, 0.07);
    } else if (type === 'finishSet') {
      playTone(740, 0, 0.07, 0.08);
      playTone(987.77, 0.06, 0.12, 0.09);
    } else if (type === 'timerDone') {
      playTone(880, 0, 0.14, 0.16);
      playTone(1174.66, 0.16, 0.24, 0.18);
    }
  } catch {
    // ignore audio context restrictions
  }
}

export function playRestFinishedSound(): void {
  playUiFeedbackSound('timerDone');
}
