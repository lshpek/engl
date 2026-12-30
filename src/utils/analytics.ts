import { PerformedExercise } from '../types';

export interface AnalyticsChartPoint {
  label: string;
  value: number;
}

function parseNumericInput(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(',', '.');
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Consistent training-volume calculation used when a workout is archived. */
export function calculateSessionVolume(
  exercises: PerformedExercise[],
  fallbackBodyWeight = 0
): number {
  let total = 0;
  for (const exercise of exercises || []) {
    if (exercise.isCardio) continue;
    const sideMultiplier = /ГАНТЕЛЬ|РУКА/i.test(exercise.weightLabel || '') ? 2 : 1;
    for (const set of exercise.sets || []) {
      if (!set.completed || set.status === 'W') continue;
      const weight = parseNumericInput(set.weight);
      const reps = parseNumericInput(set.reps);
      if (weight === null || weight < 0 || reps === null || reps <= 0) continue;
      const externalLoad = weight * sideMultiplier;
      const capturedBodyWeight = Number(exercise.bodyWeightAtSession);
      const bodyWeight = exercise.usesBodyweight
        ? (Number.isFinite(capturedBodyWeight) && capturedBodyWeight > 0
          ? capturedBodyWeight
          : Math.max(0, Number(fallbackBodyWeight) || 0))
        : 0;
      total += (externalLoad + bodyWeight) * reps;
    }
  }
  return Math.round(total);
}

export function formatChartDateLabel(isoDate: string, includeYear = false): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split('-');
  return includeYear ? `${day}.${month}.${year.slice(2)}` : `${day}.${month}`;
}

/**
 * Trailing moving average used for the chart trend line. For every point i the
 * trend is the mean of `value` over the last `min(i + 1, windowSize)` source
 * observations rounded to 2 decimals, so daily weight fluctuations are smoothed
 * without looking into the future. Non-finite values are skipped when computing
 * the mean but still count as one of the window's source observations; if every
 * observation in the window is non-finite the trend falls back to 0. The source
 * array is never mutated and extra point fields are preserved.
 */
export function addMovingAverage<T extends AnalyticsChartPoint>(
  data: T[],
  windowSize = 7
): (T & { trend: number })[] {
  if (!Array.isArray(data) || data.length === 0) return [];
  const requested = Math.floor(Number(windowSize));
  const window = Math.max(1, Number.isFinite(requested) ? requested : 7);
  const recentValues: number[] = [];
  return data.map((point) => {
    const value = point.value;
    recentValues.push(typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN);
    if (recentValues.length > window) recentValues.shift();
    let total = 0;
    let samples = 0;
    for (const recent of recentValues) {
      if (!Number.isFinite(recent)) continue;
      total += recent;
      samples += 1;
    }
    const trend = samples > 0 ? Math.round((total / samples) * 100) / 100 : 0;
    return { ...point, trend };
  });
}

/**
 * Largest-Triangle-Three-Buckets downsampling. The source array is never mutated,
 * the first and last observations are retained, and output never exceeds maxPoints.
 * All source observations remain in storage; only the rendered chart series is sampled.
 */
export function downsampleChartData<T extends AnalyticsChartPoint>(
  data: T[],
  maxPoints = 80
): T[] {
  if (!Array.isArray(data) || data.length === 0) return [];
  const limit = Math.max(3, Math.floor(Number.isFinite(maxPoints) ? maxPoints : 80));
  if (data.length <= limit) return data;

  const sampled: T[] = [data[0]];
  const bucketWidth = (data.length - 2) / (limit - 2);
  let previousSelectedIndex = 0;

  for (let bucket = 0; bucket < limit - 2; bucket += 1) {
    const averageStart = Math.floor((bucket + 1) * bucketWidth) + 1;
    const averageEnd = Math.min(data.length, Math.floor((bucket + 2) * bucketWidth) + 1);
    const averageSlice = data.slice(averageStart, Math.max(averageStart + 1, averageEnd));
    let averageX = 0;
    let averageY = 0;
    if (averageSlice.length === 0) {
      averageX = Math.min(data.length - 1, averageStart);
      averageY = data[Math.round(averageX)].value;
    } else {
      for (let index = 0; index < averageSlice.length; index += 1) {
        averageX += averageStart + index;
        averageY += Number.isFinite(averageSlice[index].value) ? averageSlice[index].value : 0;
      }
      averageX /= averageSlice.length;
      averageY /= averageSlice.length;
    }

    const rangeStart = Math.floor(bucket * bucketWidth) + 1;
    const rangeEnd = Math.min(data.length - 1, Math.floor((bucket + 1) * bucketWidth) + 1);
    const previous = data[previousSelectedIndex];
    let maxArea = -1;
    let selectedIndex = rangeStart;

    for (let index = rangeStart; index < Math.max(rangeStart + 1, rangeEnd); index += 1) {
      const point = data[index];
      const pointY = Number.isFinite(point.value) ? point.value : 0;
      const area = Math.abs(
        (previousSelectedIndex - averageX) * (pointY - previous.value) -
        (previousSelectedIndex - index) * (averageY - previous.value)
      );
      if (area > maxArea) {
        maxArea = area;
        selectedIndex = index;
      }
    }

    selectedIndex = Math.min(data.length - 2, Math.max(1, selectedIndex));
    sampled.push(data[selectedIndex]);
    previousSelectedIndex = selectedIndex;
  }

  sampled.push(data[data.length - 1]);
  return sampled;
}
