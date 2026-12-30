import { BodyMeasurementsEntry, ExerciseTemplate } from '../../types';

export type MeasKey = Exclude<keyof BodyMeasurementsEntry, 'date'>;
export const MEAS_FIELDS: { key: MeasKey; label: string }[] = [
  { key: 'chest', label: 'Грудь' },
  { key: 'waist', label: 'Талия' },
  { key: 'shoulders', label: 'Плечи' },
  { key: 'biceps', label: 'Бицепс' },
  { key: 'forearm', label: 'Предплечье' },
  { key: 'neck', label: 'Шея' },
  { key: 'thigh', label: 'Бедро' },
  { key: 'calf', label: 'Икра' },
  { key: 'hips', label: 'Таз' },
];

export const formatStarterLoad = (exercise: ExerciseTemplate): string => {
  if (exercise.usesBodyweight) return 'Собственный вес';
  const raw = exercise.defaultWeight;
  if (raw === undefined || raw === null || String(raw).trim() === '') return 'Не задан';
  const weight = String(raw).trim().replace(/\s+/g, ' ');
  const numericWeight = Number(weight.replace(',', '.'));
  if (Number.isFinite(numericWeight) && numericWeight === 0) return 'Собственный вес';
  const label = (exercise.weightLabel || '').toLocaleUpperCase('ru-RU');
  if (label.includes('ГАНТЕЛ')) return `${weight} кг × 2`;
  if (label.includes('РУКА')) return `${weight} кг / рука`;
  if (label.includes('ДОП')) return `${weight} кг доп.`;
  return `${weight} кг`;
};

