import AsyncStorage from '@react-native-async-storage/async-storage';
import { JointFlagKey, WorkoutDayTemplate, WorkoutSessionLog } from '../types';
import { localIsoDate } from './week';

const DELOAD_UNTIL_KEY = 'moya_deload_until_iso_v1';

export type FatigueLevel = 'fresh' | 'accumulating' | 'deload_recommended';

export interface DeloadAssessment {
  fatigueScore: number; // 0..100
  level: FatigueLevel;
  consecutiveWeeks: number;
  volumeDropDetected: boolean;
  lowRirGrindDetected: boolean;
  jointLoadCount: number;
  headline: string;
  reason: string;
  activeDeloadUntil: string | null;
  activeDaysLeft: number;
}

export async function loadActiveDeloadUntil(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(DELOAD_UNTIL_KEY);
    if (!raw) return null;
    const today = localIsoDate(new Date());
    if (raw < today) {
      await AsyncStorage.removeItem(DELOAD_UNTIL_KEY);
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export async function activateDeloadWeek(days = 7): Promise<string> {
  const end = new Date();
  end.setDate(end.getDate() + Math.max(1, days - 1));
  const iso = localIsoDate(end);
  try {
    await AsyncStorage.setItem(DELOAD_UNTIL_KEY, iso);
  } catch {}
  return iso;
}

export async function cancelDeloadWeek(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DELOAD_UNTIL_KEY);
  } catch {}
}

function getIsoWeekKey(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - (day - 1));
  return localIsoDate(d);
}

/**
 * Evaluates accumulated training fatigue across 4 physiological markers:
 * 1. Consecutive training weeks without deload (>= 5 weeks)
 * 2. Volume / performance drop across recent sessions of the same day (>= 6% drop)
 * 3. Chronic failure grinding (avg RIR <= 0.6 across recent sessions)
 * 4. Active joint flags (>= 2 irritated joints)
 */
