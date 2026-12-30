import { ProgramTemplate } from '../types';

export const EXERCISE_SWAPS_CATALOG: Record<string, string[]> = {
  chest: [
    'Жим гантелей на наклонной скамье 30°',
    'Жим штанги лёжа на горизонтальной скамье',
    'Жим от груди в тренажёре (Хаммер)',
    'Брусья с весом, корпус вперёд',
    'Сведение рук в кроссовере / бабочке',
  ],
  back: [
    'Подтягивания с весом',
    'Т-тяга с упором в грудь',
    'Тяга штанги в наклоне',
    'Тяга верхнего блока к груди',
    'Тяга верхнего блока нейтральным хватом',
    'Горизонтальная тяга с упором грудью',
    'Тяга в тренажёре с упором в грудь',
  ],
  shoulders: [
    'Жим стоя (штанга) или сидя (гантели)',
    'Боковые подъёмы с гантелями стоя',
    'Боковые подъёмы на блоке (одной рукой)',
    'Разведение на заднюю дельту в тренажёре',
    'Разведение гантелей в стороны стоя',
  ],
  biceps: [
    'Сгибания с EZ-грифом стоя',
    'Сгибания на наклонной скамье с гантелями',
    'Молотковые сгибания с гантелями',
    'Сгибания рук с гантелями стоя',
    'Сгибания на скамье Скотта',
  ],
  triceps: [
    'Разгибания из-за головы на блоке (канат)',
    'Разгибания на блоке книзу',
    'Разгибания рук на верхнем блоке',
    'Разгибания на верхнем блоке с канатом',
    'Французский жим с EZ-грифом',
  ],
  legs: [
    'Жим ногами в тренажёре',
    'Румынская тяга с гантелями',
    'Приседания со штангой / в Смите',
    'Разгибания ног сидя в тренажёре',
    'Сгибания ног лёжа в тренажёре',
  ],
  abs: [
    'Скручивания в тренажёре сидя с весом',
    'Подъём ног в висе',
    'Молитва на верхнем блоке с канатом',
  ],
  cardio: [
    'Кардио: Ходьба на дорожке (наклон 10–12%, 4.8–5.5 км/ч)',
    'Эллиптический тренажёр (умеренный темп, ЧСС 125–135)',
    'Велотренажёр с поддержкой спины (20 мин)',
  ],
};

export const CARDIO_FINISHER_TEMPLATE = {
  name: 'Кардио: Ходьба на дорожке (наклон 10–12%, 4.8–5.5 км/ч)',
  muscleGroup: 'cardio' as const,
  targetSets: 1,
  targetReps: '20 мин',
  restSeconds: 0,
  isCardio: true,
  notes: 'Опционально: 20 минут ходьбы с наклоном 10–12%. Скорость и интенсивность подбирай по самочувствию; калории на тренажёре приблизительны.',
};

