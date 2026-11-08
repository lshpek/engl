import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import {
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Info,
  Pencil,
  Plus,
  Search,
  Trash2,
  Utensils,
  X,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';
import { FATSECRET_OFFLINE_CATALOG } from '../constants/nutritionData';
import { FoodCatalogItem, LoggedFoodEntry, MealType, ProgramTemplate, UserProfile } from '../types';
import { calculateNutritionTargets } from '../utils/calculations';
import { localIsoDate } from '../utils/week';

interface Props {
  activeProfile: UserProfile;
  activeProgram?: ProgramTemplate;
  onUpdateProfile: (profile: UserProfile) => void;
}

type FoodCategory = FoodCatalogItem['category'] | 'all' | 'custom';
type ReportRange = 7 | 30;
type ProductForm = {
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

const MEALS: { id: MealType; title: string; hint: string }[] = [
  { id: 'breakfast', title: 'Завтрак', hint: 'Утренний приём пищи' },
  { id: 'lunch', title: 'Обед', hint: 'Дневной приём пищи' },
  { id: 'dinner', title: 'Ужин', hint: 'Вечерний приём пищи' },
  { id: 'snack', title: 'Перекусы', hint: 'Между основными приёмами' },
];

const CATEGORIES: { id: FoodCategory; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'protein', label: 'Белок' },
  { id: 'carbs', label: 'Крупы' },
  { id: 'dairy', label: 'Молочное' },
  { id: 'fruit', label: 'Фрукты' },
  { id: 'vegetables', label: 'Овощи' },
  { id: 'fats', label: 'Жиры' },
  { id: 'other', label: 'Другое' },
  { id: 'custom', label: 'Мои' },
];

const EMPTY_PRODUCT: ProductForm = {
  name: '', kcal: '', protein: '', fats: '', carbs: '', sugar: '', fiber: '', salt: '',
  fatPercent: '', brand: '', notes: '',
};

const categoryName = (category: FoodCatalogItem['category']): string => {
  const found = CATEGORIES.find((item) => item.id === category);
  return found?.label || 'Продукт';
};

const round1 = (value: number): number => Math.round((value + Number.EPSILON) * 10) / 10;
const toNumber = (value: string): number => Number(value.trim().replace(',', '.'));
const dateShift = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
};
const displayDate = (isoDate: string): string => {
  const today = localIsoDate(new Date());
  const yesterday = dateShift(today, -1);
  if (isoDate === today) return 'Сегодня';
  if (isoDate === yesterday) return 'Вчера';
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
};
const mealForEntry = (entry: LoggedFoodEntry): MealType =>
  entry.meal && MEALS.some((meal) => meal.id === entry.meal) ? entry.meal : 'snack';

const totalFor = (entries: LoggedFoodEntry[]) => entries.reduce(
  (sum, entry) => ({
    kcal: sum.kcal + entry.kcal,
    protein: sum.protein + entry.protein,
    fats: sum.fats + entry.fats,
    carbs: sum.carbs + entry.carbs,
  }),
  { kcal: 0, protein: 0, fats: 0, carbs: 0 },
);

