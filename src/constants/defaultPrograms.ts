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
    name: 'Программа 1: 3-дневный Сплит (Пн / Ср / Пт)',
    description: 'Трёхдневный силовой сплит с акцентом на верх тела. Кардио после тренировки — по желанию.',
    isDefault: true,
    days: [
      {
        id: 'p1_day1',
        title: 'Понедельник: жим и вертикальная тяга',
        subtitle: 'Базовый жим под углом + широчайшие; кардио опционально',
        exercises: [
          { id: 'p1_d1_e1', name: 'Жим гантелей на наклонной скамье 30°', muscleGroup: 'chest', targetSets: 4, targetReps: '5-8', restSeconds: 180, defaultWeight: '30', defaultReps: '8', weightLabel: 'КГ / ГАНТЕЛЬ' },
          { id: 'p1_d1_e2', name: 'Подтягивания (с собственным весом)', muscleGroup: 'back', targetSets: 4, targetReps: '8-12', restSeconds: 180, defaultWeight: '0', defaultReps: '12', baselineReps: '20', weightLabel: 'ДОП. КГ', usesBodyweight: true, notes: 'Обычные подтягивания: сейчас около 20 повторений за подход. В рабочих подходах начинай с диапазона 8–12; дополнительный вес пока 0 кг.' },
          { id: 'p1_d1_e3', name: 'Т-тяга с упором в грудь', muscleGroup: 'back', targetSets: 3, targetReps: '8-10', restSeconds: 120, defaultWeight: '35', defaultReps: '8', weightLabel: 'КГ / РУКА', notes: 'Стартовый показатель: 35 кг на руку.' },
          { id: 'p1_d1_e4', name: 'Боковые подъёмы с гантелями стоя', muscleGroup: 'shoulders', targetSets: 4, targetReps: '10-15', restSeconds: 90, defaultWeight: '10', defaultReps: '15', weightLabel: 'КГ / ГАНТЕЛЬ' },
          { id: 'p1_d1_e5', name: 'Сгибания с EZ-грифом стоя', muscleGroup: 'biceps', targetSets: 3, targetReps: '6-10', restSeconds: 120, defaultWeight: '40', defaultReps: '6' },
          { id: 'p1_d1_e6', name: 'Разгибания из-за головы на блоке (канат)', muscleGroup: 'triceps', targetSets: 3, targetReps: '8-12', restSeconds: 90, defaultWeight: '40', defaultReps: '7' },
          { id: 'p1_d1_e7', name: 'Скручивания в тренажёре сидя с весом', muscleGroup: 'abs', targetSets: 3, targetReps: '8-12', restSeconds: 90 },
          { id: 'p1_d1_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
      {
        id: 'p1_day2',
        title: 'Среда: тяга и жим над головой',
        subtitle: 'Толщина спины, дельты и руки; кардио опционально',
        exercises: [
          { id: 'p1_d2_e1', name: 'Тяга штанги в наклоне (или Т-тяга с упором)', muscleGroup: 'back', targetSets: 4, targetReps: '5-8', restSeconds: 180, defaultWeight: '35', defaultReps: '8', weightLabel: 'КГ / РУКА', notes: 'Стартовый показатель указан как 35 кг на руку. При необходимости уточни вариант тяги.' },
          { id: 'p1_d2_e2', name: 'Жим сидя с гантелями', muscleGroup: 'shoulders', targetSets: 4, targetReps: '5-8', restSeconds: 180, defaultWeight: '22', defaultReps: '8', weightLabel: 'КГ / ГАНТЕЛЬ' },
          { id: 'p1_d2_e3', name: 'Тяга верхнего блока нейтральным хватом', muscleGroup: 'back', targetSets: 3, targetReps: '8-12', restSeconds: 120, defaultWeight: '60', defaultReps: '10' },
          { id: 'p1_d2_e4', name: 'Боковые подъёмы на блоке (одной рукой)', muscleGroup: 'shoulders', targetSets: 4, targetReps: '12-15', restSeconds: 75, defaultWeight: '10', defaultReps: '15', weightLabel: 'КГ / РУКА' },
          { id: 'p1_d2_e5', name: 'Сгибания на наклонной скамье с гантелями', muscleGroup: 'biceps', targetSets: 3, targetReps: '8-12', restSeconds: 90 },
          { id: 'p1_d2_e6', name: 'Разгибания на блоке книзу', muscleGroup: 'triceps', targetSets: 3, targetReps: '8-12', restSeconds: 90, defaultWeight: '70', defaultReps: '10' },
          { id: 'p1_d2_e7', name: 'Подъём ног в висе', muscleGroup: 'abs', targetSets: 3, targetReps: '8-15', restSeconds: 90 },
          { id: 'p1_d2_cardio', ...CARDIO_FINISHER_TEMPLATE },
        ],
      },
      {
        id: 'p1_day3',
        title: 'Пятница: объёмный день',
        subtitle: 'Объёмная тренировка на гипертрофию; кардио опционально',
        exercises: [
          { id: 'p1_d3_e1', name: 'Жим гантелей на наклонной скамье 30°', muscleGroup: 'chest', targetSets: 4, targetReps: '8-12', restSeconds: 120, defaultWeight: '30', defaultReps: '8', weightLabel: 'КГ / ГАНТЕЛЬ' },
          { id: 'p1_d3_e2', name: 'Отжимания на брусьях (с собственным весом)', muscleGroup: 'chest', targetSets: 3, targetReps: '10-15', restSeconds: 120, defaultWeight: '0', defaultReps: '12', baselineReps: '25', weightLabel: 'ДОП. КГ', usesBodyweight: true, notes: 'Около 25 повторений без дополнительного веса. В рабочих подходах начинай с диапазона 10–15; дополнительный вес пока 0 кг.' },
          { id: 'p1_d3_e3', name: 'Тяга в тренажёре с упором в грудь', muscleGroup: 'back', targetSets: 4, targetReps: '8-12', restSeconds: 120, defaultWeight: '35', defaultReps: '8', weightLabel: 'КГ / РУКА', notes: 'Стартовый показатель: 35 кг на каждую руку.' },
          { id: 'p1_d3_e4', name: 'Разведение на заднюю дельту в тренажёре', muscleGroup: 'shoulders', targetSets: 4, targetReps: '12-20', restSeconds: 90, defaultWeight: '45', defaultReps: '10' },
          { id: 'p1_d3_e5', name: 'Боковые подъёмы с гантелями стоя', muscleGroup: 'shoulders', targetSets: 3, targetReps: '12-20', restSeconds: 60, defaultWeight: '10', defaultReps: '15', weightLabel: 'КГ / ГАНТЕЛЬ' },
          { id: 'p1_d3_e6', name: 'Молотковые сгибания с гантелями', muscleGroup: 'biceps', targetSets: 4, targetReps: '8-12', restSeconds: 90, defaultWeight: '18', defaultReps: '8', weightLabel: 'КГ / ГАНТЕЛЬ' },
          { id: 'p1_d3_e7', name: 'Скручивания в тренажёре сидя с весом', muscleGroup: 'abs', targetSets: 3, targetReps: '8-12', restSeconds: 90 },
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
