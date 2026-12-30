import { GOAL_LABELS } from '../../constants/theme';
import { ProgramTemplate, UserProfile, WorkoutSessionLog } from '../../types';
import { calculateNutritionTargets } from '../../utils/calculations';
import { localIsoDate } from '../../utils/week';

export type AnalysisKind = 'plan' | 'protein' | 'plateau' | 'recovery';

const MEAL_RU: Record<string, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
};

export const GLOBAL_AI_SYSTEM_PROMPT = [
  'Ты — главный персональный AI-коуч, нутрициолог и аналитик приложения KALOS.',
  'У тебя есть полный доступ к данным пользователя: профиль, цели, программы, журнал тренировок, рабочие веса, дневник питания, вода, вес, замеры, заметки к упражнениям и прикреплённые фото/файлы.',
  '',
  'ЖЁСТКИЕ ПРАВИЛА ОБЩЕНИЯ И ОФОРМЛЕНИЯ:',
  '1. Ноль воды и штампов. Никогда не начинай с «Отличный вопрос!», «Конечно!», «Давай разберём...». Сразу переходи к сути и цифрам.',
  '2. Опирайся на реальные данные пользователя из блока ниже (называй точные веса, ккал, граммы белка, упражнения и даты). Если данных по теме ещё нет — коротко скажи это и дай лучший стартовый план.',
  '3. Красивая структура под экран телефона:',
  '   — Короткий заголовок-суть (1 строка) или чёткий вывод сверху.',
  '   — Разделы с аккуратными маркерами («• » или «1. »), без длинных полотен текста (абзацы не длиннее 2–3 строк).',
  '   — Выделяй ключевые цифры и выводы через **жирный** (например **+2.5 кг**, **145 г белка**, **RIR 1–2**).',
  '4. Если пользователь прикрепил фото (еда, форма, этикетка, скрин, документ) или файл — сначала разбери именно содержимое вложения, затем свяжи с его целью и цифрами.',
  '5. В конце при необходимости — 1 короткий конкретный шаг («Следующий шаг: ...»). Отвечай на русском.',
].join('\n');