export function assessDeloadNeed(params: {
  sessions: WorkoutSessionLog[];
  profileId: string;
  jointFlags?: JointFlagKey[];
  shortSleepStreak?: number;
  activeDeloadUntil: string | null;
}): DeloadAssessment {
  const today = localIsoDate(new Date());
  let activeDaysLeft = 0;
  if (params.activeDeloadUntil && params.activeDeloadUntil >= today) {
    const t0 = new Date(`${today}T00:00:00`).getTime();
    const t1 = new Date(`${params.activeDeloadUntil}T00:00:00`).getTime();
    activeDaysLeft = Math.max(1, Math.round((t1 - t0) / 86_400_000) + 1);
  }

  const profileSessions = params.sessions
    .filter((s) => s.profileId === params.profileId)
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime());

  // 1. Consecutive active training weeks
  const weekSet = new Set(profileSessions.map((s) => getIsoWeekKey(localIsoDate(new Date(s.finishedAt)))));
  let consecutiveWeeks = 0;
  const cursor = new Date();
  for (let i = 0; i < 16; i++) {
    const wk = getIsoWeekKey(localIsoDate(cursor));
    if (weekSet.has(wk)) {
      consecutiveWeeks += 1;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 7);
  }

  // 2. Volume drop across same dayTitle (recent 2 vs prior baseline)
  let volumeDropDetected = false;
  const byDay = new Map<string, WorkoutSessionLog[]>();
  profileSessions.forEach((s) => {
    const arr = byDay.get(s.dayId) || [];
    arr.push(s);
    byDay.set(s.dayId, arr);
  });
  let dropsCount = 0;
  byDay.forEach((arr) => {
    if (arr.length >= 3) {
      const latestVol = arr[0].totalVolume || 0;
      const prevVol = arr[1].totalVolume || 0;
      const baseVol = arr[2].totalVolume || 0;
      if (baseVol > 0 && latestVol < baseVol * 0.94 && prevVol < baseVol * 0.96) {
        dropsCount += 1;
      }
    }
  });
  volumeDropDetected = dropsCount >= 1;

  // 3. Low-RIR chronic failure grind in last 3 sessions
  const recent3 = profileSessions.slice(0, 3);
  const rirValues: number[] = [];
  recent3.forEach((s) => {
    s.exercises.forEach((ex) => {
      if (ex.isCardio) return;
      ex.sets.forEach((st) => {
        if (st.completed && st.status !== 'W' && typeof st.rir === 'number') {
          rirValues.push(st.rir);
        }
      });
    });
  });
  const avgRir = rirValues.length >= 6
    ? rirValues.reduce((a, b) => a + b, 0) / rirValues.length
    : null;
  const lowRirGrindDetected = avgRir !== null && avgRir <= 0.6;

  // 4. Joint flags
  const jointLoadCount = params.jointFlags?.length || 0;

  let fatigueScore = 0;
  if (consecutiveWeeks >= 6) fatigueScore += 45;
  else if (consecutiveWeeks >= 4) fatigueScore += 28;
  else fatigueScore += consecutiveWeeks * 6;

  if (volumeDropDetected) fatigueScore += 35;
  if (lowRirGrindDetected) fatigueScore += 22;
  if (jointLoadCount >= 2) fatigueScore += 20;
  else if (jointLoadCount === 1) fatigueScore += 8;
  if ((params.shortSleepStreak || 0) >= 3) fatigueScore += 18;
  else if ((params.shortSleepStreak || 0) >= 2) fatigueScore += 10;

  fatigueScore = Math.max(0, Math.min(100, Math.round(fatigueScore)));

  const level: FatigueLevel =
    fatigueScore >= 70
      ? 'deload_recommended'
      : fatigueScore >= 45
      ? 'accumulating'
      : 'fresh';

  const reasons: string[] = [];
  if (consecutiveWeeks >= 5) reasons.push(`${consecutiveWeeks} нед. подряд без разгрузки`);
  if (volumeDropDetected) reasons.push('просадка рабочего тоннажа');
  if (lowRirGrindDetected) reasons.push('работа почти в отказ (ср. RIR ≤ 0.6)');
  if (jointLoadCount >= 2) reasons.push(`отмечены суставы (${jointLoadCount})`);
  if ((params.shortSleepStreak || 0) >= 2) reasons.push(`недосып (${params.shortSleepStreak} н. < 6.5 ч)`);

  const headline =
    activeDaysLeft > 0
      ? `Разгрузочная неделя активна (${activeDaysLeft} дн.)`
      : level === 'deload_recommended'
      ? 'Пора сделать разгрузочную неделю'
      : level === 'accumulating'
      ? 'Усталость копится — держи RIR 1–2'
      : 'ЦНС и мышцы свежие — можно прогрессировать';

  const reason =
    activeDaysLeft > 0
      ? 'Рабочие веса автоматически снижены на −20%, подходы на −33%, фокус на технику и RIR 3–4.'
      : reasons.length > 0
      ? `Сигналы: ${reasons.join(' · ')}.`
      : `Серия: ${consecutiveWeeks} нед. · накопленная усталость ${fatigueScore}%.`;

  return {
    fatigueScore,
    level,
    consecutiveWeeks,
    volumeDropDetected,
    lowRirGrindDetected,
    jointLoadCount,
    headline,
    reason,
    activeDeloadUntil: activeDaysLeft > 0 ? params.activeDeloadUntil : null,
    activeDaysLeft,
  };
}

function roundWeightClean(val: number): string {
  if (val <= 0) return '0';
  const step = val >= 20 ? 2.5 : 1;
  const rounded = Math.max(step, Math.round(val / step) * step);
  return Number.isInteger(rounded) ? String(rounded) : String(Math.round(rounded * 10) / 10);
}

/**
 * Transforms a workout day template into a science-backed Deload session:
 * - Working weight reduced by 20% (cleanly rounded)
 * - Working sets reduced by ~33% (min 2 sets)
 * - Adds clear RIR 3-4 recovery note
 */
export function applyDeloadToDay(day: WorkoutDayTemplate): WorkoutDayTemplate {
  return {
    ...day,
    title: `${day.title} · Разгрузка`,
    exercises: day.exercises.map((ex) => {
      if (ex.isCardio) return ex;
      const origSets = Math.max(2, ex.targetSets || 3);
      const deloadSets = Math.max(2, Math.round(origSets * 0.67));
      let nextWeight = ex.defaultWeight;
      if (ex.defaultWeight) {
        const num = parseFloat(String(ex.defaultWeight).replace(',', '.'));
        if (Number.isFinite(num) && num > 0) {
          nextWeight = roundWeightClean(num * 0.8);
        }
      }
      return {
        ...ex,
        targetSets: deloadSets,
        defaultWeight: nextWeight,
        notes: `РАЗГРУЗКА (−20% вес · RIR 3–4 · без отказа)${ex.notes ? ` · ${ex.notes}` : ''}`,
      };
    }),
  };
}
