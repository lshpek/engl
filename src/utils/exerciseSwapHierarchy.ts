import { GoalType, JointFlagKey, MuscleGroup } from '../types';
import { inferMuscleGroup } from './calculations';
import { getJointRiskForExercise } from './jointProtection';

interface RankedExerciseDef {
  name: string;
  /** Base biomechanical efficacy score (1-100) for hypertrophy/mass */
  mass: number;
  /** Efficacy for pure strength */
  strength: number;
  /** Efficacy for cut/recomp/maintenance (high SFR, low systemic fatigue) */
  sfr: number;
}

const HIERARCHY_BY_MUSCLE: Record<MuscleGroup, RankedExerciseDef[]> = {
  chest: [
    { name: 'Жим гантелей на наклонной скамье 30°', mass: 98, strength: 88, sfr: 94 },
    { name: 'Жим от груди в тренажёре (Хаммер)', mass: 95, strength: 86, sfr: 97 },
    { name: 'Жим в Смите на наклонной скамье 30°', mass: 94, strength: 90, sfr: 95 },
    { name: 'Жим штанги лёжа на горизонтальной скамье', mass: 91, strength: 99, sfr: 82 },
    { name: 'Брусья с весом, корпус вперёд', mass: 90, strength: 92, sfr: 85 },
    { name: 'Сведение рук в кроссовере / бабочке', mass: 86, strength: 68, sfr: 96 },
    { name: 'Жим гантелей на горизонтальной скамье', mass: 89, strength: 87, sfr: 88 },
    { name: 'Отжимания от пола с доп. весом / паузой', mass: 78, strength: 74, sfr: 84 },
  ],
  back: [
    { name: 'Подтягивания широким хватом с весом', mass: 97, strength: 96, sfr: 89 },
    { name: 'Тяга верхнего блока широким/нейтральным хватом', mass: 95, strength: 84, sfr: 96 },
    { name: 'Тяга в тренажёре с упором груди (Хаммер)', mass: 96, strength: 88, sfr: 98 },
    { name: 'Тяга Т-грифа с упором груди', mass: 94, strength: 92, sfr: 92 },
    { name: 'Тяга горизонтального блока к поясу', mass: 91, strength: 82, sfr: 93 },
    { name: 'Тяга гантели одной рукой с упором', mass: 90, strength: 85, sfr: 90 },
    { name: 'Тяга штанги в наклоне', mass: 88, strength: 95, sfr: 76 },
    { name: 'Пуловер на верхнем блоке с канатом', mass: 83, strength: 65, sfr: 92 },
  ],
  shoulders: [
    { name: 'Отведения в стороны на нижнем блоке', mass: 98, strength: 70, sfr: 99 },
    { name: 'Махи гантелями в стороны (плоскость лопатки)', mass: 95, strength: 72, sfr: 96 },
    { name: 'Жим гантелей сидя (80°)', mass: 93, strength: 91, sfr: 88 },
    { name: 'Жим в тренажёре Хаммер на плечи', mass: 92, strength: 88, sfr: 94 },
    { name: 'Обратная бабочка (задняя дельта)', mass: 90, strength: 66, sfr: 96 },
    { name: 'Тяга каната к лицу (Face Pull)', mass: 87, strength: 65, sfr: 95 },
    { name: 'Армейский жим штанги стоя', mass: 85, strength: 98, sfr: 74 },
  ],
  biceps: [
    { name: 'Сгибания рук с гантелями на наклонной скамье', mass: 98, strength: 80, sfr: 97 },
    { name: 'Сгибания на скамье Скотта (EZ-гриф / тренажёр)', mass: 96, strength: 84, sfr: 96 },
    { name: 'Байесовские сгибания на нижнем блоке', mass: 95, strength: 76, sfr: 98 },
    { name: 'Подъём EZ-штанги на бицепс стоя', mass: 92, strength: 94, sfr: 88 },
    { name: 'Молотки с гантелями (нейтральный хват)', mass: 90, strength: 88, sfr: 92 },
    { name: 'Подтягивания обратным хватом с весом', mass: 88, strength: 95, sfr: 80 },
  ],
  triceps: [
    { name: 'Разгибания рук из-за головы на блоке с канатом', mass: 98, strength: 78, sfr: 98 },
    { name: 'Разгибания на верхнем блоке с канатом', mass: 95, strength: 80, sfr: 96 },
    { name: 'Французский жим EZ-штангой лёжа', mass: 94, strength: 88, sfr: 86 },
    { name: 'Жим узким хватом в Смите / штангой', mass: 90, strength: 96, sfr: 82 },
    { name: 'Отжимания на брусьях (узко, корпус ровно)', mass: 91, strength: 94, sfr: 84 },
    { name: 'Разгибание одной рукой в кроссовере', mass: 88, strength: 72, sfr: 94 },
  ],
  legs: [
    { name: 'Гакк-приседания в тренажёре', mass: 98, strength: 90, sfr: 95 },
    { name: 'Жим ногами в платформе (глубокая амплитуда)', mass: 95, strength: 91, sfr: 94 },
    { name: 'Приседания со штангой на спине', mass: 93, strength: 99, sfr: 76 },
    { name: 'Румынская тяга с гантелями / штангой', mass: 95, strength: 94, sfr: 86 },
    { name: 'Болгарские выпады с гантелями', mass: 92, strength: 84, sfr: 85 },
    { name: 'Сгибание ног сидя в тренажёре', mass: 91, strength: 74, sfr: 97 },
    { name: 'Разгибание ног сидя в тренажёре', mass: 89, strength: 72, sfr: 96 },
    { name: 'Подъёмы на носки стоя в тренажёре', mass: 86, strength: 75, sfr: 94 },
  ],
  abs: [
    { name: 'Скручивания на верхнем блоке с канатом (молитва)', mass: 98, strength: 88, sfr: 97 },
    { name: 'Подъёмы ног в висе на турнике', mass: 96, strength: 92, sfr: 91 },
    { name: 'Скручивания в тренажёре на пресс', mass: 94, strength: 86, sfr: 96 },
    { name: 'Скручивания на наклонной скамье с диском', mass: 91, strength: 84, sfr: 93 },
    { name: 'Ролик для пресса (Ab Wheel)', mass: 90, strength: 94, sfr: 86 },
    { name: 'Подъёмы коленей в упоре на локтях (капитанский стул)', mass: 87, strength: 78, sfr: 92 },
    { name: 'Планка с доп. весом / RKC-планка', mass: 80, strength: 84, sfr: 88 },
  ],
  cardio: [
    { name: 'Ходьба в гору на дорожке (наклон 10–12%)', mass: 95, strength: 80, sfr: 98 },
    { name: 'Эллиптический тренажёр (средний темп)', mass: 90, strength: 75, sfr: 95 },
    { name: 'Велотренажёр (зона 2)', mass: 88, strength: 75, sfr: 96 },
    { name: 'Степпер (подъём по лестнице)', mass: 92, strength: 82, sfr: 90 },
    { name: 'Гребной тренажёр', mass: 89, strength: 85, sfr: 88 },
  ],
};

