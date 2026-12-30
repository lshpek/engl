import { FoodCatalogItem, LoggedFoodEntry, MealType } from '../../types';
import { localIsoDate } from '../../utils/week';
import { FATSECRET_OFFLINE_CATALOG } from '../../constants/nutritionData';

export type FoodCategory = FoodCatalogItem['category'] | 'all' | 'custom';
export type ReportRange = 7 | 30;
export type ProductForm = {
  name: string;
  kcal: string;
  protein: string;
  fats: string;
  carbs: string;
  sugar: string;
  fiber: string;
  salt: string;
  fatPercent: string;
  brand: string;
  notes: string;
};

export const MEALS: { id: MealType; title: string; hint: string }[] = [
  { id: 'breakfast', title: 'Завтрак', hint: 'Утренний приём пищи' },
  { id: 'lunch', title: 'Обед', hint: 'Дневной приём пищи' },
  { id: 'dinner', title: 'Ужин', hint: 'Вечерний приём пищи' },
  { id: 'snack', title: 'Перекусы', hint: 'Между основными приёмами' },
];

export const CATEGORIES: { id: FoodCategory; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'favorites' as any, label: 'Избранное' },
  { id: 'protein', label: 'Белок' },
  { id: 'carbs', label: 'Крупы' },
  { id: 'dairy', label: 'Молочное' },
  { id: 'fruit', label: 'Фрукты' },
  { id: 'vegetables', label: 'Овощи' },
  { id: 'fats', label: 'Жиры' },
  { id: 'other', label: 'Другое' },
  { id: 'custom', label: 'Мои' },
];

export const EMPTY_PRODUCT: ProductForm = {
  name: '', kcal: '', protein: '', fats: '', carbs: '', sugar: '', fiber: '', salt: '',
  fatPercent: '', brand: '', notes: '',
};

export const categoryName = (category: FoodCatalogItem['category']): string => {
  const found = CATEGORIES.find((item) => item.id === category);
  return found?.label || 'Продукт';
};

export const round1 = (value: number): number => Math.round((value + Number.EPSILON) * 10) / 10;

export const cleanCatalogFoodName = (raw: string): string => {
  const cleaned = raw
    .replace(/^[\s•\-*·👉🍽️]+/, '')
    .replace(/\(\s*\d+(?:[.,]\d+)?\s*(?:г|гр|мл|g|ml|шт)\s*\)/gi, '')
    .replace(/\s*[—\-|]\s*\d+\s*(?:ккал|kcal).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Продукт';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

export const buildAutoCustomFoods = (
  existingCustom: FoodCatalogItem[],
  entries: LoggedFoodEntry[]
): FoodCatalogItem[] => {
  const existingNames = new Set([
    ...FATSECRET_OFFLINE_CATALOG.map((f) => f.name.toLowerCase().trim()),
    ...existingCustom.map((f) => f.name.toLowerCase().trim()),
  ]);
  const additions: FoodCatalogItem[] = [];
  for (const e of entries) {
    const niceName = cleanCatalogFoodName(e.name);
    const key = niceName.toLowerCase();
    if (!key || key.length < 2 || existingNames.has(key) || key.includes('масло при жарке')) continue;
    existingNames.add(key);
    const grams = Math.max(1, e.grams || 100);
    const factor = 100 / grams;
    additions.push({
      id: `custom_auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: niceName,
      category: 'other',
      kcalPer100g: Math.max(0, Math.round(e.kcalPer100g ?? e.kcal * factor)),
      proteinPer100g: round1(Math.max(0, e.proteinPer100g ?? e.protein * factor)),
      fatsPer100g: round1(Math.max(0, e.fatsPer100g ?? e.fats * factor)),
      carbsPer100g: round1(Math.max(0, e.carbsPer100g ?? e.carbs * factor)),
      defaultGrams: Math.max(10, Math.round(grams)),
      notes: 'Автосохранено из дневника (на 100 г)',
    });
  }
  return additions.length ? [...additions, ...existingCustom] : existingCustom;
};

export const toNumber = (value: string): number => Number(value.trim().replace(',', '.'));
export const dateShift = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
};
export const displayDate = (isoDate: string): string => {
  const today = localIsoDate(new Date());
  const yesterday = dateShift(today, -1);
  if (isoDate === today) return 'Сегодня';
  if (isoDate === yesterday) return 'Вчера';
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
};
export const mealForEntry = (entry: LoggedFoodEntry): MealType =>
  entry.meal && MEALS.some((meal) => meal.id === entry.meal) ? entry.meal : 'snack';

export const totalFor = (entries: LoggedFoodEntry[]) => entries.reduce(
  (sum, entry) => ({
    kcal: sum.kcal + entry.kcal,
    protein: sum.protein + entry.protein,
    fats: sum.fats + entry.fats,
    carbs: sum.carbs + entry.carbs,
  }),
  { kcal: 0, protein: 0, fats: 0, carbs: 0 },
);

// Клонирует записи дневника на другую дату: свежие id, тот же состав и КБЖУ.
export const cloneEntriesToDate = (
  entries: LoggedFoodEntry[],
  dateIso: string,
  idPrefix: string,
): LoggedFoodEntry[] => {
  const batch = `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return entries.map((entry, idx) => ({
    ...entry,
    id: `${batch}-${idx}`,
    date: dateIso,
  }));
};

export const foodAmount = (food: FoodCatalogItem, grams: number): Omit<LoggedFoodEntry, 'id' | 'date' | 'name' | 'grams' | 'meal' | 'foodId'> => {
  const factor = grams / 100;
  return {
    kcal: Math.round(food.kcalPer100g * factor),
    protein: round1(food.proteinPer100g * factor),
    fats: round1(food.fatsPer100g * factor),
    carbs: round1(food.carbsPer100g * factor),
    kcalPer100g: food.kcalPer100g,
    proteinPer100g: food.proteinPer100g,
    fatsPer100g: food.fatsPer100g,
    carbsPer100g: food.carbsPer100g,
    ...(food.sugarPer100g !== undefined ? { sugarPer100g: food.sugarPer100g, sugar: round1(food.sugarPer100g * factor) } : {}),
    ...(food.fiberPer100g !== undefined ? { fiberPer100g: food.fiberPer100g, fiber: round1(food.fiberPer100g * factor) } : {}),
    ...(food.saltPer100g !== undefined ? { saltPer100g: food.saltPer100g, salt: round1(food.saltPer100g * factor) } : {}),
  };
};

