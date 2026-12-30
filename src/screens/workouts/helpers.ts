import { ExerciseTemplate } from '../../types';

export const formatExerciseLoad = (weight: string | number, exercise: ExerciseTemplate): string => {
  const num = Number(String(weight).replace(',', '.'));
  if (exercise.usesBodyweight && (!Number.isFinite(num) || num === 0)) return 'Свой вес';
  const raw = String(weight).trim();
  if (!raw || raw === '0') return 'Свой вес';
  const label = (exercise.weightLabel || '').toLocaleUpperCase('ru-RU');
  if (label.includes('ГАНТЕЛ')) return `${raw}×2 кг`;
  if (label.includes('РУКА')) return `${raw} / рука`;
  if (label.includes('ДОП')) return num === 0 ? 'Свой вес' : `+${raw} кг`;
  return `${raw} кг`;
};

export const extractDayFocusTitle = (rawTitle: string): string => {
  const clean = (rawTitle || '').trim();
  const stripped = clean
    .replace(/^(?:тренировка|день)\s*\d+\s*[:—–-]\s*/i, '')
    .replace(/^(?:пн|вт|ср|чт|пт|сб|вс|понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)\s*[:—–-]\s*/i, '')
    .trim();
  return stripped || clean;
};