const STOP_WORDS = new Set([
  'на', 'в', 'с', 'со', 'к', 'от', 'по', 'под', 'из', 'за', 'для', 'и', 'или',
  'скамье', 'скамья', 'углом', 'угол', 'лежа', 'стоя', 'сидя', 'тренажере', 'тренажер',
  'хват', 'хватом', 'руками', 'рук', 'рукой', 'весом', 'доп',
]);

function normalizeTokens(name: string): string[] {
  return String(name || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[0-9]+\s*°?/g, ' ')
    .replace(/[^a-zа-я0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function stemToken(t: string): string {
  return t.length > 5 ? t.slice(0, 5) : t;
}

/**
 * Strict semantic check: returns true if two exercise names refer to the SAME exercise
 * (prevents offering "Жим гантелей на наклонной 30°" as a replacement for "Наклонный жим гантелей").
 */
export function isSameExerciseName(a: string, b: string): boolean {
  const lowA = String(a || '').toLowerCase().replace(/ё/g, 'е').trim();
  const lowB = String(b || '').toLowerCase().replace(/ё/g, 'е').trim();
  if (!lowA || !lowB) return false;
  if (lowA === lowB) return true;

  const cleanA = lowA.replace(/[^a-zа-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const cleanB = lowB.replace(/[^a-zа-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanA === cleanB || (cleanA.length >= 8 && cleanB.length >= 8 && (cleanA.includes(cleanB) || cleanB.includes(cleanA)))) {
    return true;
  }

  const tokA = normalizeTokens(a).map(stemToken);
  const tokB = normalizeTokens(b).map(stemToken);
  if (tokA.length === 0 || tokB.length === 0) return false;

  const setA = new Set(tokA);
  const setB = new Set(tokB);
  let common = 0;
  setA.forEach((t) => {
    if (setB.has(t)) common += 1;
  });
  const minSize = Math.min(setA.size, setB.size);
  // If >= 75% of the shorter exercise's core movement/equipment tokens match, it's the same exercise!
  return minSize >= 2 && common / minSize >= 0.75;
}

export interface RankedSwapCandidate {
  name: string;
  rank: number;
  score: number;
  isTop: boolean;
}

/**
 * Returns strictly deduplicated, joint-safe exercise replacements ordered from
 * MOST effective (#1 ТОП) to least effective for the user's goal.
 * Never returns the current exercise or any exercise already in the workout.
 */
export function getRankedExerciseSwaps(params: {
  currentExerciseName: string;
  muscleGroup?: MuscleGroup;
  workoutExerciseNames: string[];
  extraCandidates?: string[];
  goal?: GoalType;
  jointFlags?: JointFlagKey[];
  limit?: number;
}): RankedSwapCandidate[] {
  const muscle = inferMuscleGroup(params.currentExerciseName, params.muscleGroup);
  const basePool = HIERARCHY_BY_MUSCLE[muscle] || HIERARCHY_BY_MUSCLE.chest;
  const goal = params.goal || 'mass';

  const scoreOf = (d: RankedExerciseDef): number => {
    if (goal === 'strength') return Math.round(d.strength * 0.7 + d.mass * 0.3);
    if (goal === 'cut' || goal === 'recomp' || goal === 'maintenance') {
      return Math.round(d.sfr * 0.55 + d.mass * 0.45);
    }
    return Math.round(d.mass * 0.75 + d.sfr * 0.25);
  };

  const merged: Array<{ name: string; score: number }> = basePool.map((d) => ({
    name: d.name,
    score: scoreOf(d),
  }));

  for (const extra of params.extraCandidates || []) {
    const clean = String(extra || '').trim();
    if (!clean) continue;
    if (!merged.some((m) => isSameExerciseName(m.name, clean))) {
      merged.push({ name: clean, score: 78 });
    }
  }

  const forbidden = [params.currentExerciseName, ...params.workoutExerciseNames];
  const accepted: Array<{ name: string; score: number }> = [];

  for (const cand of merged.sort((a, b) => b.score - a.score)) {
    if (forbidden.some((f) => isSameExerciseName(f, cand.name))) continue;
    if (accepted.some((a) => isSameExerciseName(a.name, cand.name))) continue;
    if (getJointRiskForExercise(cand.name, params.jointFlags)) continue;
    accepted.push(cand);
  }

  return accepted.slice(0, params.limit || 6).map((c, idx) => ({
    name: c.name,
    rank: idx + 1,
    score: c.score,
    isTop: idx === 0,
  }));
}

export interface ExerciseDosage {
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  usesBodyweight: boolean;
  weightLabel?: string;
}

/**
 * Instant 0ms biomechanical dosage prescription (sets, rep range, rest)
 * tailored to the replacement exercise's movement pattern and user goal.
 */
export function getDefaultDosageForExercise(
  exerciseName: string,
  goal: GoalType = 'mass'
): ExerciseDosage {
  const low = String(exerciseName || '').toLowerCase().replace(/ё/g, 'е');
  const usesBodyweight =
    /подтягив|брусь|отжиман|подъем.*ног.*вис|планк|ролик/.test(low) &&
    !/гравитрон|блок|тренажер/.test(low);
  const weightLabel = usesBodyweight ? '+кг' : undefined;

  const isHeavyCompound =
    /(жим штанги|приседан|румынск|станов|армейск|тяга штанги|подтягив|брусь|т-гриф|т-тяга)/.test(low);
  const isMachineCompound =
    /(хаммер|смит|жим ногами|гакк|тяга верхнего блока|тяга горизонтального|выпад|жим гантелей)/.test(low);
  const isCoreOrCalves =
    /(скручиван|планк|ролик|подъем.*ног|носки|икр|запяст|вис)/.test(low);

  if (goal === 'strength') {
    if (isHeavyCompound) return { targetSets: 4, targetReps: '5–7', restSeconds: 180, usesBodyweight, weightLabel };
    if (isMachineCompound) return { targetSets: 3, targetReps: '6–8', restSeconds: 150, usesBodyweight, weightLabel };
    if (isCoreOrCalves) return { targetSets: 3, targetReps: '10–15', restSeconds: 75, usesBodyweight, weightLabel };
    return { targetSets: 3, targetReps: '8–10', restSeconds: 90, usesBodyweight, weightLabel };
  }

  if (goal === 'cut') {
    if (isHeavyCompound) return { targetSets: 3, targetReps: '6–10', restSeconds: 150, usesBodyweight, weightLabel };
    if (isMachineCompound) return { targetSets: 3, targetReps: '10–12', restSeconds: 105, usesBodyweight, weightLabel };
    if (isCoreOrCalves) return { targetSets: 3, targetReps: '12–15', restSeconds: 60, usesBodyweight, weightLabel };
    return { targetSets: 3, targetReps: '12–15', restSeconds: 75, usesBodyweight, weightLabel };
  }

  // bulk / maintain (hypertrophy default)
  if (isHeavyCompound) return { targetSets: 3, targetReps: '6–10', restSeconds: 150, usesBodyweight, weightLabel };
  if (isMachineCompound) return { targetSets: 3, targetReps: '8–12', restSeconds: 120, usesBodyweight, weightLabel };
  if (isCoreOrCalves) return { targetSets: 3, targetReps: '12–15', restSeconds: 60, usesBodyweight, weightLabel };
  return { targetSets: 3, targetReps: '10–15', restSeconds: 90, usesBodyweight, weightLabel };
}
