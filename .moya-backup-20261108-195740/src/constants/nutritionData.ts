import { FoodCatalogItem } from '../types';

export interface ShakeRecipe {
  id: string;
  dayShort: string;
  dayFull: string;
  slot: 'morning' | 'evening';
  title: string;
  ingredients: string;
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
}

/**
 * Все 14 белково-углеводных коктейлей из твоего расписания (Пн–Вс, Утро и Вечер)
 * с точным расчетом КБЖУ по ингредиентам
 */
export const WEEKLY_SHAKES: ShakeRecipe[] = [
  // ПОНЕДЕЛЬНИК
  {
    id: 'sh_mon_m',
    dayShort: 'Пн',
    dayFull: 'Понедельник',
    slot: 'morning',
    title: 'Классика (Утро)',
    ingredients: '300 мл молока, 1 банан, 3 ст.л. овсянки, 1 ст.л. арахисовой пасты',
    kcal: 545,
    protein: 21,
    fats: 20,
    carbs: 71,
  },
  {
    id: 'sh_mon_e',
    dayShort: 'Пн',
    dayFull: 'Понедельник',
    slot: 'evening',
    title: 'Творожный (Вечер)',
    ingredients: '250 мл молока, 100 г творога, 1 банан, 1 ч.л. мёда',
    kcal: 410,
    protein: 27,
    fats: 11,
    carbs: 51,
  },
  // ВТОРНИК
  {
    id: 'sh_tue_m',
    dayShort: 'Вт',
    dayFull: 'Вторник',
    slot: 'morning',
    title: 'Шоколадный (Утро)',
    ingredients: '300 мл молока, 1 банан, 3 ст.л. овсянки, 1 ч.л. какао, 1 ч.л. мёда',
    kcal: 465,
    protein: 17,
    fats: 11,
    carbs: 76,
  },
  {
    id: 'sh_tue_e',
    dayShort: 'Вт',
    dayFull: 'Вторник',
    slot: 'evening',
    title: 'Арахисовый (Вечер)',
    ingredients: '300 мл молока, 100 г творога, 1 ст.л. арахисовой пасты, 1 ч.л. мёда',
    kcal: 455,
    protein: 31,
    fats: 21,
    carbs: 35,
  },
  // СРЕДА
  {
    id: 'sh_wed_m',
    dayShort: 'Ср',
    dayFull: 'Среда',
    slot: 'morning',
    title: 'Кефирный (Утро)',
    ingredients: '250 мл кефира, 1 банан, 3 ст.л. овсянки, 1 ст.л. мёда',
    kcal: 440,
    protein: 14,
    fats: 8,
    carbs: 78,
  },
  {
    id: 'sh_wed_e',
    dayShort: 'Ср',
    dayFull: 'Среда',
    slot: 'evening',
    title: 'Шоколадно-арахисовый (Вечер)',
    ingredients: '300 мл молока, 1 банан, 1 ст.л. арахисовой пасты, 1 ч.л. какао',
    kcal: 450,
    protein: 18,
    fats: 19,
    carbs: 53,
  },
  // ЧЕТВЕРГ
  {
    id: 'sh_thu_m',
    dayShort: 'Чт',
    dayFull: 'Четверг',
    slot: 'morning',
    title: 'Ореховый (Утро)',
    ingredients: '300 мл молока, 1 банан, 30 г орехов (грецкие или арахис), 2 ст.л. овсянки',
    kcal: 560,
    protein: 20,
    fats: 26,
    carbs: 63,
  },
  {
    id: 'sh_thu_e',
    dayShort: 'Чт',
    dayFull: 'Четверг',
    slot: 'evening',
    title: 'Кефир + творог (Вечер)',
    ingredients: '200 мл кефира, 100 г творога, 1 банан, 1 ст.л. мёда',
    kcal: 405,
    protein: 25,
    fats: 9,
    carbs: 56,
  },
  // ПЯТНИЦА
  {
    id: 'sh_fri_m',
    dayShort: 'Пт',
    dayFull: 'Пятница',
    slot: 'morning',
    title: 'Сухофрукты (Утро)',
    ingredients: '300 мл молока, 5 штук кураги или горсть изюма, 3 ст.л. овсянки, 1 ч.л. мёда',
    kcal: 470,
    protein: 16,
    fats: 10,
    carbs: 79,
  },
  {
    id: 'sh_fri_e',
    dayShort: 'Пт',
    dayFull: 'Пятница',
    slot: 'evening',
    title: 'Овсяно-шоколадный (Вечер)',
    ingredients: '300 мл молока, 1 банан, 3 ст.л. овсянки, 1 ч.л. какао',
    kcal: 435,
    protein: 17,
    fats: 11,
    carbs: 68,
  },
  // СУББОТА
  {
    id: 'sh_sat_m',
    dayShort: 'Сб',
    dayFull: 'Суббота',
    slot: 'morning',
    title: 'Йогуртовый (Утро)',
    ingredients: '200 г йогурта, 150 мл молока, 1 банан, 2 ст.л. овсянки, 1 ст.л. варенья',
    kcal: 490,
    protein: 18,
    fats: 11,
    carbs: 80,
  },
  {
    id: 'sh_sat_e',
    dayShort: 'Сб',
    dayFull: 'Суббота',
    slot: 'evening',
    title: 'Йогурт + орехи (Вечер)',
    ingredients: '200 г йогурта, 150 мл молока, 1 банан, 20 г орехов',
    kcal: 460,
    protein: 19,
    fats: 20,
    carbs: 52,
  },
  // ВОСКРЕСЕНЬЕ
  {
    id: 'sh_sun_m',
    dayShort: 'Вс',
    dayFull: 'Воскресенье',
    slot: 'morning',
    title: 'Банан-мёд (Утро)',
    ingredients: '300 мл молока, 2 банана, 3 ст.л. овсянки, 1 ст.л. мёда',
    kcal: 565,
    protein: 18,
    fats: 11,
    carbs: 101,
  },
  {
    id: 'sh_sun_e',
    dayShort: 'Вс',
    dayFull: 'Воскресенье',
    slot: 'evening',
    title: 'Варенье + творог (Вечер)',
    ingredients: '250 мл молока, 100 г творога, 2 ст.л. овсянки, 1 ст.л. варенья',
    kcal: 445,
    protein: 28,
    fats: 11,
    carbs: 58,
  },
];