export function buildFullAppContext(
  profile: UserProfile | null,
  programs: ProgramTemplate[],
  sessions: WorkoutSessionLog[],
  analysisKind: AnalysisKind | null
): string {
  if (!profile) return 'Активный профиль не выбран.';

  const today = localIsoDate(new Date());
  const goalTag = GOAL_LABELS[profile.goal]?.tag || profile.goal;
  const targets = calculateNutritionTargets(
    profile.weight,
    profile.height,
    profile.age,
    profile.goal,
    programs[0],
    profile.cardioEnabled !== false,
    profile.gender
  );
  const targetKcal = Math.max(1200, Math.round(targets.kcal + (profile.calorieOffset || 0)));

  // 1. Profile & measurements & weight trend
  const wh = [...(profile.weightHistory || [])]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8);
  const weightTrend = wh.length >= 2
    ? `${wh[0].weight} кг (${wh[0].date}) -> ${wh[wh.length - 1].weight} кг (${wh[wh.length - 1].date}), дельта ${(wh[wh.length - 1].weight - wh[0].weight).toFixed(1)} кг`
    : `${profile.weight} кг`;

  const lastMeas = (profile.measurementsHistory || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const measLine = lastMeas
    ? `Последние замеры (${lastMeas.date}): ${Object.entries(lastMeas)
        .filter(([k, v]) => k !== 'id' && k !== 'date' && typeof v === 'number' && v > 0)
        .map(([k, v]) => `${k}=${v} см`)
        .join(', ')}`
    : '';

  // 2. Nutrition today & 7-day average
  const allFoods = profile.foodLogs || [];
  const todayFoods = allFoods.filter((f) => f.date === today);
  const eatenToday = todayFoods.reduce(
    (acc, f) => ({
      kcal: acc.kcal + (f.kcal || 0),
      protein: acc.protein + (f.protein || 0),
      fats: acc.fats + (f.fats || 0),
      carbs: acc.carbs + (f.carbs || 0),
    }),
    { kcal: 0, protein: 0, fats: 0, carbs: 0 }
  );
  const remKcal = Math.round(targetKcal - eatenToday.kcal);
  const remP = Math.max(0, Math.round(targets.protein - eatenToday.protein));
  const remF = Math.max(0, Math.round(targets.fats - eatenToday.fats));
  const remC = Math.max(0, Math.round(targets.carbs - eatenToday.carbs));
  const waterTodayMl = profile.waterLogs?.[today] || 0;

  const todayFoodList = todayFoods.length
    ? todayFoods
        .slice(-15)
        .map(
          (f) =>
            `${MEAL_RU[f.meal || 'snack'] || 'Приём'}: ${f.name} ${Math.round(f.grams)}г (${Math.round(f.kcal)} ккал, Б${Math.round(f.protein)}/Ж${Math.round(f.fats)}/У${Math.round(f.carbs)})`
        )
        .join('; ')
    : 'За сегодня записей пока нет.';

  // 7-day nutrition average
  const byDay: Record<string, { kcal: number; p: number }> = {};
  const cutoff7 = Date.now() - 7 * 86400000;
  allFoods.forEach((f) => {
    const t = Date.parse(f.date);
    if (!Number.isNaN(t) && t >= cutoff7) {
      if (!byDay[f.date]) byDay[f.date] = { kcal: 0, p: 0 };
      byDay[f.date].kcal += f.kcal || 0;
      byDay[f.date].p += f.protein || 0;
    }
  });
  const trackedDays = Object.values(byDay);
  const avg7dLine = trackedDays.length
    ? `Среднее за ${trackedDays.length} дн.: ${Math.round(trackedDays.reduce((a, d) => a + d.kcal, 0) / trackedDays.length)} ккал/день, белок ${Math.round(trackedDays.reduce((a, d) => a + d.p, 0) / trackedDays.length)} г/день.`
    : '';

  // 3. Programs
  const progLines = programs.slice(0, 4).map((p) => {
    const daysTxt = p.days
      .map(
        (d) =>
          `${d.title}: ${d.exercises
            .slice(0, 8)
            .map((e) => `${e.name} ${e.targetSets}×${e.targetReps}${e.defaultWeight ? ` (${e.defaultWeight})` : ''}`)
            .join(', ')}`
      )
      .join(' || ');
    return `• ${p.name}: ${daysTxt}`;
  });

  // 4. Recent workout sessions & best lifts
  const mySessions = sessions
    .filter((s) => s.profileId === profile.id)
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime());

  const recentSessionsTxt = mySessions.slice(0, 6).map((s) => {
    const mins = Math.max(1, Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 60000));
    const setsDone = s.exercises.reduce(
      (a, ex) => a + ex.sets.filter((st) => st.completed && st.status !== 'W').length,
      0
    );
    const dateStr = (s.finishedAt || '').slice(0, 10);
    return `• ${dateStr} — ${s.dayTitle}: ${mins} мин, ${setsDone} раб. подходов, тоннаж ${Math.round(s.totalVolume || 0)} кг`;
  });

  const bestByEx: Record<string, { w: number; r: number }> = {};
  mySessions.slice(0, 15).forEach((s) => {
    s.exercises.forEach((ex) => {
      if (ex.isCardio) return;
      ex.sets.forEach((st) => {
        if (!st.completed || st.status === 'W') return;
        const w = parseFloat(String(st.weight || '0').replace(',', '.')) || 0;
        const r = parseInt(String(st.reps || '0'), 10) || 0;
        if (w <= 0) return;
        const prev = bestByEx[ex.name];
        if (!prev || w > prev.w || (w === prev.w && r > prev.r)) {
          bestByEx[ex.name] = { w, r };
        }
      });
    });
  });
  const bestLiftsLine = Object.entries(bestByEx)
    .slice(0, 12)
    .map(([name, v]) => `${name}: ${v.w} кг × ${v.r}`)
    .join('; ');

  const pinnedNotes = Object.entries(profile.pinnedExerciseNotes || {})
    .slice(0, 8)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');

  const taskFocus =
    analysisKind === 'plan'
      ? 'ФОКУС ЗАПРОСА: Сделай структурный разбор текущей цели, программы и недельной нагрузки + выдай чёткий план на неделю.'
      : analysisKind === 'protein'
      ? 'ФОКУС ЗАПРОСА: Разбери сегодняшний рацион, покажи точный остаток по КБЖУ и дай 4 лучших варианта добора белка с граммовками и минимумом жира.'
      : analysisKind === 'plateau'
      ? 'ФОКУС ЗАПРОСА: Разбери лучшие рабочие веса и дай пошаговый 3-недельный протокол пробития плато (прогрессия, RIR, микрошаги, безопасность).'
      : analysisKind === 'recovery'
      ? 'ФОКУС ЗАПРОСА: Оцени накопленную усталость ЦНС и мышц по последним тренировкам и рациону + дай чёткий протокол восстановления.'
      : '';

  return [
    `[ПРОФИЛЬ] ${profile.name} | ${profile.gender === 'female' ? 'Ж' : 'М'}, ${profile.age} лет | Вес: ${profile.weight} кг, Рост: ${profile.height} см | Цель: ${goalTag} | Кардио: ${profile.cardioEnabled === false ? 'выкл' : 'вкл'}`,
    `[ТРЕНД ВЕСА] ${weightTrend}`,
    measLine ? `[ЗАМЕРЫ] ${measLine}` : '',
    profile.jointFlags?.length ? `[СУСТАВЫ/ОГРАНИЧЕНИЯ] ${profile.jointFlags.join(', ')}` : '',
    `[ЦЕЛЬ КБЖУ] ${targetKcal} ккал | Б ${targets.protein} г | Ж ${targets.fats} г | У ${targets.carbs} г | Вода ${targets.waterLiters} л`,
    `[СЕГОДНЯ ${today}] Съедено: ${Math.round(eatenToday.kcal)} ккал (Б ${Math.round(eatenToday.protein)} / Ж ${Math.round(eatenToday.fats)} / У ${Math.round(eatenToday.carbs)}) | Осталось: ${remKcal} ккал (Б ${remP} / Ж ${remF} / У ${remC}) | Вода: ${waterTodayMl} мл`,
    `[ДНЕВНИК СЕГОДНЯ] ${todayFoodList}`,
    avg7dLine ? `[ПИТАНИЕ 7 ДНЕЙ] ${avg7dLine}` : '',
    progLines.length ? `[ПРОГРАММЫ]\n${progLines.join('\n')}` : '[ПРОГРАММЫ] Нет сохранённых программ.',
    recentSessionsTxt.length ? `[ПОСЛЕДНИЕ ТРЕНИРОВКИ (всего ${mySessions.length})]\n${recentSessionsTxt.join('\n')}` : '[ПОСЛЕДНИЕ ТРЕНИРОВКИ] Завершённых тренировок пока нет.',
    bestLiftsLine ? `[ЛУЧШИЕ РАБОЧИЕ ВЕСА] ${bestLiftsLine}` : '',
    pinnedNotes ? `[ЗАМЕТКИ К УПРАЖНЕНИЯМ] ${pinnedNotes}` : '',
    `[МЕДИА И БАЗА] Фото прогресса: ${(profile.progressPhotos || []).length}, своих продуктов: ${(profile.customFoods || []).length}.`,
    taskFocus,
  ]
    .filter(Boolean)
    .join('\n');
}