const foodAmount = (food: FoodCatalogItem, grams: number): Omit<LoggedFoodEntry, 'id' | 'date' | 'name' | 'grams' | 'meal' | 'foodId'> => {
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

export const NutritionScreen: React.FC<Props> = ({ activeProfile, activeProgram, onUpdateProfile }) => {
  const { width, height } = useWindowDimensions();
  const [selectedDate, setSelectedDate] = useState(localIsoDate(new Date()));
  const [reportRange, setReportRange] = useState<ReportRange>(7);
  const [showFoodPicker, setShowFoodPicker] = useState(false);
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [returnToPickerAfterCustom, setReturnToPickerAfterCustom] = useState(false);
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCategory, setFoodCategory] = useState<FoodCategory>('all');
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null);
  const [selectedPortionOptionId, setSelectedPortionOptionId] = useState<string | null>(null);
  const [gramsInput, setGramsInput] = useState('100');
  const [selectedMeal, setSelectedMeal] = useState<MealType>('breakfast');
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_PRODUCT);
  const [productError, setProductError] = useState('');
  const [editingEntry, setEditingEntry] = useState<LoggedFoodEntry | null>(null);
  const [editingGrams, setEditingGrams] = useState('');

  const catalog = useMemo<FoodCatalogItem[]>(() => [
    ...FATSECRET_OFFLINE_CATALOG,
    ...(activeProfile.customFoods || []),
  ], [activeProfile.customFoods]);

  const selectedFood = catalog.find((food) => food.id === selectedFoodId) || null;
  const filteredFoods = useMemo(() => {
    const query = foodSearch.trim().toLocaleLowerCase('ru-RU');
    return catalog.filter((food) =>
      (foodCategory === 'all' || (foodCategory === 'custom' ? food.id.startsWith('custom_') : food.category === foodCategory)) &&
      (!query || `${food.name} ${food.brand || ''}`.toLocaleLowerCase('ru-RU').includes(query))
    );
  }, [catalog, foodCategory, foodSearch]);

  const selectedDayLogs = useMemo(() => (activeProfile.foodLogs || [])
    .filter((entry) => entry.date === selectedDate), [activeProfile.foodLogs, selectedDate]);
  const dayTotals = useMemo(() => totalFor(selectedDayLogs), [selectedDayLogs]);

  const target = useMemo(() => calculateNutritionTargets(
    activeProfile.weight,
    activeProfile.height,
    activeProfile.age,
    activeProfile.goal,
    activeProgram,
    activeProfile.cardioEnabled !== false,
    activeProfile.gender,
  ), [activeProfile.weight, activeProfile.height, activeProfile.age, activeProfile.goal, activeProfile.cardioEnabled, activeProfile.gender, activeProgram]);

  const reportDays = useMemo(() => Array.from({ length: reportRange }, (_, index) => {
    const date = dateShift(selectedDate, index - (reportRange - 1));
    const entries = (activeProfile.foodLogs || []).filter((entry) => entry.date === date);
    return { date, total: totalFor(entries), count: entries.length };
  }), [activeProfile.foodLogs, reportRange, selectedDate]);
  const daysWithEntries = reportDays.filter((day) => day.count > 0).length;
  const averageKcal = daysWithEntries
    ? Math.round(reportDays.reduce((sum, day) => sum + day.total.kcal, 0) / daysWithEntries)
    : 0;
  const chartWidth = Math.max(width - 58, reportRange === 30 ? 520 : 300);
  const chartMax = Math.max(target.kcal, ...reportDays.map((day) => day.total.kcal), 1);
  const chartSlot = (chartWidth - 28) / reportDays.length;
  const barWidth = Math.max(4, Math.min(18, chartSlot * 0.48));
  const chartBaseY = 103;
  const chartTopY = 14;

  const updateProfileLogs = (nextLogs: LoggedFoodEntry[]) => {
    onUpdateProfile({ ...activeProfile, foodLogs: nextLogs });
  };

  const openFoodPicker = (meal: MealType = 'breakfast') => {
    setSelectedMeal(meal);
    setFoodSearch('');
    setFoodCategory('all');
    setSelectedFoodId(null);
    setSelectedPortionOptionId(null);
    setGramsInput('100');
    setShowFoodPicker(true);
  };

  const handleAddFood = () => {
    if (!selectedFood) return;
    const grams = toNumber(gramsInput);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) return;
    const amount = foodAmount(selectedFood, grams);
    const entry: LoggedFoodEntry = {
      id: `food_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: selectedDate,
      name: selectedFood.name,
      grams: round1(grams),
      meal: selectedMeal,
      foodId: selectedFood.id,
      ...amount,
    };
    updateProfileLogs([entry, ...(activeProfile.foodLogs || [])]);
    setShowFoodPicker(false);
    setSelectedFoodId(null);
    setSelectedPortionOptionId(null);
  };

  const openCustomProductEditor = () => {
    setProductForm(EMPTY_PRODUCT);
    setProductError('');
    setReturnToPickerAfterCustom(true);
    setShowFoodPicker(false);
    // Let the picker modal finish its close animation before presenting the editor modal.
    setTimeout(() => setShowCustomEditor(true), 240);
  };

  const closeCustomProductEditor = () => {
    setShowCustomEditor(false);
    if (returnToPickerAfterCustom) {
      setTimeout(() => setShowFoodPicker(true), 240);
    }
    setReturnToPickerAfterCustom(false);
  };

  const setProductField = (field: keyof ProductForm, value: string) => {
    setProductForm((current) => ({ ...current, [field]: value }));
    if (productError) setProductError('');
  };

  const handleSaveCustomProduct = () => {
    const required = [productForm.kcal, productForm.protein, productForm.fats, productForm.carbs];
    if (!productForm.name.trim() || required.some((value) => value.trim() === '')) {
      setProductError('Заполни название и все 4 обязательных значения КБЖУ.');
      return;
    }
    const values = required.map(toNumber);
    if (values.some((value) => !Number.isFinite(value) || value < 0) || values[0] > 1000 || values.slice(1).some((value) => value > 100)) {
      setProductError('Проверь значения: ккал 0–1000, белки/жиры/углеводы 0–100 на 100 г.');
      return;
    }
    if (values[1] + values[2] + values[3] > 100.5) {
      setProductError('Сумма белков, жиров и углеводов не может превышать 100 г на 100 г продукта.');
      return;
    }
    const parseOptional = (value: string, label: string, max = 100): number | undefined => {
      if (!value.trim()) return undefined;
      const parsed = toNumber(value);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > max) throw new Error(`Проверь поле «${label}».`);
      return parsed;
    };
    try {
      const item: FoodCatalogItem = {
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: productForm.name.trim(),
        category: 'other',
        kcalPer100g: values[0],
        proteinPer100g: values[1],
        fatsPer100g: values[2],
        carbsPer100g: values[3],
        ...(parseOptional(productForm.sugar, 'Сахар') !== undefined ? { sugarPer100g: parseOptional(productForm.sugar, 'Сахар') } : {}),
        ...(parseOptional(productForm.fiber, 'Клетчатка') !== undefined ? { fiberPer100g: parseOptional(productForm.fiber, 'Клетчатка') } : {}),
        ...(parseOptional(productForm.salt, 'Соль') !== undefined ? { saltPer100g: parseOptional(productForm.salt, 'Соль') } : {}),
        ...(parseOptional(productForm.fatPercent, 'Жирность') !== undefined ? { fatPercent: parseOptional(productForm.fatPercent, 'Жирность') } : {}),
        ...(productForm.brand.trim() ? { brand: productForm.brand.trim() } : {}),
        ...(productForm.notes.trim() ? { notes: productForm.notes.trim() } : {}),
        createdAt: new Date().toISOString(),
      };
      onUpdateProfile({ ...activeProfile, customFoods: [item, ...(activeProfile.customFoods || [])] });
      setProductForm(EMPTY_PRODUCT);
      setProductError('');
      setShowCustomEditor(false);
      setReturnToPickerAfterCustom(false);
      setFoodSearch(item.name);
      setFoodCategory('all');
      setSelectedFoodId(item.id);
      setSelectedPortionOptionId(null);
      setGramsInput('100');
      // Present the picker after the custom-product modal has closed.
      setTimeout(() => setShowFoodPicker(true), 240);
    } catch (error) {
      setProductError(error instanceof Error ? error.message : 'Не удалось сохранить продукт.');
    }
  };

  const openEntryEditor = (entry: LoggedFoodEntry) => {
    setEditingEntry(entry);
    setEditingGrams(String(entry.grams));
  };

  const handleSaveEntryEdit = () => {
    if (!editingEntry) return;
    const grams = toNumber(editingGrams);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) return;
    const base = editingEntry.grams > 0 ? 100 / editingEntry.grams : 0;
    const kcalPer100g = editingEntry.kcalPer100g ?? editingEntry.kcal * base;
    const proteinPer100g = editingEntry.proteinPer100g ?? editingEntry.protein * base;
    const fatsPer100g = editingEntry.fatsPer100g ?? editingEntry.fats * base;
    const carbsPer100g = editingEntry.carbsPer100g ?? editingEntry.carbs * base;
    const factor = grams / 100;
    const updated: LoggedFoodEntry = {
      ...editingEntry,
      grams: round1(grams),
      kcal: Math.round(kcalPer100g * factor),
      protein: round1(proteinPer100g * factor),
      fats: round1(fatsPer100g * factor),
      carbs: round1(carbsPer100g * factor),
      ...(editingEntry.sugarPer100g !== undefined ? { sugar: round1(editingEntry.sugarPer100g * factor), sugarPer100g: editingEntry.sugarPer100g } : {}),
      ...(editingEntry.fiberPer100g !== undefined ? { fiber: round1(editingEntry.fiberPer100g * factor), fiberPer100g: editingEntry.fiberPer100g } : {}),
      ...(editingEntry.saltPer100g !== undefined ? { salt: round1(editingEntry.saltPer100g * factor), saltPer100g: editingEntry.saltPer100g } : {}),
      kcalPer100g,
      proteinPer100g,
      fatsPer100g,
      carbsPer100g,
    };
    updateProfileLogs((activeProfile.foodLogs || []).map((entry) => entry.id === updated.id ? updated : entry));
    setEditingEntry(null);
  };

  const handleDeleteEntry = (entryId: string) => {
    updateProfileLogs((activeProfile.foodLogs || []).filter((entry) => entry.id !== entryId));
    setEditingEntry(null);
  };

  const moveDay = (delta: number) => setSelectedDate((date) => dateShift(date, delta));
  const today = localIsoDate(new Date());

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}><Utensils size={18} color={COLORS.neon} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ПИТАНИЕ И ВОССТАНОВЛЕНИЕ</Text>
            <Text style={styles.title}>Дневник КБЖУ</Text>
          </View>
          <View style={styles.offlinePill}><View style={styles.onlineDot} /><Text style={styles.offlineText}>ОФЛАЙН</Text></View>
        </View>

        <View style={styles.dateCard}>
          <TouchableOpacity style={styles.dateArrow} onPress={() => moveDay(-1)}>
            <ChevronLeft size={19} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <View style={styles.dateCenter}>
            <CalendarDays size={14} color={COLORS.neon} />
            <Text style={styles.dateTitle}>{displayDate(selectedDate)}</Text>
            <Text style={styles.dateSub}>{selectedDate.split('-').reverse().join('.')}</Text>
          </View>
          <TouchableOpacity style={[styles.dateArrow, selectedDate >= today && styles.dateArrowDisabled]} onPress={() => moveDay(1)} disabled={selectedDate >= today}>
            <ChevronRight size={19} color={selectedDate >= today ? COLORS.textMuted : COLORS.textPrimary} />
          </TouchableOpacity>
          {selectedDate !== today && <TouchableOpacity style={styles.todayButton} onPress={() => setSelectedDate(today)}><Text style={styles.todayButtonText}>Сегодня</Text></TouchableOpacity>}
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.sectionEyebrow}>ЭНЕРГИЯ ЗА ДЕНЬ</Text>
              <View style={styles.kcalLine}>
                <Text style={styles.kcalValue}>{Math.round(dayTotals.kcal).toLocaleString('ru-RU')}</Text>
                <Text style={styles.kcalUnit}>ккал</Text>
              </View>
              <Text style={styles.targetHint}>Ориентир: {target.kcal.toLocaleString('ru-RU')} ккал</Text>
            </View>
            <View style={styles.flameCircle}><Flame size={23} color={COLORS.neon} /></View>
          </View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, (dayTotals.kcal / Math.max(target.kcal, 1)) * 100)}%` }]} /></View>
          <View style={styles.macroGrid}>
            <MacroSummary label="БЕЛКИ" value={dayTotals.protein} target={target.protein} tint={COLORS.neon} />
            <MacroSummary label="ЖИРЫ" value={dayTotals.fats} target={target.fats} tint={COLORS.gold} />
            <MacroSummary label="УГЛЕВОДЫ" value={dayTotals.carbs} target={target.carbs} tint={COLORS.cyan} />
          </View>
          {activeProfile.age < 18 && <View style={styles.adviceRow}><Info size={13} color={COLORS.cyan} /><Text style={styles.adviceText}>Ориентиры не являются жёстким лимитом. В подростковом возрасте потребности меняются по мере роста и активности.</Text></View>}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Приёмы пищи</Text>
          <Text style={styles.sectionMeta}>{selectedDayLogs.length} записей</Text>
        </View>
        {MEALS.map((meal) => {
          const entries = selectedDayLogs.filter((entry) => mealForEntry(entry) === meal.id);
          const total = totalFor(entries);
          return (
            <View key={meal.id} style={styles.mealCard}>
              <View style={styles.mealHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.mealTitle}>{meal.title}</Text>
                  <Text style={styles.mealHint}>{entries.length ? `${entries.length} продукта` : meal.hint}</Text>
                </View>
                <Text style={styles.mealKcal}>{Math.round(total.kcal)} <Text style={styles.mealKcalUnit}>ккал</Text></Text>
                <TouchableOpacity style={styles.mealAddButton} onPress={() => openFoodPicker(meal.id)}>
                  <Plus size={15} color={COLORS.neon} />
                </TouchableOpacity>
              </View>
              {entries.length === 0 ? (
                <View style={styles.emptyMeal}>
                  <Text style={styles.emptyMealText}>Добавь продукт кнопкой + рядом с приёмом пищи</Text>
                </View>
              ) : entries.map((entry) => (
                <View key={entry.id} style={styles.foodRow}>
                  <TouchableOpacity style={{ flex: 1 }} onPress={() => openEntryEditor(entry)} activeOpacity={0.75}>
                    <Text style={styles.foodName} numberOfLines={1}>{entry.name}</Text>
                    <Text style={styles.foodDetail}>{entry.grams} г · Б {round1(entry.protein)} · Ж {round1(entry.fats)} · У {round1(entry.carbs)}</Text>
                  </TouchableOpacity>
                  <Text style={styles.foodKcal}>{Math.round(entry.kcal)} ккал</Text>
                  <TouchableOpacity style={styles.rowIconButton} onPress={() => openEntryEditor(entry)}><Pencil size={13} color={COLORS.textSecondary} /></TouchableOpacity>
                  <TouchableOpacity style={styles.rowIconButton} onPress={() => handleDeleteEntry(entry.id)}><Trash2 size={13} color={COLORS.danger} /></TouchableOpacity>
                </View>
              ))}
            </View>
          );
        })}

        <View style={styles.reportCard}>
          <View style={styles.reportHeader}>
            <View style={styles.sectionTitleRow}><BarChart3 size={16} color={COLORS.neon} /><Text style={styles.sectionTitle}>История и отчёты</Text></View>
            <View style={styles.rangeSwitch}>
              {[7, 30].map((range) => <TouchableOpacity key={range} style={[styles.rangeButton, reportRange === range && styles.rangeButtonActive]} onPress={() => setReportRange(range as ReportRange)}><Text style={[styles.rangeText, reportRange === range && styles.rangeTextActive]}>{range} дн.</Text></TouchableOpacity>)}
            </View>
          </View>
          <View style={styles.reportStats}>
            <View><Text style={styles.reportStatValue}>{averageKcal.toLocaleString('ru-RU')}</Text><Text style={styles.reportStatLabel}>СРЕДНЕЕ ККАЛ / ДЕНЬ С ЗАПИСЬЮ</Text></View>
            <View><Text style={styles.reportStatValue}>{daysWithEntries}/{reportRange}</Text><Text style={styles.reportStatLabel}>ДНЕЙ С ЗАПИСЯМИ</Text></View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8 }}>
            <Svg width={chartWidth} height={134}>
              <Line x1="10" y1={chartBaseY} x2={chartWidth - 8} y2={chartBaseY} stroke="rgba(148,163,184,0.22)" strokeWidth="1" />
              <Line x1="10" y1={chartTopY + 20} x2={chartWidth - 8} y2={chartTopY + 20} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" strokeWidth="1" />
              {reportDays.map((day, index) => {
                const x = 14 + index * chartSlot + (chartSlot - barWidth) / 2;
                const barHeight = day.total.kcal > 0 ? Math.max(3, (day.total.kcal / chartMax) * 76) : 2;
                const isSelected = day.date === selectedDate;
                const dateNum = day.date.slice(8, 10);
                const label = reportRange === 7
                  ? ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][new Date(`${day.date}T12:00:00`).getDay()]
                  : (index % 5 === 0 || index === reportDays.length - 1 ? dateNum : '');
                return (
                  <React.Fragment key={day.date}>
                    <Rect x={x} y={chartBaseY - barHeight} width={barWidth} height={barHeight} rx="4" fill={isSelected ? COLORS.neon : day.total.kcal > 0 ? 'rgba(56,189,248,0.45)' : 'rgba(148,163,184,0.14)'} />
                    <SvgText x={x + barWidth / 2} y="124" fill={isSelected ? COLORS.neon : '#8295AE'} fontSize="9" textAnchor="middle">{label}</SvgText>
                  </React.Fragment>
                );
              })}
            </Svg>
          </ScrollView>
          <Text style={styles.chartHint}>График показывает записанные калории, а не фактический расход энергии. Выбранный день отмечен ярче.</Text>
          <View style={styles.historyChips}>
            {reportDays.slice(-7).map((day) => (
              <TouchableOpacity key={day.date} style={[styles.historyChip, selectedDate === day.date && styles.historyChipActive]} onPress={() => setSelectedDate(day.date)}>
                <Text style={[styles.historyChipDate, selectedDate === day.date && styles.historyChipTextActive]}>{day.date.slice(8, 10)}.{day.date.slice(5, 7)}</Text>
                <Text style={[styles.historyChipKcal, selectedDate === day.date && styles.historyChipTextActive]}>{Math.round(day.total.kcal)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.footerNote}>
          <Info size={13} color={COLORS.textMuted} />
          <Text style={styles.footerNoteText}>Значения встроенной базы ориентировочные и могут отличаться в зависимости от бренда, сорта и способа приготовления. Для упакованных продуктов точнее вводить данные с этикетки через «Свой продукт». Сухие и готовые крупы указаны отдельными позициями.</Text>
        </View>
      </ScrollView>

      <Modal visible={showFoodPicker} transparent animationType="slide" onRequestClose={() => setShowFoodPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, styles.foodPickerSheet, { height: Math.min(height * 0.9, 820), maxHeight: height * 0.9, width: Math.min(width - 24, 460) }]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>ЛОКАЛЬНАЯ БАЗА</Text><Text style={styles.modalTitle}>Добавить продукт</Text></View>
              <TouchableOpacity style={styles.modalClose} onPress={() => setShowFoodPicker(false)}><X size={18} color={COLORS.textSecondary} /></TouchableOpacity>
            </View>
            <View style={styles.searchBox}><Search size={15} color={COLORS.textSecondary} /><TextInput value={foodSearch} onChangeText={(value) => { setFoodSearch(value); setSelectedFoodId(null); setSelectedPortionOptionId(null); }} placeholder="Найти продукт..." placeholderTextColor={COLORS.textMuted} style={styles.searchInput} /></View>
            <View style={styles.categoryBar} pointerEvents="auto">
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.categoryScroller}
                contentContainerStyle={styles.categoryContent}
                keyboardShouldPersistTaps="always"
              >
                {CATEGORIES.map((category) => (
                  <TouchableOpacity
                    key={category.id}
                    style={[styles.categoryChip, foodCategory === category.id && styles.categoryChipActive]}
                    onPress={() => { setFoodCategory(category.id); setSelectedFoodId(null); setSelectedPortionOptionId(null); }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.categoryChipText, foodCategory === category.id && styles.categoryChipTextActive]}>{category.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <TouchableOpacity style={styles.createCustomInlineButton} onPress={openCustomProductEditor} activeOpacity={0.8}>
              <Plus size={13} color={COLORS.neon} />
              <Text style={styles.createCustomInlineText}>Добавить свой продукт</Text>
            </TouchableOpacity>
            <ScrollView
              style={styles.foodPickerList}
              contentContainerStyle={styles.foodPickerListContent}
              keyboardShouldPersistTaps="always"
              nestedScrollEnabled
            >
              {filteredFoods.map((food) => (
                <TouchableOpacity
                  key={food.id}
                  style={[styles.catalogRow, selectedFoodId === food.id && styles.catalogRowActive]}
                  onPress={() => {
                    const firstOption = food.portionOptions?.[0];
                    setSelectedFoodId(food.id);
                    setSelectedPortionOptionId(firstOption?.id ?? null);
                    setGramsInput(String(firstOption?.grams ?? food.defaultGrams ?? 100));
                  }}
                  activeOpacity={0.75}
                >
                  <View style={{ flex: 1 }}><Text style={styles.catalogName}>{food.name}</Text><Text style={styles.catalogMeta}>{categoryName(food.category)}{food.brand ? ` · ${food.brand}` : ''} · на 100 г</Text></View>
                  <Text style={styles.catalogKcal}>{food.kcalPer100g} ккал</Text>
                  {selectedFoodId === food.id && <Check size={15} color={COLORS.neon} />}
                </TouchableOpacity>
              ))}
              {filteredFoods.length === 0 && <Text style={styles.noFoodsText}>Ничего не найдено. Проверь запрос или добавь продукт со своей этикетки.</Text>}
            </ScrollView>
            {selectedFood && (
              <View style={styles.selectedFoodPanel}>
                <Text style={styles.selectedFoodName}>{selectedFood.name}</Text>
                <Text style={styles.selectedFoodMacros}>На 100 г: {selectedFood.kcalPer100g} ккал · Б {selectedFood.proteinPer100g} · Ж {selectedFood.fatsPer100g} · У {selectedFood.carbsPer100g}</Text>
                {(selectedFood.sugarPer100g !== undefined || selectedFood.fiberPer100g !== undefined || selectedFood.saltPer100g !== undefined || selectedFood.fatPercent !== undefined) && (
                  <Text style={styles.selectedFoodMacros}>
                    {selectedFood.sugarPer100g !== undefined ? `Сахар ${selectedFood.sugarPer100g} г  ` : ''}
                    {selectedFood.fiberPer100g !== undefined ? `Клетчатка ${selectedFood.fiberPer100g} г  ` : ''}
                    {selectedFood.saltPer100g !== undefined ? `Соль ${selectedFood.saltPer100g} г  ` : ''}
                    {selectedFood.fatPercent !== undefined ? `Жирность ${selectedFood.fatPercent}%` : ''}
                  </Text>
                )}
                {!!selectedFood.portionOptions?.length && (
                  <View style={styles.portionOptionsBlock}>
                    <Text style={styles.fieldLabel}>РАЗМЕР / КАТЕГОРИЯ</Text>
                    <View style={styles.portionOptionsRow}>
                      {selectedFood.portionOptions.map((option) => (
                        <TouchableOpacity
                          key={option.id}
                          style={[styles.portionOptionButton, selectedPortionOptionId === option.id && styles.portionOptionButtonActive]}
                          onPress={() => {
                            setSelectedPortionOptionId(option.id);
                            setGramsInput(String(option.grams));
                          }}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.portionOptionLabel, selectedPortionOptionId === option.id && styles.portionOptionLabelActive]}>{option.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {!!selectedFood.portionOptions.find((option) => option.id === selectedPortionOptionId)?.hint && (
                      <Text style={styles.portionOptionHint}>
                        {selectedFood.portionOptions.find((option) => option.id === selectedPortionOptionId)?.hint} · граммы ниже — примерный вес без скорлупы
                      </Text>
                    )}
                  </View>
                )}
                <View style={styles.portionRow}>
                  <View style={{ flex: 1 }}><Text style={styles.fieldLabel}>ПОРЦИЯ, ГРАММЫ</Text><TextInput value={gramsInput} onChangeText={setGramsInput} keyboardType="decimal-pad" style={styles.portionInput} placeholder="100" placeholderTextColor={COLORS.textMuted} /></View>
                  <View style={{ flex: 1 }}><Text style={styles.fieldLabel}>ПРИЁМ ПИЩИ</Text><View style={styles.mealSelectRow}>{MEALS.map((meal) => <TouchableOpacity key={meal.id} style={[styles.mealSelectButton, selectedMeal === meal.id && styles.mealSelectButtonActive]} onPress={() => setSelectedMeal(meal.id)}><Text style={[styles.mealSelectText, selectedMeal === meal.id && styles.mealSelectTextActive]}>{meal.title.slice(0, meal.id === 'breakfast' ? 3 : 4)}</Text></TouchableOpacity>)}</View></View>
                </View>
                <TouchableOpacity style={styles.addToDiaryButton} onPress={handleAddFood}><Plus size={15} color="#04101F" /><Text style={styles.addToDiaryText}>Добавить в дневник</Text></TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={showCustomEditor} transparent animationType="slide" onRequestClose={closeCustomProductEditor}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { maxHeight: Math.min(height * 0.92, 860), width: Math.min(width - 24, 460) }]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>МОЯ БАЗА ПРОДУКТОВ</Text><Text style={styles.modalTitle}>Новый продукт</Text></View>
              <TouchableOpacity style={styles.modalClose} onPress={closeCustomProductEditor}><X size={18} color={COLORS.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView style={styles.customFormScroll} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>НАЗВАНИЕ ПРОДУКТА *</Text>
              <TextInput value={productForm.name} onChangeText={(value) => setProductField('name', value)} style={styles.formInput} placeholder="Например, творог 2% марки ..." placeholderTextColor={COLORS.textMuted} />
              <Text style={styles.requiredHint}>Обязательные значения на 100 г с упаковки</Text>
              <View style={styles.formGrid}>
                <FormNumberField label="КАЛОРИИ, ККАЛ *" value={productForm.kcal} onChange={(value) => setProductField('kcal', value)} />
                <FormNumberField label="БЕЛКИ, Г *" value={productForm.protein} onChange={(value) => setProductField('protein', value)} />
                <FormNumberField label="ЖИРЫ, Г *" value={productForm.fats} onChange={(value) => setProductField('fats', value)} />
                <FormNumberField label="УГЛЕВОДЫ, Г *" value={productForm.carbs} onChange={(value) => setProductField('carbs', value)} />
              </View>
              <Text style={styles.optionalTitle}>Дополнительно — необязательно</Text>
              <View style={styles.formGrid}>
                <FormNumberField label="САХАР, Г" value={productForm.sugar} onChange={(value) => setProductField('sugar', value)} />
                <FormNumberField label="КЛЕТЧАТКА, Г" value={productForm.fiber} onChange={(value) => setProductField('fiber', value)} />
                <FormNumberField label="СОЛЬ, Г" value={productForm.salt} onChange={(value) => setProductField('salt', value)} />
                <FormNumberField label="ЖИРНОСТЬ, %" value={productForm.fatPercent} onChange={(value) => setProductField('fatPercent', value)} />
              </View>
              <Text style={styles.fieldLabel}>ПРОИЗВОДИТЕЛЬ</Text>
              <TextInput value={productForm.brand} onChangeText={(value) => setProductField('brand', value)} style={styles.formInput} placeholder="Необязательно" placeholderTextColor={COLORS.textMuted} />
              <Text style={styles.fieldLabel}>ЗАМЕТКА</Text>
              <TextInput value={productForm.notes} onChangeText={(value) => setProductField('notes', value)} style={[styles.formInput, styles.notesInput]} placeholder="Например, вкус, сорт или особенность" placeholderTextColor={COLORS.textMuted} multiline />
              {!!productError && <Text style={styles.errorText}>{productError}</Text>}
              <TouchableOpacity style={styles.addToDiaryButton} onPress={handleSaveCustomProduct}><Check size={15} color="#04101F" /><Text style={styles.addToDiaryText}>Сохранить продукт</Text></TouchableOpacity>
              <Text style={styles.formFootnote}>Без названия и всех четырёх значений КБЖУ продукт сохранить нельзя. После сохранения он появится в общей базе твоего профиля.</Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={!!editingEntry} transparent animationType="fade" onRequestClose={() => setEditingEntry(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, styles.editSheet, { width: Math.min(width - 28, 400) }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}><Text style={styles.modalEyebrow}>ИЗМЕНЕНИЕ ПОРЦИИ</Text><Text style={styles.modalTitle} numberOfLines={2}>{editingEntry?.name}</Text></View>
              <TouchableOpacity style={styles.modalClose} onPress={() => setEditingEntry(null)}><X size={18} color={COLORS.textSecondary} /></TouchableOpacity>
            </View>
            <Text style={styles.fieldLabel}>НОВЫЙ ВЕС, ГРАММЫ</Text>
            <TextInput value={editingGrams} onChangeText={setEditingGrams} keyboardType="decimal-pad" style={styles.portionInput} />
            <TouchableOpacity style={styles.addToDiaryButton} onPress={handleSaveEntryEdit}><Check size={15} color="#04101F" /><Text style={styles.addToDiaryText}>Сохранить изменения</Text></TouchableOpacity>
            <TouchableOpacity style={styles.deleteEntryButton} onPress={() => editingEntry && handleDeleteEntry(editingEntry.id)}><Trash2 size={14} color={COLORS.danger} /><Text style={styles.deleteEntryText}>Удалить запись</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const MacroSummary: React.FC<{ label: string; value: number; target: number; tint: string }> = ({ label, value, target, tint }) => (
  <View style={styles.macroSummaryItem}>
    <Text style={styles.macroLabel}>{label}</Text>
    <Text style={[styles.macroValue, { color: tint }]}>{round1(value)}<Text style={styles.macroUnit}> / {target} г</Text></Text>
    <View style={styles.macroTrack}><View style={[styles.macroTrackFill, { width: `${Math.min(100, (value / Math.max(target, 1)) * 100)}%`, backgroundColor: tint }]} /></View>
  </View>
);

const FormNumberField: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({ label, value, onChange }) => (
  <View style={styles.formField}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" style={styles.formNumberInput} placeholder="0" placeholderTextColor={COLORS.textMuted} />
  </View>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgDeep },
  scroll: { flex: 1 },
  content: { padding: 12, paddingBottom: 26, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  headerIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: COLORS.neonDim, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: COLORS.neon, fontSize: 8, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '900', marginTop: 2 },
  offlinePill: { flexDirection: 'row', gap: 5, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 99, backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.border },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.success },
  offlineText: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  dateCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, minHeight: 52, paddingHorizontal: 7 },
  dateArrow: { width: 35, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bgElevated },
  dateArrowDisabled: { opacity: 0.35 },
  dateCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dateTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '900' },
  dateSub: { color: COLORS.textSecondary, fontSize: 10, fontFamily: FONTS.mono },
  todayButton: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 9, backgroundColor: COLORS.neonDim },
  todayButtonText: { color: COLORS.neon, fontSize: 9, fontWeight: '900' },
  summaryCard: { padding: 14, backgroundColor: COLORS.bgCard, borderColor: COLORS.border, borderWidth: 1, borderRadius: 18 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionEyebrow: { color: COLORS.textSecondary, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  kcalLine: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 2 },
  kcalValue: { color: COLORS.textPrimary, fontSize: 31, fontWeight: '900', fontFamily: FONTS.mono },
  kcalUnit: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  targetHint: { color: COLORS.textSecondary, fontSize: 10, marginTop: -1 },
  flameCircle: { width: 48, height: 48, borderRadius: 16, backgroundColor: COLORS.neonDim, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 7, backgroundColor: COLORS.bgInput, borderRadius: 10, overflow: 'hidden', marginTop: 12 },
  progressFill: { height: '100%', backgroundColor: COLORS.neon, borderRadius: 10 },
  macroGrid: { flexDirection: 'row', gap: 9, marginTop: 14 },
  macroSummaryItem: { flex: 1, minWidth: 0 },
  macroLabel: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  macroValue: { fontSize: 12, fontWeight: '900', marginTop: 4 },
  macroUnit: { color: COLORS.textMuted, fontSize: 9, fontWeight: '600' },
  macroTrack: { height: 4, borderRadius: 6, backgroundColor: COLORS.bgInput, marginTop: 6, overflow: 'hidden' },
  macroTrackFill: { height: '100%', borderRadius: 6 },
  adviceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 10, marginTop: 12 },
  adviceText: { color: COLORS.textSecondary, fontSize: 9, lineHeight: 14, flex: 1 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '900' },
  sectionMeta: { color: COLORS.textSecondary, fontSize: 9, fontWeight: '700' },
  mealCard: { paddingHorizontal: 12, paddingVertical: 10, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border, borderRadius: 15 },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  mealTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '900' },
  mealHint: { color: COLORS.textMuted, fontSize: 9, marginTop: 2 },
  mealKcal: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '900', fontFamily: FONTS.mono },
  mealKcalUnit: { color: COLORS.textSecondary, fontSize: 9, fontWeight: '600' },
  mealAddButton: { width: 29, height: 29, borderRadius: 9, backgroundColor: COLORS.neonDim, alignItems: 'center', justifyContent: 'center' },
  emptyMeal: { borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, marginTop: 9, paddingTop: 9 },
  emptyMealText: { color: COLORS.textMuted, fontSize: 9 },
  foodRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 9, marginTop: 9 },
  foodName: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '800' },
  foodDetail: { color: COLORS.textSecondary, fontSize: 8, marginTop: 3 },
  foodKcal: { color: COLORS.neon, fontSize: 9, fontFamily: FONTS.mono, fontWeight: '800' },
  rowIconButton: { width: 24, height: 26, borderRadius: 7, backgroundColor: COLORS.bgElevated, alignItems: 'center', justifyContent: 'center' },
  reportCard: { padding: 13, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border, borderRadius: 17 },
  reportHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  rangeSwitch: { flexDirection: 'row', padding: 3, borderRadius: 9, backgroundColor: COLORS.bgInput, gap: 3 },
  rangeButton: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7 },
  rangeButtonActive: { backgroundColor: COLORS.neon },
  rangeText: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '800' },
  rangeTextActive: { color: '#04101F' },
  reportStats: { flexDirection: 'row', gap: 26, marginTop: 13 },
  reportStatValue: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '900', fontFamily: FONTS.mono },
  reportStatLabel: { color: COLORS.textSecondary, fontSize: 7, fontWeight: '800', letterSpacing: 0.5, marginTop: 2 },
  chartHint: { color: COLORS.textMuted, fontSize: 8, lineHeight: 13, marginTop: 2 },
  historyChips: { flexDirection: 'row', gap: 5, marginTop: 9 },
  historyChip: { flex: 1, minWidth: 0, paddingVertical: 7, borderRadius: 8, backgroundColor: COLORS.bgElevated, alignItems: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  historyChipActive: { backgroundColor: COLORS.neonDim, borderColor: COLORS.neon },
  historyChipDate: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '700' },
  historyChipKcal: { color: COLORS.textPrimary, fontSize: 8, fontWeight: '900', marginTop: 3, fontFamily: FONTS.mono },
  historyChipTextActive: { color: COLORS.neon },
  footerNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, paddingHorizontal: 2, paddingTop: 1 },
  footerNoteText: { color: COLORS.textMuted, fontSize: 8, lineHeight: 13, flex: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(1,5,13,0.88)', justifyContent: 'flex-end', alignItems: 'center', padding: 12 },
  modalSheet: { backgroundColor: '#0A1426', borderColor: '#24446D', borderWidth: 1, borderRadius: 21, padding: 14, alignSelf: 'center', overflow: 'hidden' },
  foodPickerSheet: { flexDirection: 'column' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 11 },
  modalEyebrow: { color: COLORS.neon, fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
  modalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '900', marginTop: 3 },
  modalClose: { width: 31, height: 31, borderRadius: 9, backgroundColor: COLORS.bgInput, alignItems: 'center', justifyContent: 'center' },
  searchBox: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, backgroundColor: COLORS.bgInput, borderWidth: 1, borderColor: COLORS.border, borderRadius: 11 },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 11, paddingVertical: 8 },
  categoryBar: { height: 43, flexShrink: 0, marginTop: 8, marginBottom: 4, zIndex: 5, elevation: 5 },
  categoryScroller: { height: 43, flexGrow: 0, flexShrink: 0 },
  categoryContent: { alignItems: 'center', gap: 6, paddingRight: 5 },
  categoryChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.borderSubtle },
  categoryChipActive: { backgroundColor: COLORS.neonDim, borderColor: COLORS.neon },
  categoryChipText: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '800' },
  categoryChipTextActive: { color: COLORS.neon },
  createCustomInlineButton: { minHeight: 33, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, backgroundColor: COLORS.bgElevated, marginBottom: 7, flexShrink: 0 },
  createCustomInlineText: { color: COLORS.neon, fontSize: 9, fontWeight: '900' },
  foodPickerList: { flex: 1, minHeight: 90, flexShrink: 1, marginBottom: 8, zIndex: 0 },
  foodPickerListContent: { paddingBottom: 8 },
  catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 49, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle, paddingVertical: 7, paddingHorizontal: 5, borderRadius: 8 },
  catalogRowActive: { backgroundColor: COLORS.neonDim },
  catalogName: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '800' },
  catalogMeta: { color: COLORS.textSecondary, fontSize: 8, marginTop: 3 },
  catalogKcal: { color: COLORS.neon, fontSize: 9, fontFamily: FONTS.mono, fontWeight: '800' },
  noFoodsText: { color: COLORS.textSecondary, fontSize: 10, lineHeight: 16, padding: 15, textAlign: 'center' },
  selectedFoodPanel: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10, flexShrink: 0 },
  portionOptionsBlock: { marginTop: 10 },
  portionOptionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  portionOptionButton: { minHeight: 30, paddingHorizontal: 9, borderRadius: 8, justifyContent: 'center', backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.borderSubtle },
  portionOptionButtonActive: { backgroundColor: COLORS.neonDim, borderColor: COLORS.neon },
  portionOptionLabel: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '800' },
  portionOptionLabelActive: { color: COLORS.neon },
  portionOptionHint: { color: COLORS.textMuted, fontSize: 8, marginTop: 5 },
  selectedFoodName: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '900' },
  selectedFoodMacros: { color: COLORS.textSecondary, fontSize: 8, marginTop: 3 },
  portionRow: { flexDirection: 'row', gap: 9, marginTop: 9 },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 7, fontWeight: '900', letterSpacing: 0.55, marginBottom: 5 },
  portionInput: { backgroundColor: COLORS.bgInput, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, paddingHorizontal: 10, minHeight: 38, fontSize: 12, fontWeight: '800' },
  mealSelectRow: { flexDirection: 'row', gap: 3 },
  mealSelectButton: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: COLORS.bgInput, borderWidth: 1, borderColor: COLORS.borderSubtle, paddingHorizontal: 2 },
  mealSelectButtonActive: { backgroundColor: COLORS.neonDim, borderColor: COLORS.neon },
  mealSelectText: { color: COLORS.textSecondary, fontSize: 7, fontWeight: '800' },
  mealSelectTextActive: { color: COLORS.neon },
  addToDiaryButton: { minHeight: 42, borderRadius: 11, backgroundColor: COLORS.neon, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7, marginTop: 11 },
  addToDiaryText: { color: '#04101F', fontSize: 10, fontWeight: '900' },
  customFormScroll: { flexGrow: 0 },
  requiredHint: { color: COLORS.textSecondary, fontSize: 9, marginTop: 5, marginBottom: 8 },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  formField: { width: '48%', flexGrow: 1, minWidth: 110 },
  formNumberInput: { minHeight: 38, color: COLORS.textPrimary, fontSize: 11, borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, backgroundColor: COLORS.bgInput, paddingHorizontal: 9 },
  formInput: { minHeight: 39, color: COLORS.textPrimary, fontSize: 10, borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, backgroundColor: COLORS.bgInput, paddingHorizontal: 10, marginBottom: 11 },
  notesInput: { minHeight: 58, paddingTop: 9, textAlignVertical: 'top' },
  optionalTitle: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '900', marginBottom: 8, marginTop: 2 },
  errorText: { color: COLORS.danger, fontSize: 9, lineHeight: 14, marginTop: 2 },
  formFootnote: { color: COLORS.textMuted, fontSize: 8, lineHeight: 13, marginTop: 9, marginBottom: 4 },
  editSheet: { alignSelf: 'center', marginBottom: 'auto', marginTop: 'auto' },
  deleteEntryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 38, marginTop: 4 },
  deleteEntryText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
});
