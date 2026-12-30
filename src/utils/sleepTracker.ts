import AsyncStorage from '@react-native-async-storage/async-storage';
import { WorkoutSessionLog } from '../types';
import { localIsoDate } from './week';

const SLEEP_LOGS_KEY = 'moya_sleep_logs_v1';
const SLEEP_LAST_BG_KEY = 'moya_sleep_last_bg_ms_v1';
const SLEEP_BEDTIME_KEY = 'moya_sleep_bedtime_ms_v1';

export type SleepFeeling = 'low' | 'ok' | 'great';
export type SleepSessionKind = 'night' | 'nap';

export interface SleepSessionSegment {
  id: string;
  kind: SleepSessionKind;
  hours: number;
  bedTime?: string;
  wakeTime?: string;
  loggedAt: string;
  source: 'auto' | 'bedtime' | 'notification' | 'manual';
}

export interface SleepLogEntry {
  date: string; // YYYY-MM-DD (wake-up date)
  hours: number; // total hours for the day (night + nap)
  nightHours?: number; // night sleep hours
  napHours?: number; // daytime nap hours
  sessions?: SleepSessionSegment[];
  bedTime?: string; // HH:MM
  wakeTime?: string; // HH:MM
  feeling: SleepFeeling;
  source: 'auto' | 'bedtime' | 'notification' | 'manual';
  updatedAt: string;
}

export interface PendingAutoSleep {
  date: string;
  hours: number;
  bedTime: string;
  wakeTime: string;
  isFromBedtimeBtn: boolean;
  isNap?: boolean;
}

export interface SleepSummary {
  todayLog: SleepLogEntry | null;
  avg7dHours: number | null;
  loggedDays7d: number;
  sleepDebtHours: number; // positive = deficit vs 8h/night target
  shortSleepStreak: number; // consecutive recent nights < 6.5h
  readinessScore: number; // 0..100
  readinessBadge: 'green' | 'yellow' | 'red';
  readinessAdvice: string;
  last7Days: Array<{
    date: string;
    shortDate: string;
    hours: number | null;
    nightHours: number;
    napHours: number;
  }>;
}

const TARGET_SLEEP_HOURS = 8.0;

const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;