export const DEFAULT_PROGRAMS: ProgramTemplate[] = [
  {
    id: 'prog_3day_split',
    name: '3-дневный Сплит (Верх / Дельты / Руки)',
    description: 'Тяжёлый верх, 3D-дельты, толщина спины и памп рук (RIR 0–2). Кардио и добивка — по желанию.',
    isDefault: true,
    days: [
      {
        id: 'p1_day1',
        title: 'Тренировка 1 — Тяжёлый верх + Ширина (Плечи / Спина)',
        subtitle: 'Базовый наклонный жим, подтягивания с весом, средняя дельта и руки',
        exercises: [
          { id: 'p1_d1_e1', name: 'Жим гантелей на наклонной 30°', muscleGroup: 'chest', targetSets: 3, targetReps: '6-8', restSeconds: 165, defaultWeight: '32', defaultReps: '7', weightLabel: 'КГ / ГАНТЕЛЬ', notes: 'Рабочий: 32 кг × 7 · цель 8 повт. → шаг к 34 кг · RIR 1–2' },
          { id: 'p1_d1_e2', name: 'Подтягивания с весом', muscleGroup: 'back', targetSets: 3, targetReps: '6-8', restSeconds: 165, defaultWeight: '15', defaultReps: '8', weightLabel: 'ДОП. КГ', usesBodyweight: true, notes: 'Рабочий: +15 кг × 8 · готов к +17.5 кг · RIR 1–2' },
          { id: 'p1_d1_e3', name: 'Махи гантелями в стороны сидя', muscleGroup: 'shoulders', targetSets: 4, targetReps: '12-15', restSeconds: 90, defaultWeight: '10', defaultReps: '14', weightLabel: 'КГ / ГАНТЕЛЬ', notes: 'Подконтрольно 10 кг × 14 · без раскачки · RIR 0–1' },
          { id: 'p1_d1_e4', name: 'Рычажная тяга Хаммер к животу', muscleGroup: 'back', targetSets: 3, targetReps: '8-10', restSeconds: 120, defaultWeight: '35', defaultReps: '10', weightLabel: 'КГ / РУКА', notes: '35 кг/рука × 10 · используй лямки, чтобы мозоли не резали подходы · RIR 1–2' },
          { id: 'p1_d1_e5', name: 'Подъём EZ-грифа на бицепс стоя', muscleGroup: 'biceps', targetSets: 2, targetReps: '6-8', restSeconds: 120, defaultWeight: '40', defaultReps: '6', notes: 'Рабочий: 40 кг × 6 · добираем до 8 чистых повт. · RIR 0–1' },
          { id: 'p1_d1_e6', name: 'Разгибания из-за головы (блок/канат)', muscleGroup: 'triceps', targetSets: 3, targetReps: '8-12', restSeconds: 90, defaultWeight: '40', defaultReps: '8', notes: 'Рабочий: 40 кг × 8 · полное растяжение длинной головки · RIR 0–1' },
          { id: 'p1_d1_e7', name: 'Скручивания в тренажёре сидя', muscleGroup: 'abs', targetSets: 3, targetReps: '10-15', restSeconds: 90, defaultWeight: '35', defaultReps: '12', notes: 'Ориентир старта ~35 кг · скручивай грудной отдел к тазу · RIR 0–1' },
          { id: 'p1_d1_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
      {
        id: 'p1_day2',
        title: 'Тренировка 2 — Толщина спины + 3D-Дельты + Руки',
        subtitle: 'Т-тяга, брусья с весом, задняя/средняя дельта и изоляция рук',
        exercises: [
          { id: 'p1_d2_e1', name: 'Т-тяга стоя в наклоне', muscleGroup: 'back', targetSets: 3, targetReps: '8-12', restSeconds: 165, defaultWeight: '40', defaultReps: '11', notes: 'Рабочий: 40 кг × 10–12 · на 12 повт. переходи на 45 кг · RIR 1–2' },
          { id: 'p1_d2_e2', name: 'Махи в нижнем блоке (одной рукой)', muscleGroup: 'shoulders', targetSets: 4, targetReps: '10-13', restSeconds: 90, defaultWeight: '10', defaultReps: '12', notes: 'Подконтрольно 10 кг × 12 · не гони 15 повт. с читингом · RIR 0–1' },
          { id: 'p1_d2_e3', name: 'Брусья с весом', muscleGroup: 'chest', targetSets: 3, targetReps: '6-8', restSeconds: 165, defaultWeight: '20', defaultReps: '8', weightLabel: 'ДОП. КГ', usesBodyweight: true, notes: 'Рабочий: +20 кг × 8 · готов к шагу +22.5 кг · RIR 1–2' },
          { id: 'p1_d2_e4', name: 'Тяга верхнего блока нейтральным', muscleGroup: 'back', targetSets: 3, targetReps: '10-12', restSeconds: 120, defaultWeight: '60', defaultReps: '12', notes: 'Рабочий: 60 кг × 12 · готов к шагу на 65 кг · RIR 1' },
          { id: 'p1_d2_e5', name: 'Сгибания гантелей на наклонной 60°', muscleGroup: 'biceps', targetSets: 3, targetReps: '8-12', restSeconds: 90, defaultWeight: '14', defaultReps: '8', weightLabel: 'КГ / ГАНТЕЛЬ', notes: 'Рабочий: 14 кг × 8 · локти фиксированы за корпусом · RIR 0–1' },
          { id: 'p1_d2_e6', name: 'Разгибания из-за головы (блок/канат)', muscleGroup: 'triceps', targetSets: 2, targetReps: '8-12', restSeconds: 90, defaultWeight: '40', defaultReps: '8', notes: 'Рабочий: 40 кг × 8 · RIR 0–1 · Отдых 1,5 мин' },
          { id: 'p1_d2_e7', name: 'Обратная бабочка (задняя дельта)', muscleGroup: 'shoulders', targetSets: 4, targetReps: '10-14', restSeconds: 90, defaultWeight: '45', defaultReps: '10', notes: 'Рабочий: 45 кг × 10 · разводи локтями в стороны, не своди лопатки · RIR 0–1' },
          { id: 'p1_d2_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
      {
        id: 'p1_day3',
        title: 'Тренировка 3 — Верх груди + Ширина дельт + Памп рук',
        subtitle: 'Наклонный жим, бабочка, Хаммер, молотки и пампинг трицепса',
        exercises: [
          { id: 'p1_d3_e1', name: 'Жим гантелей на наклонной 30°', muscleGroup: 'chest', targetSets: 3, targetReps: '10-12', restSeconds: 135, defaultWeight: '30', defaultReps: '12', weightLabel: 'КГ / ГАНТЕЛЬ', notes: 'Рабочий: 30 кг × 12 · отличный запас, можно пробовать 32 кг на 10 · RIR 1–2' },
          { id: 'p1_d3_e2', name: 'Махи в нижнем блоке (одной рукой)', muscleGroup: 'shoulders', targetSets: 4, targetReps: '10-13', restSeconds: 90, defaultWeight: '10', defaultReps: '12', notes: 'Подконтрольно 10 кг × 12 · плавная негативная фаза · RIR 0–1' },
          { id: 'p1_d3_e3', name: 'Бабочка (Pec Deck) / кроссовер снизу', muscleGroup: 'chest', targetSets: 3, targetReps: '10-14', restSeconds: 90, defaultWeight: '55', defaultReps: '12', notes: 'Ориентир под твой жим: 50–55 кг × 12 с паузой в пике · RIR 0–1' },
          { id: 'p1_d3_e4', name: 'Рычажная тяга Хаммер к животу', muscleGroup: 'back', targetSets: 3, targetReps: '10-12', restSeconds: 120, defaultWeight: '32.5', defaultReps: '11', weightLabel: 'КГ / РУКА', notes: '32.5–35 кг/рука · обязательно с лямками для чистого контроля спины · RIR 1' },
          { id: 'p1_d3_e5', name: 'Молотковые сгибания с гантелями', muscleGroup: 'biceps', targetSets: 3, targetReps: '8-10', restSeconds: 90, defaultWeight: '18', defaultReps: '10', weightLabel: 'КГ / ГАНТЕЛЬ', notes: 'Рабочий: 18 кг × 10 · готов к шагу на 20 кг × 8 · RIR 0–1' },
          { id: 'p1_d3_e6', name: 'Разгибания на блоке книзу (канат)', muscleGroup: 'triceps', targetSets: 3, targetReps: '10-14', restSeconds: 90, defaultWeight: '55', defaultReps: '10', notes: 'Рабочий: 55 кг × 10 · разводи концы каната внизу · RIR 0–1' },
          { id: 'p1_d3_e7', name: 'Скручивания в тренажёре сидя', muscleGroup: 'abs', targetSets: 3, targetReps: '10-15', restSeconds: 90, defaultWeight: '35', defaultReps: '12', notes: 'Ориентир старта ~35 кг · подконтрольные повторы · RIR 0–1' },
          { id: 'p1_d3_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
    ],
  },
  {
    id: 'prog_2day_fullbody',
    name: 'Программа 2: 2-дневный Фулл-бади (Сила + Гипертрофия)',
    description: 'Двухдневный сплит: День 1 Силовой акцент, День 2 Гипертрофия + 20 мин кардио под наклоном.',
    isDefault: true,
    days: [
      {
        id: 'p2_day1',
        title: 'День 1: силовой акцент',
        subtitle: 'Базовая проработка тела + 20 мин кардио',
        exercises: [
          { id: 'p2_d1_e1', name: 'Жим гантелей на наклонной скамье 30°', muscleGroup: 'chest', targetSets: 3, targetReps: '6-8', restSeconds: 150 },
          { id: 'p2_d1_e2', name: 'Тяга верхнего блока к груди', muscleGroup: 'back', targetSets: 3, targetReps: '8-10', restSeconds: 120 },
          { id: 'p2_d1_e3', name: 'Жим ногами в тренажёре', muscleGroup: 'legs', targetSets: 2, targetReps: '10-12', restSeconds: 120 },
          { id: 'p2_d1_e4', name: 'Сгибания рук с гантелями стоя', muscleGroup: 'biceps', targetSets: 2, targetReps: '10-12', restSeconds: 90 },
          { id: 'p2_d1_e5', name: 'Разгибания рук на верхнем блоке', muscleGroup: 'triceps', targetSets: 2, targetReps: '10-12', restSeconds: 90 },
          { id: 'p2_d1_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
      {
        id: 'p2_day2',
        title: 'День 2: гипертрофия',
        subtitle: 'Тренажёры, румынская тяга, суперсет рук + 20 мин кардио',
        exercises: [
          { id: 'p2_d2_e1', name: 'Жим от груди в тренажёре', muscleGroup: 'chest', targetSets: 3, targetReps: '8-12', restSeconds: 120 },
          { id: 'p2_d2_e2', name: 'Горизонтальная тяга с упором грудью', muscleGroup: 'back', targetSets: 3, targetReps: '10-12', restSeconds: 120 },
          { id: 'p2_d2_e3', name: 'Румынская тяга с гантелями', muscleGroup: 'legs', targetSets: 2, targetReps: '10-12', restSeconds: 120 },
          { id: 'p2_d2_e4', name: 'Разведение гантелей в стороны стоя', muscleGroup: 'shoulders', targetSets: 3, targetReps: '12-15', restSeconds: 60 },
          { id: 'p2_d2_e5a', name: '5а. Сгибания рук с гантелями стоя', muscleGroup: 'biceps', targetSets: 3, targetReps: '10-15', restSeconds: 0, supersetGroup: '5а/5б' },
          { id: 'p2_d2_e5b', name: '5б. Разгибания на верхнем блоке с канатом', muscleGroup: 'triceps', targetSets: 3, targetReps: '10-15', restSeconds: 75, supersetGroup: '5а/5б' },
          { id: 'p2_d2_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
    ],
  },
];

export interface PostWorkoutMemoDay {
  id: string;
  label: string;
  items: { name: string; volume: string }[];
}

export const POST_WORKOUT_MEMO_DAYS: PostWorkoutMemoDay[] = [
  {
    id: 'memo_day1',
    label: 'День 1',
    items: [
      { name: 'Прыжки в длину с места', volume: '4 × 3–4' },
      { name: 'Выкаты с роликом', volume: '3 × 8–10' },
      { name: 'Бой с тенью (скорость/ноги)', volume: '2–3 × 2 мин' },
    ],
  },
  {
    id: 'memo_day2',
    label: 'День 2',
    items: [
      { name: 'Выпрыгивания из разножки', volume: '3 × 4–5 / нога' },
      { name: '«Дворники» на турнике', volume: '3 × 6–8 / стор.' },
      { name: 'Мешок (резкие серии)', volume: '2–3 × 2 мин' },
    ],
  },
  {
    id: 'memo_day3',
    label: 'День 3',
    items: [
      { name: 'Взрывные махи гирей (16–22 кг)', volume: '3 × 10' },
      { name: '«Чемодан» (гантель 28–32 кг)', volume: '3 × 30 сек / рука' },
      { name: 'Бой с тенью + спровлы', volume: '2–3 × 2 мин' },
    ],
  },
];

export const POST_WORKOUT_MEMO_REST = [
  'Ноги и кор: 60–90 сек (пауза между прыжками 2–3 сек)',
  'Раунды: 1 мин',
];
