import { LoggedFoodEntry, MealType } from '../../types';
import { localIsoDate } from '../week';
import {
  DayComplianceStatus,
  SmartNutritionReport,
  SmartReportDay,
  SmartReportRange,
} from './types';

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return localIsoDate(dt);
}

function formatRuDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

const MEAL_RU: Record<MealType, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
};

const STATUS_RU: Record<DayComplianceStatus, string> = {
  ok: '✅ НОРМА',
  under: '⚠️ НЕДОЕЛ',
  over: '🔺 ПЕРЕЕЛ',
  unlogged: '❌ НЕ ЗАПИСЫВАЛ',
};

export function buildSmartNutritionReport(params: {
  foodLogs: LoggedFoodEntry[];
  targets: { kcal: number; protein: number; fats: number; carbs: number };
  range: SmartReportRange;
  profileName: string;
  waterLogs?: Record<string, number>;
  todayIso?: string;
}): SmartNutritionReport {
  const today = params.todayIso || localIsoDate(new Date());
  const logs = params.foodLogs || [];
  const waterLogs = params.waterLogs || {};

  const byDate = new Map<string, LoggedFoodEntry[]>();
  let earliestDate = today;
  for (const entry of logs) {
    if (!entry.date) continue;
    const dayKey = String(entry.date).slice(0, 10);
    const list = byDate.get(dayKey) || [];
    list.push(entry);
    byDate.set(dayKey, list);
    if (dayKey < earliestDate) earliestDate = dayKey;
  }

  let startDate = today;
  let rangeLabel = 'За всё время';
  if (params.range === 'all') {
    startDate = logs.length > 0 ? earliestDate : today;
    rangeLabel = 'За всё время';
  } else {
    startDate = shiftIsoDate(today, -(params.range - 1));
    rangeLabel = params.range === 3 ? '3 дня' : params.range === 7 ? '7 дней' : '30 дней';
  }

  const days: SmartReportDay[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= today && guard < 1500) {
    const entries = byDate.get(cursor) || [];
    const totals = entries.reduce(
      (acc, e) => ({
        kcal: acc.kcal + (e.kcal || 0),
        protein: acc.protein + (e.protein || 0),
        fats: acc.fats + (e.fats || 0),
        carbs: acc.carbs + (e.carbs || 0),
      }),
      { kcal: 0, protein: 0, fats: 0, carbs: 0 }
    );
    const kcal = Math.round(totals.kcal);
    const protein = round1(totals.protein);
    const fats = round1(totals.fats);
    const carbs = round1(totals.carbs);
    const kcalDelta = kcal - params.targets.kcal;
    const proteinDelta = round1(protein - params.targets.protein);

    let status: DayComplianceStatus = 'unlogged';
    if (entries.length === 0 || kcal <= 0) {
      status = 'unlogged';
    } else if (kcal < params.targets.kcal * 0.85) {
      status = 'under';
    } else if (kcal > params.targets.kcal * 1.1) {
      status = 'over';
    } else {
      status = 'ok';
    }

    const lowProtein = status !== 'unlogged' && protein < params.targets.protein * 0.85;

    days.push({
      date: cursor,
      entries,
      kcal,
      protein,
      fats,
      carbs,
      kcalDelta,
      proteinDelta,
      status,
      lowProtein,
    });
    cursor = shiftIsoDate(cursor, 1);
    guard += 1;
  }

  const totalDays = days.length;
  const loggedList = days.filter((d) => d.status !== 'unlogged');
  const loggedDays = loggedList.length;
  const unloggedDays = days.filter((d) => d.status === 'unlogged').length;
  const okDays = days.filter((d) => d.status === 'ok').length;
  const underDays = days.filter((d) => d.status === 'under').length;
  const overDays = days.filter((d) => d.status === 'over').length;
  const lowProteinDays = days.filter((d) => d.lowProtein).length;
  const disciplinePct = totalDays > 0 ? Math.round((loggedDays / totalDays) * 100) : 0;

  let currentStreak = 0;
  let streakIdx = days.length - 1;
  if (streakIdx >= 0 && days[streakIdx].status === 'unlogged') {
    streakIdx -= 1;
  }
  while (streakIdx >= 0 && days[streakIdx].status !== 'unlogged') {
    currentStreak += 1;
    streakIdx -= 1;
  }

  const avgLogged = loggedDays > 0
    ? {
        kcal: Math.round(loggedList.reduce((s, d) => s + d.kcal, 0) / loggedDays),
        protein: round1(loggedList.reduce((s, d) => s + d.protein, 0) / loggedDays),
        fats: round1(loggedList.reduce((s, d) => s + d.fats, 0) / loggedDays),
        carbs: round1(loggedList.reduce((s, d) => s + d.carbs, 0) / loggedDays),
      }
    : { kcal: 0, protein: 0, fats: 0, carbs: 0 };

  const totalKcalDelta = loggedList.reduce((s, d) => s + d.kcalDelta, 0);

  const lines: string[] = [];
  lines.push(`ОТЧЁТ ПО ПИТАНИЮ И КБЖУ — ${params.profileName.toUpperCase()}`);
  lines.push(`Период: ${rangeLabel} (${formatRuDate(startDate)} — ${formatRuDate(today)}, всего ${totalDays} дн.)`);
  lines.push(`Дневная цель: ${params.targets.kcal} ккал | Б: ${params.targets.protein} г | Ж: ${params.targets.fats} г | У: ${params.targets.carbs} г`);
  lines.push('============================================================');
  lines.push('СВОДКА ДИСЦИПЛИНЫ:');
  lines.push(`- Заполнено дней: ${loggedDays} из ${totalDays} (${disciplinePct}%)`);
  lines.push(`- Текущая серия (streak): ${currentStreak} дн.`);
  lines.push(`- ✅ В норме (85-110% цели): ${okDays} дн.`);
  lines.push(`- ⚠️ Недоел (<85% цели): ${underDays} дн.`);
  lines.push(`- 🔺 Переел (>110% цели): ${overDays} дн.`);
  lines.push(`- ❌ Не записывал вообще: ${unloggedDays} дн.`);
  lines.push(`- Недобор белка (<85% цели): ${lowProteinDays} дн.`);
  lines.push('');
  lines.push('СРЕДНЕЕ ПО ЗАПИСАННЫМ ДНЯМ:');
  if (loggedDays > 0) {
    const sign = totalKcalDelta >= 0 ? '+' : '';
    lines.push(`- КБЖУ в среднем: ${avgLogged.kcal} ккал | Б: ${avgLogged.protein} г | Ж: ${avgLogged.fats} г | У: ${avgLogged.carbs} г`);
    lines.push(`- Суммарный баланс калорий за записанные дни: ${sign}${totalKcalDelta} ккал`);
  } else {
    lines.push('- За выбранный период записей пока нет.');
  }

  const underDates = days.filter((d) => d.status === 'under');
  const unloggedDates = days.filter((d) => d.status === 'unlogged');
  if (underDates.length > 0 || unloggedDates.length > 0) {
    lines.push('');
    lines.push('ПРОБЛЕМНЫЕ ДНИ (НЕДОЕЛ / ПРОПУСКИ):');
    if (underDates.length > 0) {
      lines.push(
        `- Недоел: ${underDates
          .map((d) => `${formatRuDate(d.date)} (${d.kcal} ккал, ${d.kcalDelta} ккал)`)
          .join('; ')}`
      );
    }
    if (unloggedDates.length > 0) {
      lines.push(`- Не записывал: ${unloggedDates.map((d) => formatRuDate(d.date)).join(', ')}`);
    }
  }

  lines.push('');
  lines.push('============================================================');
  lines.push('ДЕТАЛЬНЫЙ ЛОГ ПО ДНЯМ (ОТ НОВЫХ К СТАРЫМ):');
  lines.push('');

  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    const deltaStr = d.kcalDelta >= 0 ? `+${d.kcalDelta}` : `${d.kcalDelta}`;
    const proteinNote = d.lowProtein ? ` | ⚠️ мало белка (${d.protein}/${params.targets.protein} г)` : '';

    const waterMl = waterLogs[d.date] || 0;
    const waterSuffix = waterMl > 0 ? ` | 💧 ${waterMl} мл` : '';
    if (d.status === 'unlogged') {
      lines.push(`[${formatRuDate(d.date)}] ${STATUS_RU.unlogged} — 0 записей${waterSuffix}`);
    } else {
      lines.push(
        `[${formatRuDate(d.date)}] ${STATUS_RU[d.status]} | ${d.kcal} / ${params.targets.kcal} ккал (${deltaStr}) | Б ${d.protein} · Ж ${d.fats} · У ${d.carbs}${waterSuffix}${proteinNote}`
      );
      for (const entry of d.entries) {
        const mealName = entry.meal && MEAL_RU[entry.meal] ? MEAL_RU[entry.meal] : 'Приём';
        lines.push(
          `   • [${mealName}] ${entry.name} (${entry.grams} г) — ${Math.round(entry.kcal)} ккал | Б ${round1(entry.protein)} · Ж ${round1(entry.fats)} · У ${round1(entry.carbs)}`
        );
      }
    }
  }

  return {
    range: params.range,
    rangeLabel,
    startDate,
    endDate: today,
    totalDays,
    loggedDays,
    unloggedDays,
    okDays,
    underDays,
    overDays,
    lowProteinDays,
    disciplinePct,
    currentStreak,
    avgLogged,
    totalKcalDelta,
    days,
    textReport: lines.join('\n'),
  };
}
