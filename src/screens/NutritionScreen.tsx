import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { loadRawStorageItem, saveJsonStorage } from '../storage/uiPrefsStorage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { ChevronLeft, ChevronRight, Info, Plus, Utensils, X } from 'lucide-react-native';
import { AiOrbBadge } from '../components/AiOrbBadge';
import { COLORS, CONCENTRIC_RADII, FONTS, GLASS_SURFACE, HIT_SLOP_SM, getIconCircleStyle, getSheetContour, useThemeStyles, getSelectedContour } from '../constants/theme';
import { UndoToast } from '../components/UndoToast';
import { hapticLight, hapticSelect, hapticSuccess } from '../utils/haptics';
import { FATSECRET_OFFLINE_CATALOG, WEEKLY_SHAKES } from '../constants/nutritionData';
import { FoodCatalogItem, LoggedFoodEntry, MealType, ProgramTemplate, UserProfile } from '../types';
import { calculateNutritionTargets, playUiFeedbackSound } from '../utils/calculations';
import { computeAdaptiveCalorieRecommendation } from '../utils/adaptiveCalories';
import { localIsoDate } from '../utils/week';
import GeminiNutritionModal, { GeminiModalTab } from '../components/GeminiNutritionModal';
import { useSheetAnimation } from '../components/ScreenReveal';
import { RemainingMealOption, inferMealByTime, loadGeminiApiKey, loadGeminiModel, suggestRemainingMealWithGemini } from '../utils/geminiNutrition';
import { getAiImageProfileConfig } from '../utils/imagePrep';

import { createNutritionStyles } from './nutrition/styles';
import {
  FoodCategory, ReportRange, ProductForm, MEALS, CATEGORIES, EMPTY_PRODUCT,
  categoryName, round1, cleanCatalogFoodName, buildAutoCustomFoods,
  toNumber, dateShift, displayDate, mealForEntry, totalFor, foodAmount, cloneEntriesToDate,
} from './nutrition/helpers';
import { AnimatedKcalRing, MacroSummary } from './nutrition/NutritionWidgets';
import { NutritionHistorySection } from './nutrition/NutritionHistorySection';
import { NutritionFoodModals } from './nutrition/NutritionFoodModals';
import { MealsListSection } from './nutrition/MealsListSection';
interface Props {
  activeProfile: UserProfile;
  activeProgram?: ProgramTemplate;
  onUpdateProfile: (profile: UserProfile) => void;
}

