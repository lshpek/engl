import { ProgramTemplate, UserProfile, WorkoutSessionLog } from '../types';
import { getMondayIso, localIsoDate } from './week';
import { calculateNutritionTargets } from './calculations';

/**
 * «Хирон» — плавающий тренер-качок в греческом стиле.
 * Здесь только чистая логика: какие реплики он говорит и какое настроение показать.
 */

export type ChuggerMood = 'idle' | 'hype' | 'party' | 'greek';

export interface ChuggerLine {
  mood: ChuggerMood;
  text: string;
}

export interface ChuggerInput {
  profile: UserProfile | null;
  sessions: WorkoutSessionLog[];
  program?: ProgramTemplate | null;
  /** Текущая вкладка — чтобы реплики были в тему экрана. */
  tab?: 'workouts' | 'analytics' | 'nutrition' | 'profiles';
  now?: Date;
}

const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const isValidDate = (value: Date): boolean => !Number.isNaN(value.getTime());

/** Сколько дней подряд (считая сегодня или вчера) были завершённые тренировки. */
export function countWorkoutStreak(sessions: WorkoutSessionLog[], now: Date = new Date()): number {
  const days = new Set<string>();
  for (const session of sessions || []) {
    const finished = new Date(session.finishedAt);
    if (!isValidDate(finished)) continue;
    days.add(localIsoDate(finished));
  }
  const cursor = startOfDay(now);
  if (!days.has(localIsoDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(localIsoDate(cursor))) return 0;
  }
  let streak = 0;
  while (days.has(localIsoDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Была ли уже тренировка сегодня. */
export function hasWorkoutToday(sessions: WorkoutSessionLog[], now: Date = new Date()): boolean {
  const today = localIsoDate(now);
  return (sessions || []).some((session) => {
    const finished = new Date(session.finishedAt);
    return isValidDate(finished) && localIsoDate(finished) === today;
  });
}

/** Сколько тренировок на этой неделе (по плану программы). */
export function countWorkoutsThisWeek(sessions: WorkoutSessionLog[], now: Date = new Date()): number {
  const monday = getMondayIso(now);
  const today = localIsoDate(now);
  return (sessions || []).filter((session) => {
    const finished = new Date(session.finishedAt);
    if (!isValidDate(finished)) return false;
    const day = localIsoDate(finished);
    return day >= monday && day <= today;
  }).length;
}

export interface NutritionDayTotals {
  kcal: number;
  protein: number;
}

/** Съедено сегодня (ккал и белок) по дневнику профиля. */
export function getTodayNutrition(profile: UserProfile | null, now: Date = new Date()): NutritionDayTotals {
  const today = localIsoDate(now);
  let kcal = 0;
  let protein = 0;
  for (const entry of profile?.foodLogs || []) {
    if (entry.date !== today) continue;
    kcal += Number.isFinite(entry.kcal) ? entry.kcal : 0;
    protein += Number.isFinite(entry.protein) ? entry.protein : 0;
  }
  return { kcal: Math.round(kcal), protein: Math.round(protein) };
}

const PARTY_TRAINED = [
  'Тренировка закрыта. Зевс бы одобрил. 💪',
  'Ещё один день в зале — ещё одна страница «Илиады».',
  'Сет за сетом — и ты уже ближе к Олимпу.',
  'Зал сегодня покорён. Мышцы ещё не знают, но уже растут.',
];
const PARTY_FOOD = [
  'Белка в норме. Мышцы довольны, я — тем более.',
  'Дневник закрыт красиво. Так держать, атлет.',
];
const PARTY_WEEK = [
  'Неделя закрыта по плану. Снимай лавровый венок — ты его заслужил.',
];
const HYPE_STREAK = [
  'Серия {n} дн. Спартанцы бы записали это в летопись.',
  '{n} дней подряд. Лавровый венок уже жмёт, но я не жалуюсь.',
];
const HYPE_SURPLUS = [
  'Профицит? Это не перебор, это масса. Вперёд, Геракл.',
];
const IDLE_EVENING = [
  'День без зала — это тоже день. Но завтра — без отговорок, идёт?',
  'Солнце садится, а подходы — нет. Ещё успеешь на 20 минут?',
];
const IDLE_PROTEIN = [
  'Белка не добрано: {n} г. Скажи, чем добить, — подскажу.',
  'До нормы белка {n} г. Творог — это амброзия, между нами.',
];
const IDLE_WEEK = [
  'На этой неделе {done} из {plan}. План сам себя не выполнит.',
];
const GENERIC: ChuggerLine[] = [
  { mood: 'greek', text: 'Я не бог, я только тренер. Но мышцы растут у тех, кто приходит.' },
  { mood: 'idle', text: 'Овсянка — амброзия. Ты вообще пробовал без сахара?' },
  { mood: 'greek', text: 'Дельты растут от махов. И от характера.' },
  { mood: 'idle', text: 'Мой пресс — результат дисциплины. И мрамора. В основном мрамора.' },
  { mood: 'greek', text: 'Не сравнивай себя со мной. Я слеплен из полигонов.' },
  { mood: 'idle', text: 'Секрет успеха: ещё один подход. И ещё один. Ладно, хватит.' },
  { mood: 'greek', text: 'Кардио — это не наказание. Это... ну ладно, наказание.' },
  { mood: 'idle', text: 'Сон — второй зал. Не пропускай его.' },
  { mood: 'greek', text: 'Стакан воды — и ты уже чуть более олимпиец.' },
  { mood: 'idle', text: 'Атлет, ты сильнее, чем вчера. Я проверял.' },
];

const TAB_LINES: Record<NonNullable<ChuggerInput['tab']>, ChuggerLine[]> = {
  workouts: [
    { mood: 'hype', text: 'Разминка — не формальность. Я, между прочим, мраморный, и то греюсь.' },
    { mood: 'greek', text: 'Выбери день и вперёд. Олимп не ждёт, он на связи.' },
    { mood: 'idle', text: 'Помни: техника важнее эго. Эго потом отдохнёт.' },
  ],
  analytics: [
    { mood: 'greek', text: 'Цифры не врут. В отличие от моих кубиков — они из полигонов.' },
    { mood: 'idle', text: 'Смотри не на один день, а на тренд. Я вот рос годами.' },
    { mood: 'hype', text: 'Вес прыгает туда-сюда — это нормально. Главное, чтобы результат рос.' },
  ],
  nutrition: [
    { mood: 'greek', text: 'Белок — это амброзия смертных. Творог — тоже.' },
    { mood: 'idle', text: 'Не забывай про воду. Я без неё каменею.' },
    { mood: 'hype', text: 'Дневник ведётся — значит, победа уже наполовину в кармане.' },
  ],
  profiles: [
    { mood: 'greek', text: 'Тут можно спрятать меня в настройках. Но зачем? Я же хорош.' },
    { mood: 'idle', text: 'Тему подбери под настроение. Я-то всегда в золоте.' },
    { mood: 'greek', text: 'Резервная копия — как страховка для атлета. Сделай её.' },
  ],
};

const pickFrom = (lines: string[], rng: () => number): string => lines[Math.min(lines.length - 1, Math.floor(rng() * lines.length))];

/**
 * Возвращает упорядоченный список реплик под текущую ситуацию:
 * сначала контекстные (тренировка/еда/серия), потом общие мемные.
 */
export function getChuggerLines(input: ChuggerInput, rng: () => number = Math.random): ChuggerLine[] {
  const { profile, sessions, program, tab } = input;
  const now = input.now ?? new Date();
  const result: ChuggerLine[] = [];
  const push = (mood: ChuggerMood, text: string) => result.push({ mood, text });

  if (profile) {
    const today = getTodayNutrition(profile, now);
    let target = { kcal: 0, protein: 0 };
    try {
      target = calculateNutritionTargets(
        profile.weight,
        profile.height,
        profile.age,
        profile.goal,
        program || undefined,
        profile.cardioEnabled !== false,
        profile.gender,
      );
    } catch {
      // Некорректные данные профиля — просто пропускаем реплики про КБЖУ.
    }
    const trainedToday = hasWorkoutToday(sessions, now);
    const streak = countWorkoutStreak(sessions, now);
    const weekDone = countWorkoutsThisWeek(sessions, now);
    const planPerWeek = Math.max(0, program?.days?.length || 0);

    if (trainedToday) push('party', pickFrom(PARTY_TRAINED, rng));
    if (today.protein > 0 && target.protein > 0 && today.protein >= target.protein * 0.9) {
      push('party', pickFrom(PARTY_FOOD, rng));
    }
    if (planPerWeek > 0 && weekDone >= planPerWeek) push('party', pickFrom(PARTY_WEEK, rng));
    if (streak >= 3) push('hype', pickFrom(HYPE_STREAK, rng).replace('{n}', String(streak)));
    if (target.kcal > 0 && today.kcal > target.kcal * 1.15) push('hype', pickFrom(HYPE_SURPLUS, rng));
    if (!trainedToday && now.getHours() >= 17) push('idle', pickFrom(IDLE_EVENING, rng));
    if (today.kcal > 0 && target.protein > 0 && today.protein < target.protein - 15) {
      push('idle', pickFrom(IDLE_PROTEIN, rng).replace('{n}', String(Math.round(target.protein - today.protein))));
    }
    if (!trainedToday && planPerWeek > 0 && weekDone < planPerWeek) {
      push('greek', pickFrom(IDLE_WEEK, rng).replace('{done}', String(weekDone)).replace('{plan}', String(planPerWeek)));
    }
  }

  if (tab) {
    const pool = TAB_LINES[tab];
    if (pool && pool.length) {
      const tabLine = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
      // Тематическая реплика экрана всегда идёт сразу после контекстных
      // (тренировка/еда/серия), чтобы её было видно при листании.
      result.splice(Math.min(result.length, 3), 0, tabLine);
    }
  }

  // Общие реплики добивают список до 6, чтобы листать было интересно.
  const shuffle = (items: ChuggerLine[]) => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  for (const generic of shuffle(GENERIC)) {
    if (result.length >= 6) break;
    if (result.some((line) => line.text === generic.text)) continue;
    result.push(generic);
  }
  return result;
}

/** Одна случайная реплика из актуального списка. */
export function pickChuggerLine(input: ChuggerInput, rng: () => number = Math.random): ChuggerLine {
  const lines = getChuggerLines(input, rng);
  return lines[Math.min(lines.length - 1, Math.floor(rng() * lines.length))];
}

/** Быстрые фразы для мини-диалога. */
export const CHUGGER_QUICK_PROMPTS: string[] = [
  'Мотивируй!',
  'Как дела?',
  'Что поесть?',
  'Сколько белка?',
  'Что сегодня по плану?',
];

const REPLY_FALLBACKS = [
  'Коротко и по делу: дисциплина сильнее мотивации. Ещё один подход — и ты уже другой человек. 💪',
  'Хм, интересный вопрос. Я всё же тренер, а не оракул: спроси про зал, еду или мотивацию — там я бог.',
  'Я бы ответил мудро, но вместо этого скажу просто: не ной и делай. Олимп любит упорных.',
  'Ты знаешь, что нужно делать. Я лишь напоминаю: вода, белок, сон, штанга. Всё остальное — детали.',
  'Звучит как план. Давай так: маленький шаг сегодня важнее идеального плана на завтра.',
];

const REPLY_MOTIVATION = [
  'Ты не устал — ты просто ещё не размялся. Вставай, 20 минут, и ты снова герой. ⚡',
  'Лень — это разминка перед подвигом. Один подход — и она сбежит.',
  'Мышцы не знают слова «потом». Они знают только «сегодня». Вперёд, атлет!',
  'Слабый день — не повод для слабого решения. Сделай минимум, но сделай.',
];

const REPLY_GREETING = [
  'Здорово, атлет! Я в форме, пресс на месте, лавры не жмут. Как сам?',
  'Приветствую! Хирон на связи. Готов сегодня немножко стать легендой?',
  'Здравствуй, воин! Зевс на обеде, так что сегодня тренер — я.',
];

const REPLY_FOOD = [
  'Курица, рис, овощи — база. Творог на десерт. Скучно? Зато растёт.',
  'Белок — в каждый приём, углеводы — вокруг тренировки, жиры — не забывай. И воду!',
  'Не усложняй: яйца, творог, курица, рыба, крупы, овощи. Остальное — соусы для настроения.',
];

const REPLY_SLEEP = [
  'Сон — это анаболик, который не продаётся в банке. 7–8 часов, и мышцы скажут спасибо.',
  'Недосып бьёт по силе и по аппетиту. Сегодня — спать по-олимпийски.',
];

const REPLY_PAIN = [
  'Боль — красный флаг, а не повод для подвига. Снизь вес, отметь сустав в профиле; если не проходит — к врачу.',
  'Герой не тот, кто терпит боль, а тот, кто вовремя тормозит. Отдохни и вернись сильнее.',
];

const REPLY_IDENTITY = [
  'Я Хирон — тренер-олимпиец. Слеплен из полигонов, закалён в зале, характер — золото.',
  'Хирон, к твоим услугам. Накачан, бронзов, с лавровым венком. Живу в правом нижнем углу, но душой — на Олимпе.',
];

const REPLY_THANKS = [
  'Не благодари, атлет. Просто приди на следующую тренировку — это лучшая награда.',
  'Рад служить! Лавры лаврами, а прогресс — твой.',
];

const REPLY_BYE = [
  'Иди, атлет. Олимп ждёт. Я буду здесь — присмотрю за твоим прогрессом.',
  'До встречи! Помни: вода, белок, сон, штанга.',
];

const REPLY_VOICE = [
  'Голос у меня — как у Зевса после раскачки. Зажми меня и говори, я слушаю.',
  'Слышу тебя, атлет. Говори коротко и по делу — как подходы делаешь.',
];

const pickReply = (lines: string[], rng: () => number): string =>
  lines[Math.min(lines.length - 1, Math.floor(rng() * lines.length))];

/**
 * Локальный «живой» ответ Хирона на короткую реплику пользователя.
 * Без сети и API-ключей; контекст (профиль, тренировки, питание) подмешивается в ответ.
 */
export function getChuggerReply(inputText: string, input: ChuggerInput, rng: () => number = Math.random): string {
  const raw = (inputText || '').trim();
  if (!raw) return 'Я слушаю, атлет. Скажи, что нужно.';
  const text = raw.toLowerCase().replace(/ё/g, 'е');
  const now = input.now ?? new Date();
  const { profile, sessions, program } = input;
  const has = (re: RegExp) => re.test(text);

  if (has(/(привет|здоров|здаров|хай|доброе утро|добрый день|добрый вечер|ку\b|hello|hi\b)/)) {
    return pickReply(REPLY_GREETING, rng);
  }
  if (has(/(как дела|как сам|как ты|че как|настроение|чем занят)/)) {
    const trained = hasWorkoutToday(sessions, now);
    return trained
      ? 'Отлично! Ты уже закрыл тренировку — я аж засиял бронзой. Отдыхай, герой. 💪'
      : 'В форме! Пресс кубиками, венок золотой. А вот ты давно штангу держал? Я слежу. 👀';
  }
  if (has(/(мотив|вдохнов|лень|не хочу|устал|тяжело|депресс|нет сил|сдаюсь|опустил)/)) {
    if (hasWorkoutToday(sessions, now)) return 'Ты сегодня уже сделал главное. Устал — это нормально. Восстановление — тоже тренировка.';
    return pickReply(REPLY_MOTIVATION, rng);
  }
  if (has(/(кто ты|как тебя|твое имя|имя|хирон|что ты за|ты кто)/)) {
    return pickReply(REPLY_IDENTITY, rng);
  }
  if (has(/(голос|говори|озвучь|скажи вслух)/)) {
    return pickReply(REPLY_VOICE, rng);
  }
  if (has(/(болит|травм|колен|спин|плеч|локот|запяст|сустав|больно)/)) {
    return pickReply(REPLY_PAIN, rng);
  }
  if (has(/(сон|спать|высп|бессон|недосып)/)) {
    return pickReply(REPLY_SLEEP, rng);
  }
  if (has(/(спасибо|благодар|спс|thanks)/)) {
    return pickReply(REPLY_THANKS, rng);
  }
  if (has(/(пока|до встречи|увидимся|до завтра|bye)/)) {
    return pickReply(REPLY_BYE, rng);
  }

  const trainedToday = hasWorkoutToday(sessions, now);
  const streak = countWorkoutStreak(sessions, now);
  const weekDone = countWorkoutsThisWeek(sessions, now);
  const planPerWeek = Math.max(0, program?.days?.length || 0);

  if (has(/(еда|поесть|покушать|что съесть|перекус|обед|ужин|завтрак|рецепт|приготовить)/)) {
    const today = getTodayNutrition(profile, now);
    let target = { kcal: 0, protein: 0 };
    try {
      if (profile) {
        target = calculateNutritionTargets(profile.weight, profile.height, profile.age, profile.goal, program || undefined, profile.cardioEnabled !== false, profile.gender);
      }
    } catch {
      // ignore
    }
    if (target.protein > 0 && today.protein < target.protein - 15) {
      return `До нормы белка ещё ${Math.round(target.protein - today.protein)} г. Курица, творог или яйца — и ты в форме.`;
    }
    return pickReply(REPLY_FOOD, rng);
  }
  if (has(/(белок|протеин|бжу|кбжу|калори|калораж|норм[ауы] белка)/)) {
    if (!profile) return 'Заполни профиль — и я посчитаю твою норму белка.';
    const today = getTodayNutrition(profile, now);
    let target = { kcal: 0, protein: 0 };
    try {
      target = calculateNutritionTargets(profile.weight, profile.height, profile.age, profile.goal, program || undefined, profile.cardioEnabled !== false, profile.gender);
    } catch {
      // ignore
    }
    const left = Math.max(0, Math.round(target.protein - today.protein));
    return left > 0
      ? `Твоя цель — ${Math.round(target.protein)} г белка. Съедено ${today.protein} г, осталось ${left} г. Добей — и мышцы скажут спасибо.`
      : `Белок в норме: ${today.protein} г при цели ${Math.round(target.protein)} г. Красавец!`;
  }
  if (has(/(вес|похуд|набрать|масс|жир|сушк|рельеф|похудеть)/)) {
    const goal = profile?.goal;
    if (goal === 'cut') return 'Твоя цель — рельеф. Держи белок высоким, дефицит мягким, шаги — каждый день. Жир уйдёт, мышцы останутся.';
    if (goal === 'mass') return 'Твоя цель — масса. Ешь чуть выше нормы, тяни тяжело, спи как чемпион. Расти будешь как на дрожжах.';
    return 'Вес — это долгая игра. Смотри на тренд за 7 дней, а не на цифру с утра. И не забывай про белок.';
  }
  if (has(/(тренировк|зал|план|программ|упражн|подход|что делать сегодня|идти в зал)/)) {
    if (trainedToday) {
      return `Сегодня ты уже закрыл тренировку${streak >= 2 ? `, серия — ${streak} дн.` : ''}. Отдых — тоже часть плана.`;
    }
    if (planPerWeek > 0) {
      return `По плану на неделе ${planPerWeek} тренировок, закрыто ${weekDone}. Открывай вкладку «Программы» — и вперёд, Олимп ждёт.`;
    }
    return 'Начни с разминки, потом базовые упражнения и без фанатизма. Техника важнее эго.';
  }
  if (has(/(сколько|прогресс|результат|статистик|успех|как я|что по неделе)/)) {
    return `На этой неделе — ${weekDone}${planPerWeek > 0 ? ` из ${planPerWeek}` : ''} тренировок, серия — ${streak} дн. Скромно? Тогда вперёд, поправим цифры.`;
  }
  if (has(/(совет|что делать|помоги|подскажи|нужна помощь|как быть)/)) {
    return trainedToday
      ? 'Совет дня: поешь белка, попей воды и дай мышцам поспать. Завтра будет новый подвиг.'
      : 'Совет дня: не жди настроения. Начни с 5 минут — дальше втянешься, проверено Зевсом.';
  }

  return pickReply(REPLY_FALLBACKS, rng);
}