/**
 * Оффлайн-каталог продуктов формата FatSecret (значения на 100 г продукта)
 */
export const FATSECRET_OFFLINE_CATALOG: FoodCatalogItem[] = [
  { id: 'fd_1', name: 'Куриная грудка (филе отварное/гриль)', category: 'protein', kcalPer100g: 165, proteinPer100g: 31, fatsPer100g: 3.6, carbsPer100g: 0, defaultGrams: 200 },
  { id: 'fd_2', name: 'Говядина постная (тушеная/стейк)', category: 'protein', kcalPer100g: 187, proteinPer100g: 26, fatsPer100g: 9, carbsPer100g: 0, defaultGrams: 180 },
  { id: 'fd_3', name: 'Яйца куриные (2 шт ≈ 110 г)', category: 'protein', kcalPer100g: 155, proteinPer100g: 12.7, fatsPer100g: 11.5, carbsPer100g: 0.7, defaultGrams: 150 },
  { id: 'fd_4', name: 'Творог 5%', category: 'dairy', kcalPer100g: 121, proteinPer100g: 17.2, fatsPer100g: 5, carbsPer100g: 1.8, defaultGrams: 200 },
  { id: 'fd_5', name: 'Гречка (в сухом весе)', category: 'carbs', kcalPer100g: 343, proteinPer100g: 13.2, fatsPer100g: 3.4, carbsPer100g: 71.5, defaultGrams: 100 },
  { id: 'fd_6', name: 'Рис белый / Басмати (в сухом весе)', category: 'carbs', kcalPer100g: 344, proteinPer100g: 6.7, fatsPer100g: 0.7, carbsPer100g: 78.9, defaultGrams: 100 },
  { id: 'fd_7', name: 'Овсяные хлопья Геркулес', category: 'carbs', kcalPer100g: 352, proteinPer100g: 12.3, fatsPer100g: 6.2, carbsPer100g: 61.8, defaultGrams: 80 },
  { id: 'fd_8', name: 'Макароны из твердых сортов (сухие)', category: 'carbs', kcalPer100g: 350, proteinPer100g: 13, fatsPer100g: 1.5, carbsPer100g: 71.5, defaultGrams: 100 },
  { id: 'fd_9', name: 'Картофель запеченный / отварной', category: 'carbs', kcalPer100g: 82, proteinPer100g: 2, fatsPer100g: 0.4, carbsPer100g: 16.7, defaultGrams: 250 },
  { id: 'fd_10', name: 'Банан свежий (1 шт ≈ 120 г)', category: 'carbs', kcalPer100g: 89, proteinPer100g: 1.1, fatsPer100g: 0.3, carbsPer100g: 22.8, defaultGrams: 120 },
  { id: 'fd_11', name: 'Арахисовая паста натуральная', category: 'fats', kcalPer100g: 588, proteinPer100g: 25, fatsPer100g: 50, carbsPer100g: 20, defaultGrams: 30 },
  { id: 'fd_12', name: 'Молоко 2.5%', category: 'dairy', kcalPer100g: 54, proteinPer100g: 2.8, fatsPer100g: 2.5, carbsPer100g: 4.7, defaultGrams: 300 },
  { id: 'fd_13', name: 'Сывороточный протеин (Whey 1 скуп)', category: 'protein', kcalPer100g: 390, proteinPer100g: 78, fatsPer100g: 5, carbsPer100g: 8, defaultGrams: 32 },
  { id: 'fd_14', name: 'Орехи грецкие / миндаль', category: 'fats', kcalPer100g: 654, proteinPer100g: 15.2, fatsPer100g: 65.2, carbsPer100g: 7, defaultGrams: 30 },
];