export const NutritionScreen: React.FC<Props> = React.memo(({ activeProfile, activeProgram, onUpdateProfile }) => {
  const styles = useThemeStyles(createNutritionStyles);
  const { width, height } = useWindowDimensions();
  const stableViewport = useRef({ width, height }).current;
  const pickerHeight = Math.min(stableViewport.height * 0.78, 720);
  const [selectedDate, setSelectedDate] = useState(localIsoDate(new Date()));
  const SHAKE_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const [selectedShakeDay, setSelectedShakeDay] = useState<string>(() => {
    const jsDay = new Date().getDay();
    return SHAKE_DAYS[jsDay === 0 ? 6 : jsDay - 1] || 'Пн';
  });
  const dayShakes = useMemo(
    () => WEEKLY_SHAKES.filter((s) => s.dayShort === selectedShakeDay),
    [selectedShakeDay]
  );
  const handleAddShakeToDiary = (shakeId: string) => {
    const sh = WEEKLY_SHAKES.find((s) => s.id === shakeId);
    if (!sh) return;
    const entry: LoggedFoodEntry = {
      id: 'flog_sh_' + Date.now(),
      date: selectedDate,
      meal: sh.title.toLowerCase().includes('утр') ? 'breakfast' : 'snack',
      name: `Коктейль: ${sh.title}`,
      grams: 450,
      kcal: sh.kcal,
      protein: sh.protein,
      fats: sh.fats,
      carbs: sh.carbs,
    };
    playUiFeedbackSound('finishSet');
    onUpdateProfile({
      ...activeProfile,
      foodLogs: [entry, ...(activeProfile.foodLogs || [])],
    });
  };
  const [reportRange, setReportRange] = useState<ReportRange>(7);
  const [reportOffsetPeriods, setReportOffsetPeriods] = useState<number>(0);
  const [showFoodPicker, setShowFoodPicker] = useState(false);
  const foodPickerAnim = useSheetAnimation(showFoodPicker, { slideOffset: 24, onDismiss: () => setShowFoodPicker(false) });
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [returnToPickerAfterCustom, setReturnToPickerAfterCustom] = useState(false);
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCategory, setFoodCategory] = useState<FoodCategory | 'favorites'>('all');
  const [favoriteFoodIds, setFavoriteFoodIds] = useState<string[]>([]);
  const favStorageKey = `moya_favorite_foods_v1_${activeProfile.id}`;

  useEffect(() => {
    loadRawStorageItem(favStorageKey)
      .then((raw) => {
        if (!raw) { setFavoriteFoodIds([]); return; }
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setFavoriteFoodIds(parsed.map(String));
      })
      .catch(() => {});
  }, [favStorageKey]);

  const toggleFavoriteFood = (foodId: string) => {
    setFavoriteFoodIds((prev) => {
      const next = prev.includes(foodId) ? prev.filter((id) => id !== foodId) : [foodId, ...prev];
      saveJsonStorage(favStorageKey, next).catch(() => {});
      return next;
    });
  };
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null);
  const [selectedPortionOptionId, setSelectedPortionOptionId] = useState<string | null>(null);
  const [gramsInput, setGramsInput] = useState('100');
  const [selectedMeal, setSelectedMeal] = useState<MealType>('breakfast');
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_PRODUCT);
  const [productError, setProductError] = useState('');
  const [editingEntry, setEditingEntry] = useState<LoggedFoodEntry | null>(null);
  const editEntryAnim = useSheetAnimation(!!editingEntry, { scaleFrom: 0.96, slideOffset: 32, onDismiss: () => setEditingEntry(null) });
  const [editingGrams, setEditingGrams] = useState('');
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [geminiModalVisible, setGeminiModalVisible] = useState(false);
  const [geminiModalTab, setGeminiModalTab] = useState<GeminiModalTab>('photo');
  const [geminiInitialNote, setGeminiInitialNote] = useState('');
  const [cameraChoiceVisible, setCameraChoiceVisible] = useState(false);
  const camChoiceAnim = useSheetAnimation(cameraChoiceVisible, { slideOffset: 28, onDismiss: () => setCameraChoiceVisible(false) });
  const customEditorAnim = useSheetAnimation(showCustomEditor, { slideOffset: 28, onDismiss: () => closeCustomProductEditor() });
  const [geminiInitialPhoto, setGeminiInitialPhoto] = useState<{ uri: string; base64: string; mimeType: string } | null>(null);
  const [quickAiText, setQuickAiText] = useState('');
  const [remainingAdvice, setRemainingAdvice] = useState<{ options: RemainingMealOption[]; subtitle: string } | null>(null);
  const [showAgeDisclaimer, setShowAgeDisclaimer] = useState(false);
  const [remainingAdviceError, setRemainingAdviceError] = useState<string | null>(null);
  const [isLoadingAdvice, setIsLoadingAdvice] = useState(false);
  const suggestAbortRef = useRef<AbortController | null>(null);

  React.useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const catalog = useMemo<FoodCatalogItem[]>(() => [
    ...FATSECRET_OFFLINE_CATALOG,
    ...(activeProfile.customFoods || []),
  ], [activeProfile.customFoods]);

  const selectedFood = catalog.find((food) => food.id === selectedFoodId) || null;
  const filteredFoods = useMemo(() => {
    const query = foodSearch.trim().toLocaleLowerCase('ru-RU');
    return catalog.filter((food) =>
      (foodCategory === 'all' || (foodCategory === 'favorites' ? favoriteFoodIds.includes(food.id) : foodCategory === 'custom' ? food.id.startsWith('custom_') : food.category === foodCategory)) &&
      (!query || `${food.name} ${food.brand || ''}`.toLocaleLowerCase('ru-RU').includes(query))
    );
  }, [catalog, foodCategory, foodSearch, favoriteFoodIds]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, LoggedFoodEntry[]>();
    for (const entry of activeProfile.foodLogs || []) {
      if (!entry.date) continue;
      const bucket = map.get(entry.date);
      if (bucket) bucket.push(entry);
      else map.set(entry.date, [entry]);
    }
    return map;
  }, [activeProfile.foodLogs]);

  const selectedDayLogs = useMemo(() => logsByDate.get(selectedDate) || [], [logsByDate, selectedDate]);
  const yesterdayDate = useMemo(() => dateShift(selectedDate, -1), [selectedDate]);
  const yesterdayLogs = useMemo(() => logsByDate.get(yesterdayDate) || [], [logsByDate, yesterdayDate]);
  const dayTotals = useMemo(() => totalFor(selectedDayLogs), [selectedDayLogs]);
  const baseTarget = useMemo(() => calculateNutritionTargets(
    activeProfile.weight,
    activeProfile.height,
    activeProfile.age,
    activeProfile.goal,
    activeProgram,
    activeProfile.cardioEnabled !== false,
    activeProfile.gender,
  ), [activeProfile.weight, activeProfile.height, activeProfile.age, activeProfile.goal, activeProfile.cardioEnabled, activeProfile.gender, activeProgram]);

  const target = useMemo(() => {
    const offset = Math.round(activeProfile.calorieOffset || 0);
    if (!offset) return baseTarget;
    return {
      ...baseTarget,
      kcal: Math.max(1200, baseTarget.kcal + offset),
      carbs: Math.max(60, Math.round(baseTarget.carbs + offset / 4)),
    };
  }, [baseTarget, activeProfile.calorieOffset]);

  const lastQuickAddAtRef = useRef(0);
  const [undoToast, setUndoToast] = useState<{ message: string; snapshot: LoggedFoodEntry[] } | null>(null);

  // Offline 1-tap protein gap suggestions from user history + offline catalog
  const proteinGapOptions = useMemo(() => {
    const protRem = Math.round(target.protein - dayTotals.protein);
    const kcalRem = Math.round(target.kcal - dayTotals.kcal);
    if (dayTotals.kcal <= 0 || protRem < 15 || protRem > 110 || kcalRem < 90) return [];

    const freq = new Map<string, number>();
    for (const log of activeProfile.foodLogs || []) {
      const k = (log.name || '').trim().toLowerCase();
      if (k) freq.set(k, (freq.get(k) || 0) + 1);
    }

    const candidates = catalog
      .filter((f) => f.proteinPer100g >= 12 && f.kcalPer100g > 0 && f.kcalPer100g <= 380)
      .map((f) => {
        const score = (freq.get(f.name.trim().toLowerCase()) || 0) * 3 + (f.proteinPer100g / Math.max(f.kcalPer100g, 1)) * 100;
        const rawGrams = Math.round((protRem / Math.max(f.proteinPer100g, 1)) * 100 / 10) * 10;
        const maxByKcal = Math.floor((kcalRem / Math.max(f.kcalPer100g, 1)) * 100 / 10) * 10;
        const grams = Math.max(30, Math.min(280, rawGrams, Math.max(30, maxByKcal)));
        const addProt = Math.round((f.proteinPer100g * grams) / 100);
        const addKcal = Math.round((f.kcalPer100g * grams) / 100);
        return { food: f, score, grams, addProt, addKcal };
      })
      .filter((x) => x.addProt >= 10 && x.addKcal <= kcalRem + 40)
      .sort((a, b) => b.score - a.score);

    const picked: typeof candidates = [];
    const seen = new Set<string>();
    for (const c of candidates) {
      const key = c.food.name.split(' ')[0].toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      picked.push(c);
      if (picked.length >= 3) break;
    }
    return picked;
  }, [target.protein, target.kcal, dayTotals.protein, dayTotals.kcal, activeProfile.foodLogs, catalog]);

  const handleQuickAddProteinOption = (opt: { food: FoodCatalogItem; grams: number; addProt: number; addKcal: number }) => {
    const now = Date.now();
    if (now - lastQuickAddAtRef.current < 600) return;
    lastQuickAddAtRef.current = now;
    const prevLogs = activeProfile.foodLogs || [];
    const ratio = opt.grams / 100;
    const entry: LoggedFoodEntry = {
      id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: selectedDate,
      meal: selectedMeal,
      name: opt.food.name,
      grams: opt.grams,
      kcal: Math.round(opt.food.kcalPer100g * ratio),
      protein: Number((opt.food.proteinPer100g * ratio).toFixed(1)),
      fats: Number((opt.food.fatsPer100g * ratio).toFixed(1)),
      carbs: Number((opt.food.carbsPer100g * ratio).toFixed(1)),
      kcalPer100g: opt.food.kcalPer100g,
      proteinPer100g: opt.food.proteinPer100g,
      fatsPer100g: opt.food.fatsPer100g,
      carbsPer100g: opt.food.carbsPer100g,
    };
    const nextProt = dayTotals.protein + entry.protein;
    if (nextProt >= target.protein) hapticSuccess();
    else hapticLight();
    updateProfileLogs([...prevLogs, entry]);
    setUndoToast({ message: `Добавлено: ${opt.food.name} (${opt.grams} г)`, snapshot: prevLogs });
  };

  const adaptiveRec = useMemo(
    () => computeAdaptiveCalorieRecommendation(activeProfile, baseTarget),
    [activeProfile, baseTarget]
  );

  const waterMl = activeProfile.waterLogs?.[selectedDate] || 0;
  const waterTargetMl = Math.max(2000, Math.round((target.waterLiters || 2.8) * 1000 / 100) * 100);

  const today = useMemo(() => localIsoDate(new Date()), []);
  const reportEndDate = useMemo(
    () => dateShift(today, -reportOffsetPeriods * reportRange),
    [today, reportOffsetPeriods, reportRange]
  );
  const reportDays = useMemo(() => Array.from({ length: reportRange }, (_, index) => {
    const date = dateShift(reportEndDate, index - (reportRange - 1));
    const entries = logsByDate.get(date) || [];
    return { date, total: totalFor(entries), count: entries.length };
  }), [logsByDate, reportRange, reportEndDate]);
  const daysWithEntries = reportDays.filter((day) => day.count > 0).length;
  const averageKcal = daysWithEntries
    ? Math.round(reportDays.reduce((sum, day) => sum + day.total.kcal, 0) / daysWithEntries)
    : 0;
  const chartWidth = reportRange === 30 ? Math.max(width - 56, 520) : Math.min(Math.max(width - 54, 280), 348);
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
    if (Platform.OS === 'ios') setTimeout(() => setShowCustomEditor(true), 40); else setShowCustomEditor(true);
  };

  const closeCustomProductEditor = () => {
    setShowCustomEditor(false);
    if (returnToPickerAfterCustom) {
      if (Platform.OS === 'ios') setTimeout(() => setShowFoodPicker(true), 40); else setShowFoodPicker(true);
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
      if (Platform.OS === 'ios') setTimeout(() => setShowFoodPicker(true), 40); else setShowFoodPicker(true);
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
    const prevLogs = activeProfile.foodLogs || [];
    const targetEntry = prevLogs.find((entry) => entry.id === entryId);
    hapticLight();
    updateProfileLogs(prevLogs.filter((entry) => entry.id !== entryId));
    setEditingEntry(null);
    setUndoToast({
      message: targetEntry ? `Удалено: ${targetEntry.name}` : 'Запись удалена',
      snapshot: prevLogs,
    });
  };

  const openGeminiModal = (tab: GeminiModalTab, note?: string) => {
    setGeminiInitialNote(note || '');
    setGeminiModalTab(tab);
    setGeminiModalVisible(true);
  };

  const handleDirectPhotoPick = async (source: 'camera' | 'gallery') => {
    setCameraChoiceVisible(false);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (source === 'camera') input.setAttribute('capture', 'environment');
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          if (!result) return;
          const img = new (window as any).Image();
          img.onload = () => {
            try {
              const foodImgCfg = getAiImageProfileConfig('food');
              const maxDim = foodImgCfg.maxLongEdge;
              let w = img.width || maxDim;
              let h = img.height || maxDim;
              if (w > maxDim || h > maxDim) {
                const scale = maxDim / Math.max(w, h);
                w = Math.max(1, Math.round(w * scale));
                h = Math.max(1, Math.round(h * scale));
              }
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0, w, h);
                const compressed = canvas.toDataURL('image/jpeg', foodImgCfg.quality);
                const comma = compressed.indexOf(',');
                setGeminiInitialPhoto({ uri: compressed, base64: compressed.slice(comma + 1), mimeType: 'image/jpeg' });
                openGeminiModal('photo');
                return;
              }
            } catch {}
            const comma = result.indexOf(',');
            if (comma > 0) {
              setGeminiInitialPhoto({ uri: result, base64: result.slice(comma + 1), mimeType: file.type || 'image/jpeg' });
              openGeminiModal('photo');
            }
          };
          img.src = result;
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }

    try {
      const mediaTypes = (ImagePicker as any).MediaType?.Images
        ? ['images']
        : (ImagePicker as any).MediaTypeOptions?.Images;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return;
        const res = await ImagePicker.launchCameraAsync({ mediaTypes, quality: 0.75, base64: true });
        if (!res.canceled && res.assets?.[0]) {
          const asset = res.assets[0];
          const b64 = asset.base64 || (asset.uri ? await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 }) : '');
          if (b64) {
            setGeminiInitialPhoto({ uri: asset.uri, base64: b64, mimeType: asset.mimeType || 'image/jpeg' });
            openGeminiModal('photo');
          }
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return;
        const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes, quality: 0.75, base64: true });
        if (!res.canceled && res.assets?.[0]) {
          const asset = res.assets[0];
          const b64 = asset.base64 || (asset.uri ? await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 }) : '');
          if (b64) {
            setGeminiInitialPhoto({ uri: asset.uri, base64: b64, mimeType: asset.mimeType || 'image/jpeg' });
            openGeminiModal('photo');
          }
        }
      }
    } catch {
      // ignore picker errors
    }
  };

  const handleQuickAiSubmit = () => {
    const cleaned = quickAiText.trim();
    if (!cleaned) {
      openGeminiModal('photo');
      return;
    }
    setQuickAiText('');
    openGeminiModal('photo', cleaned);
  };

  const handleAddMultipleEntries = (entries: LoggedFoodEntry[], saveToCustomFoods = true) => {
    if (!entries.length) return;
    const normalizedEntries = entries.map((e) => ({ ...e, name: cleanCatalogFoodName(e.name) }));
    const nextLogs = [...(activeProfile.foodLogs || []), ...normalizedEntries];
    const nextCustom = saveToCustomFoods
      ? buildAutoCustomFoods(activeProfile.customFoods || [], normalizedEntries)
      : (activeProfile.customFoods || []);
    onUpdateProfile({
      ...activeProfile,
      foodLogs: nextLogs,
      customFoods: nextCustom,
    });
  };

  const handleAdjustWater = (deltaMl: number) => {
    const next = Math.max(0, Math.min(8000, waterMl + deltaMl));
    onUpdateProfile({
      ...activeProfile,
      waterLogs: { ...(activeProfile.waterLogs || {}), [selectedDate]: next },
    });
  };

  const handleRepeatYesterdayMeal = (mealId: MealType) => {
    const now = Date.now();
    if (now - lastQuickAddAtRef.current < 600) return;
    lastQuickAddAtRef.current = now;
    const prevEntries = yesterdayLogs.filter((entry) => mealForEntry(entry) === mealId);
    if (!prevEntries.length) return;
    const prevLogs = activeProfile.foodLogs || [];
    const cloned = cloneEntriesToDate(prevEntries, selectedDate, 'repeat-meal').map((entry) => ({
      ...entry,
      meal: mealId,
    }));
    hapticLight();
    updateProfileLogs([...prevLogs, ...cloned]);
    setUndoToast({
      message: `Добавлено из вчера (${cloned.length} поз.)`,
      snapshot: prevLogs,
    });
  };

  const handleRepeatYesterdayDay = () => {
    const now = Date.now();
    if (now - lastQuickAddAtRef.current < 600) return;
    const prevLogs = activeProfile.foodLogs || [];
    // Повтор всего дня имеет смысл только в пустой выбранный день.
    if (!yesterdayLogs.length || selectedDayLogs.length) return;
    lastQuickAddAtRef.current = now;
    const cloned = cloneEntriesToDate(yesterdayLogs, selectedDate, 'repeat-day');
    hapticLight();
    updateProfileLogs([...prevLogs, ...cloned]);
    setUndoToast({
      message: `Добавлен вчерашний день (${cloned.length} поз.)`,
      snapshot: prevLogs,
    });
  };

  const handleAskRemainingCoach = async () => {
    if (isLoadingAdvice) return;
    const key = await loadGeminiApiKey();
    if (!key.trim()) {
      openGeminiModal('photo');
      return;
    }
    if (isLoadingAdvice) {
      suggestAbortRef.current?.abort();
      return;
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    suggestAbortRef.current = ctrl;
    setIsLoadingAdvice(true);
    setRemainingAdvice(null);
    setRemainingAdviceError(null);
    try {
      const model = await loadGeminiModel();
      const res = await suggestRemainingMealWithGemini({
        apiKey: key,
        preferredModel: model,
        remaining: {
          kcal: target.kcal - dayTotals.kcal,
          protein: target.protein - dayTotals.protein,
          fats: target.fats - dayTotals.fats,
          carbs: target.carbs - dayTotals.carbs,
        },
        signal: ctrl?.signal,
      });
      setRemainingAdvice({ options: res.options, subtitle: res.subtitle });
    } catch (err: any) {
      setRemainingAdviceError(err?.message || 'Проверь API-ключ и интернет');
    } finally {
      suggestAbortRef.current = null;
      setIsLoadingAdvice(false);
    }
  };

  const handleAddCoachOption = (opt: RemainingMealOption) => {
    const entry: LoggedFoodEntry = {
      id: `coach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: selectedDate,
      name: opt.title,
      grams: 350,
      kcal: opt.kcal,
      protein: opt.protein,
      fats: opt.fats,
      carbs: opt.carbs,
      meal: inferMealByTime(),
      kcalPer100g: Math.round((opt.kcal / 350) * 100),
      proteinPer100g: round1((opt.protein / 350) * 100),
      fatsPer100g: round1((opt.fats / 350) * 100),
      carbsPer100g: round1((opt.carbs / 350) * 100),
    };
    handleAddMultipleEntries([entry], true);
    setRemainingAdvice(null);
  };

  const moveDay = (delta: number) => {
    setSelectedDate((date) => {
      const next = dateShift(date, delta);
      if (delta > 0 && next > today) return today;
      return next;
    });
  };

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topCompactBar}>
          <View style={styles.topTitleGroup}>
            <View style={styles.headerIcon}><Utensils size={16} color={COLORS.neon} /></View>
            <View>
              <Text style={styles.title}>Питание</Text>
              <Text style={styles.dateSubSmall}>{selectedDate.split('-').reverse().join('.')}</Text>
            </View>
          </View>

          <View style={styles.datePillGroup}>
            <TouchableOpacity
              style={styles.dateArrow}
              onPress={() => moveDay(-1)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Предыдущий день"
            >
              <ChevronLeft size={17} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dateCenterBtn}
              onPress={() => selectedDate !== today && setSelectedDate(today)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={displayDate(selectedDate)}
              accessibilityHint={selectedDate !== today ? 'Вернуться к сегодняшнему дню' : undefined}
            >
              <Text style={styles.dateTitle}>{displayDate(selectedDate)}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dateArrow, selectedDate >= today && styles.dateArrowDisabled]}
              onPress={() => moveDay(1)}
              disabled={selectedDate >= today}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Следующий день"
              accessibilityState={{ disabled: selectedDate >= today }}
            >
              <ChevronRight size={17} color={selectedDate >= today ? COLORS.textMuted : COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.summaryCard}>
          {(() => {
            const kcalInt = Math.round(dayTotals.kcal);
            const pct = Math.round((kcalInt / Math.max(target.kcal, 1)) * 100);
            const rem = target.kcal - kcalInt;
            const ringColor = pct > 110 ? '#FF9F0A' : pct >= 85 ? COLORS.success : COLORS.neon;
            return (
              <>
                <View style={styles.summaryTop}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.sectionEyebrow}>Энергия за день</Text>
                      {activeProfile.age < 18 && (
                        <TouchableOpacity
                          onPress={() => setShowAgeDisclaimer((v) => !v)}
                          hitSlop={8}
                          style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' }}
                          accessibilityRole="button"
                          accessibilityLabel="Справка о норме калорий"
                          accessibilityState={{ expanded: showAgeDisclaimer }}
                        >
                          <Text style={{ color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' }}>?</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <View style={styles.kcalLine}>
                      <Text style={styles.kcalValue}>{kcalInt.toLocaleString('ru-RU')}</Text>
                      <Text style={styles.kcalUnit}>/ {target.kcal.toLocaleString('ru-RU')} ккал</Text>
                    </View>
                    <View style={styles.remainingRow}>
                      <View style={[styles.remainingPill, pct > 110 && styles.remainingPillOver, pct >= 85 && pct <= 110 && styles.remainingPillOk]}>
                        <Text style={[styles.remainingPillText, pct > 110 && { color: '#FF9F0A' }, pct >= 85 && pct <= 110 && { color: COLORS.success }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                          {rem >= 0
                            ? `Осталось ${rem.toLocaleString('ru-RU')} ккал`
                            : `Сверх +${Math.abs(rem).toLocaleString('ru-RU')} ккал`}
                        </Text>
                      </View>
                      {rem >= 120 && (
                        <TouchableOpacity
                          style={styles.coachChip}
                          onPress={handleAskRemainingCoach}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityState={{ busy: isLoadingAdvice }}
                        >
                          {isLoadingAdvice ? (
                            <ActivityIndicator size="small" color={COLORS.neon} />
                          ) : (
                            <>
                              
                              <Text style={styles.coachChipText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Чем добрать?</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  <AnimatedKcalRing ratio={kcalInt / Math.max(target.kcal, 1)} pct={pct} color={ringColor} />
                </View>

                <View style={styles.macroGrid}>
                  <MacroSummary label="Белки" value={dayTotals.protein} target={target.protein} tint={COLORS.cyan} />
                  <MacroSummary label="Жиры" value={dayTotals.fats} target={target.fats} tint={COLORS.gold} />
                  <MacroSummary label="Углеводы" value={dayTotals.carbs} target={target.carbs} tint={COLORS.success} />
                </View>
              </>
            );
          })()}
          {activeProfile.age < 18 && showAgeDisclaimer && <View style={styles.adviceRow}><Info size={13} color={COLORS.cyan} /><Text style={styles.adviceText}>Ориентиры не являются жёстким лимитом. В подростковом возрасте потребности меняются по мере роста и активности.</Text></View>}
          {remainingAdviceError && (
            <View style={styles.coachBox}>
              <View style={styles.coachBoxHeader}>
                <Text style={[styles.coachBoxTitle, { color: COLORS.danger }]}>Ошибка подсказки</Text>
                <TouchableOpacity
                  onPress={() => setRemainingAdviceError(null)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Скрыть ошибку"
                >
                  <X size={14} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
              <Text style={styles.coachBoxText}>{remainingAdviceError}</Text>
            </View>
          )}
          {proteinGapOptions.length > 0 && !remainingAdvice && (
            <View style={styles.proteinGapCard}>
              <View style={styles.proteinGapHeader}>
                <Text style={styles.proteinGapTitle}>
                  Добрать белок (−{Math.max(0, Math.round(target.protein - dayTotals.protein))} г)
                </Text>
                <Text style={styles.proteinGapSub}>Быстрый подбор</Text>
              </View>
              <View style={styles.proteinGapList}>
                {proteinGapOptions.map((opt) => (
                  <View key={opt.food.id} style={styles.proteinGapRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.proteinGapName} numberOfLines={1}>{opt.food.name}</Text>
                      <Text style={styles.proteinGapMeta}>
                        {opt.grams} г · +{opt.addProt} г белка · {opt.addKcal} ккал
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.proteinGapAddBtn}
                      onPress={() => handleQuickAddProteinOption(opt)}
                      hitSlop={HIT_SLOP_SM}
                      activeOpacity={0.82}
                      accessibilityRole="button"
                      accessibilityLabel={`Добавить ${opt.food.name} — ${opt.grams} г`}
                    >
                      <Plus size={12} color={COLORS.onAccent} />
                      <Text style={styles.proteinGapAddText}>Добавить</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}
          {remainingAdvice && (
            <View style={styles.coachBox}>
              <View style={styles.coachBoxHeader}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><AiOrbBadge size={18} /><Text style={styles.coachBoxTitle}>Чем добрать КБЖУ</Text></View>
                  <Text style={styles.coachBoxSub}>{remainingAdvice.subtitle}</Text>
                </View>
                <TouchableOpacity
                  style={styles.coachCloseBtn}
                  onPress={() => setRemainingAdvice(null)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Закрыть подсказку"
                >
                  <X size={14} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
              {remainingAdvice.options.map((opt, idx) => (
                <View key={`${opt.title}-${idx}`} style={styles.coachOptionCard}>
                  <View style={styles.coachOptionTop}>
                    <Text style={styles.coachOptionTitle} numberOfLines={1}>{idx + 1}. {opt.title}</Text>
                    <Text style={styles.coachOptionKcal}>{opt.kcal} ккал</Text>
                  </View>
                  {opt.items.length > 0 && (
                    <Text style={styles.coachOptionItems}>{opt.items.join(', ')}</Text>
                  )}
                  <View style={styles.coachOptionFooter}>
                    <View style={styles.coachMacroPills}>
                      <Text style={[styles.coachMacroPill, { color: COLORS.cyan }]}>Б {opt.protein}</Text>
                      <Text style={[styles.coachMacroPill, { color: COLORS.gold }]}>Ж {opt.fats}</Text>
                      <Text style={[styles.coachMacroPill, { color: COLORS.success }]}>У {opt.carbs}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.coachAddBtn}
                      onPress={() => handleAddCoachOption(opt)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={`Добавить в дневник: ${opt.title}`}
                    >
                      <Plus size={12} color={COLORS.onAccent} />
                      <Text style={styles.coachAddBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>В день</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <MealsListSection
          styles={styles}
          quickAiText={quickAiText}
          setQuickAiText={setQuickAiText}
          handleQuickAiSubmit={handleQuickAiSubmit}
          openGeminiModal={openGeminiModal}
          selectedDayLogs={selectedDayLogs}
          yesterdayLogs={yesterdayLogs}
          openFoodPicker={openFoodPicker}
          handleRepeatYesterdayMeal={handleRepeatYesterdayMeal}
          handleRepeatYesterdayDay={handleRepeatYesterdayDay}
          openEntryEditor={openEntryEditor}
          handleDeleteEntry={handleDeleteEntry}
        />
        <NutritionHistorySection
          styles={styles}
          activeProfile={activeProfile}
          onUpdateProfile={onUpdateProfile}
          reportRange={reportRange}
          setReportRange={setReportRange}
          reportOffsetPeriods={reportOffsetPeriods}
          setReportOffsetPeriods={setReportOffsetPeriods}
          reportDays={reportDays}
          dayTotals={dayTotals}
          daysWithEntries={daysWithEntries}
          averageKcal={averageKcal}
          adaptiveRec={adaptiveRec}
          chartWidth={chartWidth}
          chartTopY={chartTopY}
          chartBaseY={chartBaseY}
          chartMax={chartMax}
          chartSlot={chartSlot}
          barWidth={barWidth}
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          today={today}
          SHAKE_DAYS={SHAKE_DAYS}
          selectedShakeDay={selectedShakeDay}
          setSelectedShakeDay={setSelectedShakeDay}
          dayShakes={dayShakes}
          handleAddShakeToDiary={handleAddShakeToDiary}
        />
      </ScrollView>

      <NutritionFoodModals
        styles={styles}
        width={width}
        height={height}
        isKeyboardVisible={isKeyboardVisible}
        stableViewport={stableViewport}
        foodPickerAnim={foodPickerAnim}
        setShowFoodPicker={setShowFoodPicker}
        selectedMeal={selectedMeal}
        setSelectedMeal={setSelectedMeal}
        foodSearch={foodSearch}
        setFoodSearch={setFoodSearch}
        foodCategory={foodCategory}
        setFoodCategory={setFoodCategory}
        filteredFoods={filteredFoods}
        favoriteFoodIds={favoriteFoodIds}
        toggleFavoriteFood={toggleFavoriteFood}
        selectedFoodId={selectedFoodId}
        setSelectedFoodId={setSelectedFoodId}
        selectedFood={selectedFood}
        selectedPortionOptionId={selectedPortionOptionId}
        setSelectedPortionOptionId={setSelectedPortionOptionId}
        gramsInput={gramsInput}
        setGramsInput={setGramsInput}
        handleAddFood={handleAddFood}
        openCustomProductEditor={openCustomProductEditor}
        customEditorAnim={customEditorAnim}
        closeCustomProductEditor={closeCustomProductEditor}
        productForm={productForm}
        setProductField={setProductField}
        productError={productError}
        handleSaveCustomProduct={handleSaveCustomProduct}
        editEntryAnim={editEntryAnim}
        editingEntry={editingEntry}
        setEditingEntry={setEditingEntry}
        editingGrams={editingGrams}
        setEditingGrams={setEditingGrams}
        handleSaveEntryEdit={handleSaveEntryEdit}
        handleDeleteEntry={handleDeleteEntry}
        camChoiceAnim={camChoiceAnim}
        setCameraChoiceVisible={setCameraChoiceVisible}
        handleDirectPhotoPick={handleDirectPhotoPick}
      />
      <GeminiNutritionModal
          visible={geminiModalVisible}
          initialTab={geminiModalTab}
          initialNote={geminiInitialNote}
          initialPhoto={geminiInitialPhoto}
          onInitialPhotoConsumed={() => setGeminiInitialPhoto(null)}
          selectedDate={selectedDate}
          activeProfile={activeProfile}
          targets={target}
          onClose={() => setGeminiModalVisible(false)}
          onAddEntries={handleAddMultipleEntries}
          onSaveProgressPhoto={(photoUri, note) => {
            const nextPhoto = {
              id: `ph_ai_${Date.now()}`,
              date: selectedDate,
              weight: activeProfile.weight,
              note,
              dataUri: photoUri,
            };
            onUpdateProfile({
              ...activeProfile,
              progressPhotos: [nextPhoto, ...(activeProfile.progressPhotos || [])],
            });
          }}
        />
      <UndoToast
        visible={!!undoToast}
        message={undoToast?.message || ''}
        onUndo={() => {
          if (undoToast) updateProfileLogs(undoToast.snapshot);
        }}
        onDismiss={() => setUndoToast(null)}
      />
    </View>
  );
});