function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function makeSegId(): string {
  return `sl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeSleepEntry(raw: any): SleepLogEntry {
  const baseHours = Math.max(0.5, Math.min(18, round1(Number(raw?.hours) || 0)));
  const rawSessions: SleepSessionSegment[] = Array.isArray(raw?.sessions)
    ? raw.sessions
        .filter((s: any) => s && Number.isFinite(Number(s.hours)) && Number(s.hours) > 0)
        .map((s: any) => ({
          id: String(s.id || makeSegId()),
          kind: s.kind === 'nap' ? 'nap' : 'night',
          hours: Math.max(0.2, Math.min(16, round1(Number(s.hours)))),
          bedTime: s.bedTime,
          wakeTime: s.wakeTime,
          loggedAt: String(s.loggedAt || raw?.updatedAt || new Date().toISOString()),
          source: s.source || raw?.source || 'manual',
        }))
    : [];

  if (rawSessions.length > 0) {
    const nightHours = round1(
      rawSessions.filter((s) => s.kind === 'night').reduce((acc, s) => acc + s.hours, 0)
    );
    const napHours = round1(
      rawSessions.filter((s) => s.kind === 'nap').reduce((acc, s) => acc + s.hours, 0)
    );
    const total = Math.max(0.5, Math.min(18, round1(nightHours + napHours)));
    return {
      date: String(raw.date),
      hours: total,
      nightHours,
      napHours,
      sessions: rawSessions,
      bedTime: raw.bedTime,
      wakeTime: raw.wakeTime,
      feeling: raw.feeling || (total >= 7.5 ? 'great' : total >= 6.5 ? 'ok' : 'low'),
      source: raw.source || 'manual',
      updatedAt: String(raw.updatedAt || new Date().toISOString()),
    };
  }

  return {
    date: String(raw.date),
    hours: baseHours,
    nightHours: typeof raw?.nightHours === 'number' ? round1(raw.nightHours) : baseHours,
    napHours: typeof raw?.napHours === 'number' ? round1(raw.napHours) : 0,
    sessions: [
      {
        id: makeSegId(),
        kind: 'night',
        hours: baseHours,
        bedTime: raw.bedTime,
        wakeTime: raw.wakeTime,
        loggedAt: String(raw.updatedAt || new Date().toISOString()),
        source: raw.source || 'manual',
      },
    ],
    bedTime: raw.bedTime,
    wakeTime: raw.wakeTime,
    feeling: raw.feeling || (baseHours >= 7.5 ? 'great' : baseHours >= 6.5 ? 'ok' : 'low'),
    source: raw.source || 'manual',
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

export function formatSleepBreakdown(entry: SleepLogEntry | null | undefined): string | null {
  if (!entry) return null;
  const night = round1(entry.nightHours ?? entry.hours);
  const nap = round1(entry.napHours ?? 0);
  if (nap > 0 && night > 0) return `Ночь ${night} ч + днём ${nap} ч`;
  if (nap > 0 && night === 0) return `Дневной сон ${nap} ч`;
  return null;
}

export async function loadSleepLogs(): Promise<SleepLogEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(SLEEP_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.date === 'string')
      .map(normalizeSleepEntry)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  } catch {
    return [];
  }
}

/** Replaces today's (or date's) sleep record with a single night entry. */
export async function saveSleepLog(entry: {
  date?: string;
  hours: number;
  bedTime?: string;
  wakeTime?: string;
  feeling?: SleepFeeling;
  source?: SleepLogEntry['source'];
}): Promise<SleepLogEntry[]> {
  const date = entry.date || localIsoDate(new Date());
  const cleanHours = Math.max(0.5, Math.min(16, round1(entry.hours)));
  const nowIso = new Date().toISOString();
  const logs = await loadSleepLogs();
  const filtered = logs.filter((l) => l.date !== date);
  const seg: SleepSessionSegment = {
    id: makeSegId(),
    kind: 'night',
    hours: cleanHours,
    bedTime: entry.bedTime,
    wakeTime: entry.wakeTime,
    loggedAt: nowIso,
    source: entry.source || 'manual',
  };
  const nextEntry: SleepLogEntry = {
    date,
    hours: cleanHours,
    nightHours: cleanHours,
    napHours: 0,
    sessions: [seg],
    bedTime: entry.bedTime,
    wakeTime: entry.wakeTime,
    feeling: entry.feeling || (cleanHours >= 7.5 ? 'great' : cleanHours >= 6.5 ? 'ok' : 'low'),
    source: entry.source || 'manual',
    updatedAt: nowIso,
  };
  const next = [nextEntry, ...filtered]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 90);
  try {
    await AsyncStorage.setItem(SLEEP_LOGS_KEY, JSON.stringify(next));
    await AsyncStorage.removeItem(SLEEP_BEDTIME_KEY);
  } catch {}
  return next;
}

/**
 * Adds a sleep segment (night or daytime nap) on top of existing sleep for the date.
 * If the date already has a log, automatically tags the added segment as 'nap' (unless kind is passed)
 * and sums total hours + stores both nightHours and napHours in AsyncStorage.
 */
export async function addSleepSession(entry: {
  date?: string;
  hours: number;
  kind?: SleepSessionKind;
  bedTime?: string;
  wakeTime?: string;
  source?: SleepLogEntry['source'];
}): Promise<SleepLogEntry[]> {
  const date = entry.date || localIsoDate(new Date());
  const deltaHours = Math.max(0.2, Math.min(14, round1(entry.hours)));
  const nowIso = new Date().toISOString();
  const logs = await loadSleepLogs();
  const existing = logs.find((l) => l.date === date);
  const filtered = logs.filter((l) => l.date !== date);

  const prevSessions: SleepSessionSegment[] = existing?.sessions?.length
    ? existing.sessions
    : existing
    ? [
        {
          id: makeSegId(),
          kind: 'night',
          hours: existing.hours,
          bedTime: existing.bedTime,
          wakeTime: existing.wakeTime,
          loggedAt: existing.updatedAt,
          source: existing.source,
        },
      ]
    : [];

  const resolvedKind: SleepSessionKind =
    entry.kind || (prevSessions.some((s) => s.kind === 'night') ? 'nap' : 'night');

  const newSeg: SleepSessionSegment = {
    id: makeSegId(),
    kind: resolvedKind,
    hours: deltaHours,
    bedTime: entry.bedTime,
    wakeTime: entry.wakeTime,
    loggedAt: nowIso,
    source: entry.source || 'manual',
  };

  const sessions = [...prevSessions, newSeg];
  const nightHours = round1(
    sessions.filter((s) => s.kind === 'night').reduce((acc, s) => acc + s.hours, 0)
  );
  const napHours = round1(
    sessions.filter((s) => s.kind === 'nap').reduce((acc, s) => acc + s.hours, 0)
  );
  const totalHours = Math.max(0.5, Math.min(18, round1(nightHours + napHours)));

  const nextEntry: SleepLogEntry = {
    date,
    hours: totalHours,
    nightHours,
    napHours,
    sessions,
    bedTime: existing?.bedTime || entry.bedTime,
    wakeTime: entry.wakeTime || existing?.wakeTime,
    feeling: totalHours >= 7.5 ? 'great' : totalHours >= 6.5 ? 'ok' : 'low',
    source: entry.source || existing?.source || 'manual',
    updatedAt: nowIso,
  };

  const next = [nextEntry, ...filtered]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 90);
  try {
    await AsyncStorage.setItem(SLEEP_LOGS_KEY, JSON.stringify(next));
    await AsyncStorage.removeItem(SLEEP_BEDTIME_KEY);
  } catch {}
  return next;
}

/** Removes a single sleep segment from a date (e.g. accidental daytime nap tap). */
export async function removeSleepSession(
  date: string,
  sessionId: string
): Promise<SleepLogEntry[]> {
  const logs = await loadSleepLogs();
  const target = logs.find((l) => l.date === date);
  if (!target) return logs;

  const remaining = (target.sessions || []).filter((s) => s.id !== sessionId);
  const filtered = logs.filter((l) => l.date !== date);

  let next: SleepLogEntry[];
  if (remaining.length === 0) {
    next = filtered;
  } else {
    const nightHours = round1(
      remaining.filter((s) => s.kind === 'night').reduce((acc, s) => acc + s.hours, 0)
    );
    const napHours = round1(
      remaining.filter((s) => s.kind === 'nap').reduce((acc, s) => acc + s.hours, 0)
    );
    const totalHours = Math.max(0.5, Math.min(18, round1(nightHours + napHours)));
    const updated: SleepLogEntry = {
      ...target,
      hours: totalHours,
      nightHours,
      napHours,
      sessions: remaining,
      feeling: totalHours >= 7.5 ? 'great' : totalHours >= 6.5 ? 'ok' : 'low',
      updatedAt: new Date().toISOString(),
    };
    next = [updated, ...filtered].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 90);
  }

  try {
    await AsyncStorage.setItem(SLEEP_LOGS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** Called when user taps "Спать" for minute-accurate sleep or daytime nap tracking. */
export async function startBedtimeSleep(): Promise<number> {
  const now = Date.now();
  try {
    await AsyncStorage.setItem(SLEEP_BEDTIME_KEY, String(now));
  } catch {}
  return now;
}

export async function getActiveBedtimeMs(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(SLEEP_BEDTIME_KEY);
    if (!raw) return null;
    const ms = Number(raw);
    if (!Number.isFinite(ms)) return null;
    // Expire stale bedtime older than 18 hours
    if (Date.now() - ms > 18 * 3600_000) {
      await AsyncStorage.removeItem(SLEEP_BEDTIME_KEY);
      return null;
    }
    return ms;
  } catch {
    return null;
  }
}

/** Called automatically when AppState moves to background/inactive. */
export async function recordAppBackgroundForSleep(): Promise<void> {
  const now = new Date();
  const hr = now.getHours();
  // Only record evening/night background timestamps (21:00 .. 05:59)
  if (hr >= 21 || hr <= 5) {
    try {
      await AsyncStorage.setItem(SLEEP_LAST_BG_KEY, String(now.getTime()));
    } catch {}
  }
}

/**
 * Called automatically when app opens.
 * 1) If active "Спать" timer exists (>= 20 min for nap or >= 1.5h for night), suggests confirming it
 *    (and automatically flags isNap=true if today already has a sleep log so it ADDS instead of overwriting).
 * 2) Otherwise checks overnight app-idle gap (3.5..13.5h) in the morning if today isn't logged yet.
 */
export async function detectMorningAutoSleep(): Promise<PendingAutoSleep | null> {
  const today = localIsoDate(new Date());
  const logs = await loadSleepLogs();
  const todayAlreadyLogged = logs.some((l) => l.date === today);

  const nowMs = Date.now();
  const bedtimeMs = await getActiveBedtimeMs();
  if (bedtimeMs) {
    const hrs = (nowMs - bedtimeMs) / 3600_000;
    const minHrs = todayAlreadyLogged ? 0.3 : 1.5;
    if (hrs >= minHrs && hrs <= 14) {
      return {
        date: today,
        hours: round1(hrs),
        bedTime: formatClock(bedtimeMs),
        wakeTime: formatClock(nowMs),
        isFromBedtimeBtn: true,
        isNap: todayAlreadyLogged,
      };
    }
  }

  if (todayAlreadyLogged) return null;

  const nowHour = new Date(nowMs).getHours();
  if (nowHour < 4 || nowHour > 14) return null;

  try {
    const rawBg = await AsyncStorage.getItem(SLEEP_LAST_BG_KEY);
    if (!rawBg) return null;
    const bgMs = Number(rawBg);
    if (!Number.isFinite(bgMs)) return null;
    const hrs = (nowMs - bgMs) / 3600_000;
    if (hrs >= 3.5 && hrs <= 13.5) {
      return {
        date: today,
        hours: round1(hrs),
        bedTime: formatClock(bgMs),
        wakeTime: formatClock(nowMs),
        isFromBedtimeBtn: false,
        isNap: false,
      };
    }
  } catch {}
  return null;
}

export async function dismissAutoSleepSuggestion(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SLEEP_LAST_BG_KEY);
    await AsyncStorage.removeItem(SLEEP_BEDTIME_KEY);
  } catch {}
}

export function computeSleepSummary(logs: SleepLogEntry[], fatigueScore = 0): SleepSummary {
  const today = localIsoDate(new Date());
  const byDate = new Map<string, SleepLogEntry>();
  logs.forEach((l) => byDate.set(l.date, l));

  const last7Days: Array<{
    date: string;
    shortDate: string;
    hours: number | null;
    nightHours: number;
    napHours: number;
  }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = localIsoDate(d);
    const entry = byDate.get(iso);
    last7Days.push({
      date: iso,
      shortDate: iso.split('-').slice(1).reverse().join('.'),
      hours: entry ? entry.hours : null,
      nightHours: entry ? round1(entry.nightHours ?? entry.hours) : 0,
      napHours: entry ? round1(entry.napHours ?? 0) : 0,
    });
  }

  const logged7 = last7Days.filter((d) => typeof d.hours === 'number') as Array<{
    date: string;
    shortDate: string;
    hours: number;
  }>;
  const avg7dHours = logged7.length > 0
    ? round1(logged7.reduce((acc, d) => acc + d.hours, 0) / logged7.length)
    : null;
  const sleepDebtHours = logged7.length > 0
    ? round1(Math.max(0, logged7.reduce((acc, d) => acc + Math.max(0, TARGET_SLEEP_HOURS - d.hours), 0)))
    : 0;

  let shortSleepStreak = 0;
  for (let i = last7Days.length - 1; i >= 0; i--) {
    const h = last7Days[i].hours;
    if (h === null) continue;
    if (h < 6.5) shortSleepStreak += 1;
    else break;
  }

  const todayLog = byDate.get(today) || null;
  const refHours = todayLog?.hours ?? avg7dHours ?? 7.5;
  let readiness = 100;
  if (refHours < 4) readiness -= 54;
  else if (refHours < 6) readiness -= 34;
  else if (refHours < 7) readiness -= 18;
  else if (refHours < 7.5) readiness -= 8;
  if (todayLog?.feeling === 'low') readiness -= 12;
  if (todayLog?.feeling === 'great') readiness += 4;
  readiness -= Math.round(fatigueScore * 0.35);
  readiness -= Math.min(18, Math.round(sleepDebtHours * 2.5));
  const readinessScore = Math.max(15, Math.min(100, Math.round(readiness)));

  const readinessBadge: 'green' | 'yellow' | 'red' =
    readinessScore >= 80 ? 'green' : readinessScore >= 58 ? 'yellow' : 'red';

  const readinessAdvice =
    readinessBadge === 'green'
      ? 'Зелёный свет: ЦНС свежая — можно пробовать шаг веса или новый рекорд.'
      : readinessBadge === 'yellow'
      ? 'Рабочий режим: иди по плановым весам, держи RIR 1–2 без лишнего отказа.'
      : refHours < 4
      ? 'Критический недосып (< 4 ч): не бери тяжёлые веса — сделай лёгкий памп или перенеси зал, поспи днём 20–90 мин.'
      : 'Недосып / усталость: оставь RIR 2–3 и не гони рекорды сегодня — береги ЦНС.';

  return {
    todayLog,
    avg7dHours,
    loggedDays7d: logged7.length,
    sleepDebtHours,
    shortSleepStreak,
    readinessScore,
    readinessBadge,
    readinessAdvice,
    last7Days,
  };
}

export interface SleepStrengthCorrelation {
  hasEnoughData: boolean;
  wellRestedAvgVolume: number;
  lowSleepAvgVolume: number;
  diffPercent: number;
}

export function computeSleepStrengthCorrelation(
  logs: SleepLogEntry[],
  sessions: WorkoutSessionLog[],
  profileId: string
): SleepStrengthCorrelation {
  const byDate = new Map<string, number>();
  logs.forEach((l) => byDate.set(l.date, l.hours));

  const goodVols: number[] = [];
  const lowVols: number[] = [];

  sessions
    .filter((s) => s.profileId === profileId && (s.totalVolume || 0) > 0)
    .forEach((s) => {
      const date = localIsoDate(new Date(s.finishedAt));
      const hrs = byDate.get(date);
      if (typeof hrs !== 'number') return;
      if (hrs >= 7.5) goodVols.push(s.totalVolume);
      else if (hrs < 6.5) lowVols.push(s.totalVolume);
    });

  if (goodVols.length === 0 || lowVols.length === 0) {
    return { hasEnoughData: false, wellRestedAvgVolume: 0, lowSleepAvgVolume: 0, diffPercent: 0 };
  }

  const avgGood = Math.round(goodVols.reduce((a, b) => a + b, 0) / goodVols.length);
  const avgLow = Math.round(lowVols.reduce((a, b) => a + b, 0) / lowVols.length);
  const diffPercent = avgLow > 0 ? Math.round(((avgGood - avgLow) / avgLow) * 100) : 0;

  return {
    hasEnoughData: true,
    wellRestedAvgVolume: avgGood,
    lowSleepAvgVolume: avgLow,
    diffPercent,
  };
}
