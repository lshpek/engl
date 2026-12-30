import { JointFlagKey, PerformedExercise } from '../types';
import { inferMuscleGroup } from './calculations';

export interface JointOptionMeta {
  id: JointFlagKey;
  label: string;
  shortHint: string;
}

export const JOINT_OPTIONS: JointOptionMeta[] = [
  { id: 'shoulder', label: 'Плечо', shortHint: 'Жим на наклонной, брусья, тяга к подбородку' },
  { id: 'elbow', label: 'Локоть', shortHint: 'Французский жим, тяжёлые сгибания, брусья' },
  { id: 'wrist', label: 'Запястье', shortHint: 'Прямой гриф, тяжёлые жимы штанги' },
  { id: 'lower_back', label: 'Поясница', shortHint: 'Тяга в наклоне, присед, становая' },
  { id: 'knee', label: 'Колено', shortHint: 'Глубокий присед, выпады, разгибания ног' },
];

export interface JointRiskWarning {
  joint: JointFlagKey;
  jointLabel: string;
  reason: string;
  safeAlternative: string;
}

interface JointRule {
  joint: JointFlagKey;
  pattern: RegExp;
  reason: string;
  safeAlternative: string;
}

const JOINT_RULES: JointRule[] = [
  // Shoulder
  {
    joint: 'shoulder',
    pattern: /из-за головы|армейск|жим стоя|жим сидя.*штан|брусь|отжиман.*брус/i,
    reason: 'Пиковый сдвиг в передней капсуле плеча',
    safeAlternative: 'Жим в тренажёре Хаммер (нейтральный хват)',
  },
  {
    joint: 'shoulder',
    pattern: /жим.*штан|жим.*наклон|жим.*лежа|разводк/i,
    reason: 'Высокая нагрузка на передний пучок и манжету плеча',
    safeAlternative: 'Жим в Хаммере или сведение в кроссовере (локти 45°)',
  },
  {
    joint: 'shoulder',
    pattern: /тяга.*подбород|протяжк/i,
    reason: 'Внутренняя ротация плеча под нагрузкой',
    safeAlternative: 'Махи гантелями в стороны в плоскости лопатки',
  },
  // Elbow
  {
    joint: 'elbow',
    pattern: /французск|разгибан.*из-за головы|брусь/i,
    reason: 'Высокое натяжение сухожилия трицепса в локте',
    safeAlternative: 'Разгибание на верхнем блоке с канатом (плавный темп)',
  },
  {
    joint: 'elbow',
    pattern: /подъем.*штан.*бицепс|прям.*гриф|подтягиван.*обрат/i,
    reason: 'Скручивающая нагрузка на медиальный надмыщелок локтя',
    safeAlternative: 'Молотки с гантелями (нейтральный хват)',
  },
  // Wrist
  {
    joint: 'wrist',
    pattern: /прям.*гриф|жим.*штан|сгибан.*штан/i,
    reason: 'Жёсткая супинация/переразгибание лучезапястного сустава',
    safeAlternative: 'EZ-гриф или гантели с нейтральным хватом',
  },
  // Lower back
  {
    joint: 'lower_back',
    pattern: /станов|румынск|тяга.*наклон|присед.*штан|гуд.*морнинг/i,
    reason: 'Высокая осевая и сдвиговая нагрузка на поясничный отдел',
    safeAlternative: 'Тяга в тренажёре с упором груди / жим ногами',
  },
  // Knee
  {
    joint: 'knee',
    pattern: /присед|выпад|болгарск|разгибан.*ног/i,
    reason: 'Высокое давление на надколенник в нижней фазе',
    safeAlternative: 'Жим ногами с высокой постановкой стоп / ягодичный мост',
  },
];

export function getJointRiskForExercise(
  exerciseName: string,
  activeFlags?: JointFlagKey[]
): JointRiskWarning | null {
  if (!activeFlags || activeFlags.length === 0) return null;
  const flagSet = new Set(activeFlags);
  for (const rule of JOINT_RULES) {
    if (!flagSet.has(rule.joint)) continue;
    if (rule.pattern.test(exerciseName)) {
      const meta = JOINT_OPTIONS.find((j) => j.id === rule.joint);
      return {
        joint: rule.joint,
        jointLabel: meta?.label || rule.joint,
        reason: rule.reason,
        safeAlternative: rule.safeAlternative,
      };
    }
  }
  return null;
}

export interface BusyReorderResult {
  nextExercises: PerformedExercise[];
  movedName: string;
  promotedName: string;
  promotedId: string;
  reason: string;
}

function isExerciseDone(ex: PerformedExercise): boolean {
  const working = ex.sets.filter((s) => s.status !== 'W');
  return working.length > 0 && working.every((s) => s.completed);
}

/**
 * Hypertrophy-aware smart reorder when an exercise's machine/station is occupied.
 * Picks the optimal available exercise (preferring antagonist / non-overlapping muscle group
 * so the target muscle is NOT pre-fatigued before its main compound) and swaps order cleanly.
 */
export function reorderBusyExercise(
  exercises: PerformedExercise[],
  busyIdx: number
): BusyReorderResult | null {
  if (busyIdx < 0 || busyIdx >= exercises.length) return null;
  const busyEx = exercises[busyIdx];
  const busyMuscle = inferMuscleGroup(busyEx.name, busyEx.muscleGroup);

  const candidates: { idx: number; score: number; sameMuscle: boolean }[] = [];
  for (let i = 0; i < exercises.length; i++) {
    if (i === busyIdx) continue;
    const cand = exercises[i];
    if (cand.isCardio || isExerciseDone(cand)) continue;
    const candMuscle = inferMuscleGroup(cand.name, cand.muscleGroup);
    const sameMuscle = candMuscle === busyMuscle;
    let score = 0;
    // Strongly prefer a different muscle group (antagonist / fresh muscle) so we don't pre-fatigue
    if (!sameMuscle) score += 40;
    // Prefer exercises that come after busyIdx in the original plan
    if (i > busyIdx) score += 20;
    // Slight bonus for earlier remaining exercises to keep workout flow natural
    score += Math.max(0, 10 - Math.abs(i - busyIdx));
    candidates.push({ idx: i, score, sameMuscle });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const promoted = exercises[best.idx];

  const nextExercises = [...exercises];
  // Remove promoted from its old slot and place it right before the busy exercise
  const [removedPromoted] = nextExercises.splice(best.idx, 1);
  const newBusyIdx = nextExercises.findIndex((e) => e.exerciseId === busyEx.exerciseId);
  nextExercises.splice(Math.max(0, newBusyIdx), 0, removedPromoted);

  return {
    nextExercises,
    movedName: busyEx.name,
    promotedName: promoted.name,
    promotedId: promoted.exerciseId,
    reason: best.sameMuscle
      ? 'Сначала доступное упражнение, затем вернёмся'
      : 'Выбрана свежая группа мышц, чтобы не забить целевую',
  };
}
