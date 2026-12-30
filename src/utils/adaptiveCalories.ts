import { UserProfile } from '../types';
import { localIsoDate } from './week';

export interface BaseNutritionTargets {
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
}

export type AdaptiveCalorieStatus = 'calibrating' | 'optimal' | 'increase' | 'decrease';

export interface AdaptiveCalorieResult {
  status: AdaptiveCalorieStatus;
  loggedDaysCount: number;
  weightPointsCount: number;
  minDaysRequired: number;
  minWeightsRequired: number;
  avgKcal: number;
  weeklyWeightDeltaKg: number | null;
  estimatedTdee: number | null;
  currentTargetKcal: number;
  recommendedDeltaKcal: number;
  recommendedTargetKcal: number;
  currentOffset: number;
  headline: string;
  detail: string;
}

const MIN_DAYS = 14;
const MIN_WEIGHTS = 2;
const MIN_VALID_DAY_KCAL = 600;

function daysBetween(isoA: string, isoB: string): number {
  const a = new Date(`${isoA}T12:00:00`).getTime();
  const b = new Date(`${isoB}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

/**
 * Adaptive TDEE / Calorie Auto-Adjuster (MacroFactor-style weekly rolling delta).
 * Compares 7-day rolling weight trend against actual logged calorie intake
 * and recommends +-150..200 kcal adjustments aligned with the user's goal.
 */
export function computeAdaptiveCalorieRecommendation(
  profile: UserProfile,
  baseTargets: BaseNutritionTargets,
  todayIso: string = localIsoDate(new Date())
): AdaptiveCalorieResult {
  const currentOffset = Math.round(profile.calorieOffset || 0);
  const currentTargetKcal = Math.max(1200, Math.round(baseTargets.kcal + currentOffset));

  // 1. Collect valid logged nutrition days over the last 14 days
  const dailyKcalMap: Record<string, number> = {};
  (profile.foodLogs || []).forEach((item) => {
    const diff = daysBetween(item.date, todayIso);
    if (diff >= 0 && diff < 30) {
      dailyKcalMap[item.date] = (dailyKcalMap[item.date] || 0) + (Number(item.kcal) || 0);
    }
  });
  const validKcalDays = Object.values(dailyKcalMap).filter((k) => k >= MIN_VALID_DAY_KCAL);
  const loggedDaysCount = validKcalDays.length;
  const avgKcal =
    loggedDaysCount > 0
      ? Math.round(validKcalDays.reduce((a, b) => a + b, 0) / loggedDaysCount)
      : 0;

  // 2. Collect weight entries over the last 28 days
  const recentWeights = [...(profile.weightHistory || [])]
    .filter((w) => {
      const diff = daysBetween(w.date, todayIso);
      return diff >= 0 && diff <= 28 && Number.isFinite(w.weight) && w.weight > 25;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const weightPointsCount = recentWeights.length;
  const spanDays =
    weightPointsCount >= 2
      ? daysBetween(recentWeights[0].date, recentWeights[weightPointsCount - 1].date)
      : 0;

  if (loggedDaysCount < MIN_DAYS || weightPointsCount < MIN_WEIGHTS || spanDays < 4) {
    return {
      status: 'calibrating',
      loggedDaysCount,
      weightPointsCount,
      minDaysRequired: MIN_DAYS,
      minWeightsRequired: MIN_WEIGHTS,
      avgKcal,
      weeklyWeightDeltaKg: null,
      estimatedTdee: null,
      currentTargetKcal,
      recommendedDeltaKcal: 0,
      recommendedTargetKcal: currentTargetKcal,
      currentOffset,
      headline: 'Идёт калибровка метаболизма',
      detail:
        loggedDaysCount < MIN_DAYS
          ? `Запиши ещё ${MIN_DAYS - loggedDaysCount} дн. питания (от 600 ккал), чтобы алгоритм точно вычислил твой TDEE.`
          : 'Добавь ещё 1 замер веса через 4–7 дней в Профиле — тогда авто-регулировщик рассчитает темп.',
    };
  }

  // 3. Compute weekly weight trend using recent 7d average vs previous window average
  const last7Weights = recentWeights.filter((w) => daysBetween(w.date, todayIso) < 7);
  const prevWeights = recentWeights.filter((w) => daysBetween(w.date, todayIso) >= 7);

  let weeklyWeightDeltaKg = 0;
  if (last7Weights.length > 0 && prevWeights.length > 0) {
    const avgRecent = last7Weights.reduce((s, w) => s + w.weight, 0) / last7Weights.length;
    const avgPrev = prevWeights.reduce((s, w) => s + w.weight, 0) / prevWeights.length;
    const midRecentDays =
      last7Weights.reduce((s, w) => s + daysBetween(w.date, todayIso), 0) / last7Weights.length;
    const midPrevDays =
      prevWeights.reduce((s, w) => s + daysBetween(w.date, todayIso), 0) / prevWeights.length;
    const weeksBetween = Math.max(0.5, (midPrevDays - midRecentDays) / 7);
    weeklyWeightDeltaKg = Number(((avgRecent - avgPrev) / weeksBetween).toFixed(2));
  } else {
    const first = recentWeights[0];
    const last = recentWeights[recentWeights.length - 1];
    const weeksBetween = Math.max(0.5, spanDays / 7);
    weeklyWeightDeltaKg = Number(((last.weight - first.weight) / weeksBetween).toFixed(2));
  }

  // Clamp outlier spikes (e.g. water weight swings) for safe TDEE math
  const clampedDelta = Math.max(-1.2, Math.min(1.2, weeklyWeightDeltaKg));
  // 1 kg body tissue change ~ 7700 kcal => ~1100 kcal/day per 1 kg/week
  const estimatedTdee = Math.max(1200, Math.round(avgKcal - clampedDelta * 1100));

  // 4. Goal-specific target weekly rate (% of body weight)
  const bw = Math.max(45, profile.weight || 70);
  let targetMin = -0.15;
  let targetMax = 0.15;
  if (profile.goal === 'mass' || profile.goal === 'strength') {
    targetMin = Number((bw * 0.0015).toFixed(2)); // ~+0.11 kg/wk
    targetMax = Number((bw * 0.0045).toFixed(2)); // ~+0.32 kg/wk
  } else if (profile.goal === 'cut') {
    targetMin = Number((-bw * 0.009).toFixed(2)); // ~-0.65 kg/wk
    targetMax = Number((-bw * 0.003).toFixed(2)); // ~-0.22 kg/wk
  } else {
    // recomp / maintenance
    targetMin = -0.18;
    targetMax = 0.18;
  }

  let status: AdaptiveCalorieStatus = 'optimal';
  let recommendedDeltaKcal = 0;
  let headline = 'Идеальный темп под цель';
  let detail = `Вес меняется на ${weeklyWeightDeltaKg >= 0 ? '+' : ''}${weeklyWeightDeltaKg} кг/нед при средних ${avgKcal} ккал — корректировка не требуется.`;

  if (weeklyWeightDeltaKg < targetMin) {
    status = 'increase';
    const gap = targetMin - weeklyWeightDeltaKg;
    recommendedDeltaKcal = gap > 0.35 ? 200 : 150;
    headline =
      profile.goal === 'mass' || profile.goal === 'strength'
        ? 'Набор замедлился — добавь калорий'
        : profile.goal === 'cut'
        ? 'Слишком быстрый сброс — защити мышцы'
        : 'Вес уходит вниз — добавь энергии';
    detail = `Тренд ${weeklyWeightDeltaKg >= 0 ? '+' : ''}${weeklyWeightDeltaKg} кг/нед ниже целевого коридора. Добавление +${recommendedDeltaKcal} ккал за счёт углеводов вернёт оптимальный темп.`;
  } else if (weeklyWeightDeltaKg > targetMax) {
    status = 'optimal';
    recommendedDeltaKcal = 0;
    headline = 'Вес растёт быстрее ориентира — калории не снижаем автоматически';
    detail = `Тренд +${weeklyWeightDeltaKg} кг/нед при средних ${avgKcal} ккал. Норма оставлена без автоснижения — при желании скорректируй цель вручную.`;
  }

  const recommendedTargetKcal = Math.max(1200, currentTargetKcal + recommendedDeltaKcal);

  return {
    status,
    loggedDaysCount,
    weightPointsCount,
    minDaysRequired: MIN_DAYS,
    minWeightsRequired: MIN_WEIGHTS,
    avgKcal,
    weeklyWeightDeltaKg,
    estimatedTdee,
    currentTargetKcal,
    recommendedDeltaKcal,
    recommendedTargetKcal,
    currentOffset,
    headline,
    detail,
  };
}
