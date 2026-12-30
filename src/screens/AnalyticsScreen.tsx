import React, { useRef, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Animated,
  Modal,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  UserProfile,
  WorkoutSessionLog,
  MuscleGroup,
  ProgramTemplate,
  ExerciseTemplate,
  BodyMeasurementsEntry,
  ProgressPhotoEntry,
} from '../types';
import { COLORS, FONTS, useThemeStyles, getSelectedContour , CONCENTRIC_RADII, GLASS_SURFACE, HIT_SLOP_SM } from '../constants/theme';
import {
  formatRestTime,
  inferMuscleGroup,
  estimateOneRepMax,
  playUiFeedbackSound,
} from '../utils/calculations';
import { ConfirmDialog } from '../components/ConfirmDialog';
import FormForecastModal from '../components/FormForecastModal';
import FormCheckModal from '../components/FormCheckModal';
import { FormBannersSection } from './analytics/FormBannersSection';
import { SvgLineChart } from '../components/SvgLineChart';
import { RevealBlock, useSheetAnimation } from '../components/ScreenReveal';
import { FadeInImage } from '../components/FadeInImage';
import { MuscleAnatomyGraphic } from '../components/MuscleAnatomyGraphic';
import { askGeminiWeeklyReview, buildSmartNutritionReport, loadGeminiApiKey, loadGeminiModel } from '../utils/geminiNutrition';
import { calculateNutritionTargets } from '../utils/calculations';
import { getMondayIso, localIsoDate } from '../utils/week';
import { downsampleChartData, formatChartDateLabel } from '../utils/analytics';
import { ProgressCompareModal } from '../components/ProgressCompareModal';
import { WeeklyCheckinModal } from '../components/WeeklyCheckinModal';
import { hapticSelect } from '../utils/haptics';
import { WEEKLY_FORM_POSES, FORM_PHOTO_GUIDE_NOTE } from '../constants/formPoses';
import { SleepLogEntry, computeSleepStrengthCorrelation, computeSleepSummary, loadSleepLogs } from '../utils/sleepTracker';
import {
  Trophy,

  Flame,
  Calendar,
  TrendingUp,
  Award,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
  Target,
  Ruler,
  Camera,
  Plus,
  ArrowLeftRight,
  X,
} from 'lucide-react-native';

import { createAnalyticsStyles } from './analytics/styles';
import { WeeklyEmptyBanner } from './analytics/WeeklyEmptyBanner';
import { AnimatedPressableCard } from '../components/AnimatedPressableCard';
import { SlidingSegmentBar } from '../components/MotionPrimitives';
import { MeasKey, MEAS_FIELDS, formatStarterLoad } from './analytics/helpers';
import { useAnalyticsCharts } from './analytics/useAnalyticsMetrics';
import { SleepReadinessCard } from './analytics/SleepReadinessCard';
import { BodyTabSection } from './analytics/BodyTabSection';
interface Props {
  activeProfile: UserProfile;
  programs: ProgramTemplate[];
  sessions: WorkoutSessionLog[];
  onDeleteSession: (sessionId: string) => void;
  onUpdatePrograms: (programs: ProgramTemplate[]) => void;
  onUpdateProfile: (profile: UserProfile) => void; onStartWorkout?: () => void;
}

export const AnalyticsScreen: React.FC<Props> = React.memo(({
  activeProfile,
  programs,
  sessions,
  onDeleteSession,
  onUpdatePrograms,
  onUpdateProfile, onStartWorkout,
}) => {
  const styles = useThemeStyles(createAnalyticsStyles);
  const profileSessions = useMemo(() => sessions
    .filter((s) => s.profileId === activeProfile.id)
    .sort(
      (a, b) =>
        new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime()
    ), [sessions, activeProfile.id]);

  const chronologicalSessions = useMemo(() => [...profileSessions].reverse(), [profileSessions]);

  const totalWorkouts = profileSessions.length;
  const totalVolumeAllTime = useMemo(() => profileSessions.reduce(
    (acc, s) => acc + (s.totalVolume || 0),
    0
  ), [profileSessions]);

  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id || '');
  const [showWeeklyCheckin, setShowWeeklyCheckin] = useState(false);
  const [analyticsTab, setAnalyticsTab] = useState<'progress' | 'body' | 'recovery'>('progress');
  const nutritionTargets = useMemo(
    () =>
      calculateNutritionTargets(
        activeProfile.weight,
        activeProfile.height,
        activeProfile.age,
        activeProfile.goal,
        programs[0],
        activeProfile.cardioEnabled !== false,
        activeProfile.gender || 'male'
      ),
    [activeProfile.weight, activeProfile.height, activeProfile.age, activeProfile.goal, activeProfile.cardioEnabled, activeProfile.gender, programs]
  );
  const personalProgram = useMemo(() => programs.find((program) => program.id === selectedProgramId) || programs[0], [programs, selectedProgramId]);
  const allExercisesList = useMemo(() => Array.from(new Set((personalProgram?.days || []).flatMap((day) => day.exercises.filter((exercise) => !exercise.isCardio).map((exercise) => exercise.name)))), [personalProgram]);

  const bestMap = useMemo(() => {
    const map: Record<string, { bestWorkWeight: number; bestSet: string; date: string }> = {};
    profileSessions.forEach((sess) => {
      sess.exercises.forEach((ex) => {
        if (ex.isCardio) return;
        ex.sets.forEach((st) => {
          if (!st.completed || st.status === 'W' || st.status === 'drop') return;
          const addedWeight = parseFloat(st.weight.replace(',', '.')) || 0;
          const w = addedWeight + (ex.usesBodyweight ? (ex.bodyWeightAtSession || 0) : 0);
          const r = parseFloat(st.reps.replace(',', '.')) || 0;
          if (w <= 0 || r <= 0) return;

          const current = map[ex.name];
          if (!current || w > current.bestWorkWeight) {
            map[ex.name] = {
              bestWorkWeight: w,
              bestSet: `${w} кг × ${r}`,
              date: localIsoDate(new Date(sess.finishedAt)),
            };
          }
        });
      });
    });
    return map;
  }, [profileSessions]);

  const [selectedExForChart, setSelectedExForChart] = useState<string>(allExercisesList[0] || '');
  const [muscleRange, setMuscleRange] = useState<7 | 30>(7);
  const [starterExpanded, setStarterExpanded] = useState(false);
  const [editingStarterKey, setEditingStarterKey] = useState<string | null>(null);
  const [starterWeightDraft, setStarterWeightDraft] = useState('');
  const [starterRepsDraft, setStarterRepsDraft] = useState('');

  useEffect(() => {
    if (programs.length && !programs.some((program) => program.id === selectedProgramId)) setSelectedProgramId(programs[0].id);
  }, [programs, selectedProgramId]);

  useEffect(() => {
    if (!allExercisesList.includes(selectedExForChart)) setSelectedExForChart(allExercisesList[0] || '');
  }, [selectedProgramId, programs, allExercisesList, selectedExForChart]);
  const [confirmSession, setConfirmSession] = useState<WorkoutSessionLog | null>(null);
  const [exChartMode, setExChartMode] = useState<'weight' | '1rm'>('weight');
  const [aiWeeklyReview, setAiWeeklyReview] = useState<string | null>(null);
  const [isLoadingWeeklyReview, setIsLoadingWeeklyReview] = useState(false);
  const reviewAbortRef = useRef<AbortController | null>(null);

  const {
    displayWorkWeightChartData,
    bodyWeightChartData,
    weekStartIso,
    todayIso,
    weeklySetsByMuscle,
    bestRecords,
    thisWeekSessions,
    thisWeekVolume,
    thisWeekWorkingSets,
    curWeight,
    starterExercises,
    beginStarterEdit,
    saveStarterEdit,
    adherenceWeeks,
  } = useAnalyticsCharts({
    activeProfile,
    programs,
    onUpdatePrograms,
    chronologicalSessions,
    profileSessions,
    personalProgram,
    allExercisesList,
    bestMap,
    selectedExForChart,
    exChartMode,
    muscleRange,
    setStarterExpanded,
    setEditingStarterKey,
    starterWeightDraft,
    setStarterWeightDraft,
    starterRepsDraft,
    setStarterRepsDraft,
  });

  const handleGenerateAiWeeklyReview = async () => {
    if (isLoadingWeeklyReview) { reviewAbortRef.current?.abort(); return; }
    const key = await loadGeminiApiKey();
    if (!key.trim()) {
      setAiWeeklyReview('Добавь бесплатный Gemini API-ключ в «Питание → Нутрициолог → Настройки» для разбора недели.');
      return;
    }
    setIsLoadingWeeklyReview(true);
    try {
      const model = await loadGeminiModel();
      const targets = calculateNutritionTargets(
        activeProfile.weight,
        activeProfile.height,
        activeProfile.age,
        activeProfile.goal,
        personalProgram,
        activeProfile.cardioEnabled !== false,
        activeProfile.gender
      );
      const nutRep = buildSmartNutritionReport({
        foodLogs: activeProfile.foodLogs || [],
        waterLogs: activeProfile.waterLogs || {},
        targets,
        range: 7,
        profileName: activeProfile.name,
      });
      const summaryText = [
        `Профиль: ${activeProfile.weight} кг, рост ${activeProfile.height} см, цель: ${activeProfile.goal}.`,
        `Тренировки за 7 дней: ${thisWeekSessions.length} треш, рабочих подходов: ${thisWeekWorkingSets}, тоннаж: ${Math.round(thisWeekVolume)} кг.`,
        `Питание за 7 дней: заполнено ${nutRep.loggedDays}/7 дн., в норме ${nutRep.okDays}, недоел ${nutRep.underDays}, пропусков ${nutRep.unloggedDays}.`,
        `Средние КБЖУ (по записанным дням): ${nutRep.avgLogged.kcal} ккал (цель ${targets.kcal}), Б ${nutRep.avgLogged.protein}г (цель ${targets.protein}г), Ж ${nutRep.avgLogged.fats}г, У ${nutRep.avgLogged.carbs}г.`,
      ].join('\n');
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      reviewAbortRef.current = ctrl;
      const review = await askGeminiWeeklyReview({ apiKey: key, preferredModel: model, summaryText, signal: ctrl?.signal });
      setAiWeeklyReview(review);
    } catch (err: any) {
      setAiWeeklyReview(`Не удалось собрать разбор: ${err?.message || 'проверь ключ и интернет'}`);
    } finally {
      reviewAbortRef.current = null;
      setIsLoadingWeeklyReview(false);
    }
  };


  // --- Сон за 7 дней и корреляция с тоннажем ---
  const [sleepLogs, setSleepLogs] = useState<SleepLogEntry[]>([]);
  useEffect(() => {
    loadSleepLogs().then(setSleepLogs);
  }, [activeProfile.id, sessions.length]);
  const sleepSummary = useMemo(() => computeSleepSummary(sleepLogs, 0), [sleepLogs]);
  // --- Офлайн-итог недели простыми словами + 1 главная рекомендация ---
  const offlineWeeklyVerdict = useMemo(() => {
    const targetDays = personalProgram?.days.length || 3;
    const doneDays = thisWeekSessions.length;
    const avgSleep = sleepSummary.avg7dHours;
    const recentFood = (activeProfile.foodLogs || []).filter((e) => String(e.date || '').slice(0, 10) >= weekStartIso);
    const foodDays = new Set(recentFood.map((e) => String(e.date || '').slice(0, 10))).size;
    const avgKcal = foodDays > 0 ? Math.round(recentFood.reduce((a, e) => a + (e.kcal || 0), 0) / foodDays) : 0;
    const avgProt = foodDays > 0 ? Math.round(recentFood.reduce((a, e) => a + (e.protein || 0), 0) / foodDays) : 0;
    const targetProt = Math.round((activeProfile.weight || 72) * 1.8);

    const summaryParts: string[] = [
      doneDays > 0
        ? `За неделю сделано ${doneDays} из ${targetDays} тренировок (${thisWeekWorkingSets} рабочих подходов)`
        : `На этой неделе тренировок пока не было (план — ${targetDays})`,
    ];
    if (avgSleep !== null) summaryParts.push(`средний сон ${avgSleep} ч`);
    if (avgKcal > 0) summaryParts.push(`питание ~${avgKcal} ккал (белок ${avgProt} г)`);

    let recommendation = 'Хороший темп — сохраняй текущий график и шаг прогрессии на следующей тренировке.';
    if (avgSleep !== null && avgSleep < 6.5) {
      recommendation = 'Главный приоритет: добери сон до 7.5+ ч — при недосыпе падают веса и восстановление.';
    } else if (doneDays === 0) {
      recommendation = 'Главный приоритет: выйди на первую тренировку недели, даже если начнёшь с умеренных весов.';
    } else if (avgProt > 0 && avgProt < targetProt * 0.8) {
      recommendation = `Главный приоритет: добирай белок (сейчас ~${avgProt} г/д, ориентир ~${targetProt} г/д для роста мышц).`;
    } else if (doneDays < targetDays) {
      recommendation = `Главный приоритет: закрой оставшиеся ${targetDays - doneDays} трен. на неделе, чтобы удержать прогресс.`;
    }

    return {
      summary: `${summaryParts.join(', ')}.`,
      recommendation,
    };
  }, [personalProgram, thisWeekSessions.length, thisWeekWorkingSets, sleepSummary.avg7dHours, activeProfile.weight, activeProfile.foodLogs, weekStartIso]);

  const sleepCorr = useMemo(
    () => computeSleepStrengthCorrelation(sleepLogs, sessions, activeProfile.id),
    [sleepLogs, sessions, activeProfile.id]
  );

  // --- Замеры тела (Обхваты) ---
  const sortedMeasurements = useMemo(
    () =>
      (activeProfile.measurementsHistory || [])
        .map((m, idx) => ({ m, idx }))
        .sort((a, b) => b.m.date.localeCompare(a.m.date)),
    [activeProfile.measurementsHistory]
  );
  const latestMeas = sortedMeasurements[0]?.m;
  const prevMeas = sortedMeasurements[1]?.m;
  const [editingMeasKey, setEditingMeasKey] = useState<MeasKey | null>(null);
  const [editingMeasVal, setEditingMeasVal] = useState('');
  const [showMeasHistory, setShowMeasHistory] = useState(false);
  const [showFormForecast, setShowFormForecast] = useState(false);
  const [showFormCheck, setShowFormCheck] = useState(false);
  const [confirmDeleteMeas, setConfirmDeleteMeas] = useState<{ index: number; date: string } | null>(null);

  const handleOpenMeasTile = (key: MeasKey) => {
    playUiFeedbackSound('tap');
    setEditingMeasKey(key);
    const cur = latestMeas?.[key];
    setEditingMeasVal(typeof cur === 'number' ? String(cur) : '');
  };

  const handleSaveSingleMeasurement = () => {
    if (!editingMeasKey) return;
    const parsed = parseFloat(editingMeasVal.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 250) return;
    playUiFeedbackSound('finishSet');
    const today = localIsoDate(new Date());
    const prevList = activeProfile.measurementsHistory || [];
    const todayIndex = prevList.findIndex((item) => item.date === today);
    const nextList = [...prevList];
    if (todayIndex >= 0) {
      nextList[todayIndex] = { ...nextList[todayIndex], [editingMeasKey]: parsed };
    } else {
      nextList.push({
        ...(latestMeas || {}),
        date: today,
        [editingMeasKey]: parsed,
      });
    }
    onUpdateProfile({ ...activeProfile, measurementsHistory: nextList });
    setEditingMeasKey(null);
    setEditingMeasVal('');
  };

  // --- Еженедельные фотоотчёты формы (сгруппированы по датам) ---
  const [selectedUploadPoseId, setSelectedUploadPoseId] = useState<string>(WEEKLY_FORM_POSES[0].id);
  const [showPhotoCompare, setShowPhotoCompare] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<ProgressPhotoEntry | null>(null);
  const lastPreviewPhotoRef = useRef<ProgressPhotoEntry | null>(null);
  if (previewPhoto) lastPreviewPhotoRef.current = previewPhoto;
  const photoPreviewAnim = useSheetAnimation(!!previewPhoto, { scaleFrom: 0.94, slideOffset: 10 });
  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState<string | null>(null);
  const [collapsedPhotoDates, setCollapsedPhotoDates] = useState<Record<string, boolean>>({});

  const groupedPhotosByDate = useMemo(() => {
    const groups: Record<string, ProgressPhotoEntry[]> = {};
    (activeProfile.progressPhotos || []).forEach((ph) => {
      const dateKey = (ph.date || localIsoDate(new Date())).slice(0, 10);
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(ph);
    });
    return Object.entries(groups)
      .sort(([dA], [dB]) => dB.localeCompare(dA))
      .map(([date, photos]) => {
        const uniquePoseIds = new Set(photos.map((p) => p.poseId).filter(Boolean));
        return {
          date,
          displayDate: date.split('-').reverse().join('.'),
          weight: photos[0]?.weight ?? activeProfile.weight,
          photos,
          poseCount: uniquePoseIds.size,
        };
      });
  }, [activeProfile.progressPhotos, activeProfile.weight]);

  const handleUploadFormPhoto = async () => {
    const poseObj = WEEKLY_FORM_POSES.find((p) => p.id === selectedUploadPoseId) || WEEKLY_FORM_POSES[0];
    const appendPhoto = (dataUri: string) => {
      const newPhoto: ProgressPhotoEntry = {
        id: 'ph_' + Date.now(),
        date: localIsoDate(new Date()),
        weight: activeProfile.weight,
        note: poseObj.label,
        poseId: poseObj.id,
        poseLabel: poseObj.label,
        dataUri,
      };
      onUpdateProfile({
        ...activeProfile,
        progressPhotos: [newPhoto, ...(activeProfile.progressPhotos || [])],
      });
      playUiFeedbackSound('finishSet');
      const curIdx = WEEKLY_FORM_POSES.findIndex((p) => p.id === poseObj.id);
      if (curIdx >= 0 && curIdx + 1 < WEEKLY_FORM_POSES.length) {
        setSelectedUploadPoseId(WEEKLY_FORM_POSES[curIdx + 1].id);
      }
    };

    if (Platform.OS !== 'web') {
      try {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return;
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: (ImagePicker as any).MediaType?.Images ? ['images'] : (ImagePicker as any).MediaTypeOptions?.Images,
          quality: 0.72,
          base64: true,
        });
        if (!res.canceled && res.assets?.[0]) {
          const asset = res.assets[0];
          const dataUri = asset.base64
            ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
            : asset.uri;
          appendPhoto(dataUri);
        }
      } catch {}
      return;
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            appendPhoto(reader.result);
          }
        };
        reader.readAsDataURL(file);
      };
      input.click();
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

      <SlidingSegmentBar
        items={[
          { id: 'progress' as const, label: 'Прогресс', flex: 1 },
          { id: 'body' as const, label: 'Тело', flex: 0.72 },
          { id: 'recovery' as const, label: 'Восстановление', flex: 1.35 },
        ]}
        activeId={analyticsTab}
        onSelect={(tabId) => {
          playUiFeedbackSound('tap');
          setAnalyticsTab(tabId);
        }}
        containerStyle={styles.analyticsTabBar}
        pillStyle={styles.analyticsTabBtnActive}
        btnStyle={styles.analyticsTabBtn}
        textStyle={styles.analyticsTabText}
        activeTextStyle={styles.analyticsTabTextActive}
      />

      {analyticsTab === 'recovery' && (
      <View style={styles.aiReviewCard}>
        <View style={styles.aiReviewTop}>
          <View style={styles.aiReviewIcon}>
            <Calendar size={15} color={COLORS.neon} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.aiReviewTitle}>Разбор недели</Text>
            <Text style={styles.aiReviewSub}>Тренировки, КБЖУ, сон и динамика веса</Text>
          </View>
          <TouchableOpacity
            style={[styles.aiReviewBtn, { backgroundColor: COLORS.bgElevated, marginRight: 6 }]}
            onPress={() => { hapticSelect(); setShowWeeklyCheckin(true); }}
            hitSlop={HIT_SLOP_SM}
            activeOpacity={0.82}
            accessibilityRole="button"
          >
            <Text style={[styles.aiReviewBtnText, { color: COLORS.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Итоги</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.aiReviewBtn}
            onPress={handleGenerateAiWeeklyReview}

            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={isLoadingWeeklyReview ? 'Остановить анализ недели' : 'Проанализировать неделю'}
            accessibilityState={{ busy: isLoadingWeeklyReview }}
          >
            {isLoadingWeeklyReview ? (
              <ActivityIndicator size="small" color={COLORS.onAccent} />
            ) : (
              <Text style={styles.aiReviewBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{aiWeeklyReview ? 'Обновить' : 'Анализ'}</Text>
            )}
          </TouchableOpacity>
        </View>
        {aiWeeklyReview ? <Text style={styles.aiReviewBody}>{aiWeeklyReview}</Text> : null}
      </View>
      )}

      {analyticsTab === 'progress' && (
      <>
      <Text style={styles.sectionTitle}>
        Статистика
      </Text>

      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: COLORS.textPrimary }]} numberOfLines={1}>{totalWorkouts}</Text>
          <View style={styles.kpiLabelRow}>
            <Flame size={11} color={COLORS.neon} />
            <Text style={styles.kpiLabel} numberOfLines={1}>{totalWorkouts % 10 === 1 && totalWorkouts % 100 !== 11 ? 'Сессия' : totalWorkouts % 10 >= 2 && totalWorkouts % 10 <= 4 && (totalWorkouts % 100 < 10 || totalWorkouts % 100 >= 20) ? 'Сессии' : 'Сессий'}</Text>
          </View>
        </View>

        <View style={styles.weeklyDivider} />

        <View style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: COLORS.cyan }]} numberOfLines={1}>
            {Math.round(totalVolumeAllTime).toLocaleString('ru-RU')}<Text style={styles.kpiUnit}> кг</Text>
          </Text>
          <View style={styles.kpiLabelRow}>
            <TrendingUp size={11} color={COLORS.cyan} />
            <Text style={styles.kpiLabel} numberOfLines={1}>Общий объём</Text>
          </View>
        </View>

        <View style={styles.weeklyDivider} />

        <View style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: COLORS.gold }]} numberOfLines={1}>
            {curWeight}<Text style={styles.kpiUnit}> кг</Text>
          </Text>
          <View style={styles.kpiLabelRow}>
            <Award size={11} color={COLORS.gold} />
            <Text style={styles.kpiLabel} numberOfLines={1}>Вес тела</Text>
          </View>
        </View>
      </View>

      <View style={styles.weeklySummaryCard}>
        {thisWeekSessions.length === 0 ? (
          <WeeklyEmptyBanner weekRangeLabel={`${weekStartIso.slice(8, 10)}.${weekStartIso.slice(5, 7)} – ${todayIso.slice(8, 10)}.${todayIso.slice(5, 7)}`} onStartWorkout={onStartWorkout} />
        ) : (
          <>
            <View style={styles.weeklySummaryHeader}>
              <Text style={styles.weeklySummaryTitle}>Текущая неделя</Text>
              <View style={styles.weeklyDatePill}>
                <Text style={styles.weeklySummaryDates}>
                  {weekStartIso.slice(8, 10)}.{weekStartIso.slice(5, 7)} – {todayIso.slice(8, 10)}.{todayIso.slice(5, 7)}
                </Text>
              </View>
            </View>
            <View style={styles.weeklySummaryGrid}>
              <View style={styles.weeklySummaryCell}>
                <Text style={styles.weeklySummaryValue}>{thisWeekSessions.length}</Text>
                <Text style={styles.weeklySummaryLabel}>Тренировок</Text>
              </View>
              <View style={styles.weeklyDivider} />
              <View style={styles.weeklySummaryCell}>
                <Text style={styles.weeklySummaryValue}>{thisWeekWorkingSets}</Text>
                <Text style={styles.weeklySummaryLabel}>Рабочих сетов</Text>
              </View>
              <View style={styles.weeklyDivider} />
              <View style={styles.weeklySummaryCell}>
                <Text style={[styles.weeklySummaryValue, { color: COLORS.neon }]}>
                  {Math.round(thisWeekVolume).toLocaleString('ru-RU')} <Text style={styles.weeklyUnit}>кг</Text>
                </Text>
                <Text style={styles.weeklySummaryLabel}>Тоннаж</Text>
              </View>
            </View>
          </>
        )}
        {thisWeekSessions.length > 0 && (
          <View style={[styles.weeklyPlainBox, { borderLeftColor: sleepSummary.avg7dHours !== null && sleepSummary.avg7dHours < 6.5 ? '#F59E0B' : COLORS.neon }]}>
            <Text style={styles.weeklyPlainSummary}>{offlineWeeklyVerdict.summary}</Text>
            <Text style={styles.weeklyPlainRec}>{offlineWeeklyVerdict.recommendation}</Text>
          </View>
        )}
      </View>

      <RevealBlock index={1} deferMs={28}>
        <MuscleAnatomyGraphic
          weeklySetsByMuscle={weeklySetsByMuscle}
          rangeDays={muscleRange}
          onRangeChange={setMuscleRange}
        />
      </RevealBlock>

      </>
      )}

      {analyticsTab === 'body' && (
      <>
      <RevealBlock index={1} deferMs={28}>
        <SvgLineChart
          title="Динамика веса тела"
          unit="кг"
          data={bodyWeightChartData}
          accentColor={COLORS.gold}
        />
      </RevealBlock>

      <View style={styles.bodyMacroSummaryCard}>
        <View style={styles.weeklySummaryHeader}>
          <Text style={styles.weeklySummaryTitle}>Дневной ориентир КБЖУ</Text>
          <View style={styles.weeklyDatePill}>
            <Text style={styles.weeklySummaryDates}>{curWeight} кг</Text>
          </View>
        </View>
        <View style={styles.weeklySummaryGrid}>
          <View style={styles.weeklySummaryCell}>
            <Text style={[styles.weeklySummaryValue, { color: COLORS.neon }]}>
              {nutritionTargets.kcal + (activeProfile.calorieOffset || 0)}
            </Text>
            <Text style={styles.weeklySummaryLabel}>ккал</Text>
          </View>
          <View style={styles.weeklyDivider} />
          <View style={styles.weeklySummaryCell}>
            <Text style={styles.weeklySummaryValue}>{nutritionTargets.protein} г</Text>
            <Text style={styles.weeklySummaryLabel}>Белок</Text>
          </View>
          <View style={styles.weeklyDivider} />
          <View style={styles.weeklySummaryCell}>
            <Text style={styles.weeklySummaryValue}>{nutritionTargets.fats} / {nutritionTargets.carbs}</Text>
            <Text style={styles.weeklySummaryLabel}>Ж / У, г</Text>
          </View>
        </View>
      </View>
      </>
      )}

      {analyticsTab === 'progress' && (
      <>

      {programs.length > 1 && (
        <View style={styles.programFilterCard}>
          <Text style={styles.subHeader}>Программа для графиков и рекордов</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} showsVerticalScrollIndicator={false}>
            {programs.map((program) => (
              <TouchableOpacity
                key={program.id}
                style={[styles.exChip, selectedProgramId === program.id && styles.exChipActive]}
                onPress={() => { playUiFeedbackSound('tap'); setSelectedProgramId(program.id); }}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedProgramId === program.id }}
              >
                <Text style={[styles.exChipText, selectedProgramId === program.id && styles.exChipTextActive]} numberOfLines={1} ellipsizeMode="tail">
                  {program.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {allExercisesList.length > 0 && (
        <View style={styles.chartSelectorCard}>
          <View style={styles.chartHeaderRow}>
            <Text style={styles.subHeader}>{exChartMode === '1rm' ? 'График силы (1RM)' : 'График рабочего веса'}</Text>
            <View style={styles.chartModeSwitch}>
              <TouchableOpacity
                style={[styles.chartModeBtn, exChartMode === 'weight' && styles.chartModeBtnActive]}
                onPress={() => setExChartMode('weight')}
                accessibilityRole="button"
                accessibilityState={{ selected: exChartMode === 'weight' }}
              >
                <Text style={[styles.chartModeText, exChartMode === 'weight' && styles.chartModeTextActive]}>Вес</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.chartModeBtn, exChartMode === '1rm' && styles.chartModeBtnActive]}
                onPress={() => setExChartMode('1rm')}
                accessibilityRole="button"
                accessibilityState={{ selected: exChartMode === '1rm' }}
              >
                <Text style={[styles.chartModeText, exChartMode === '1rm' && styles.chartModeTextActive]}>1RM</Text>
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} showsVerticalScrollIndicator={false}>
            {allExercisesList.map((exName) => (
              <TouchableOpacity
                key={exName}
                style={[
                  styles.exChip,
                  selectedExForChart === exName && styles.exChipActive,
                ]}
                onPress={() => { playUiFeedbackSound('tap'); setSelectedExForChart(exName); }}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedExForChart === exName }}
              >
                <Text
                  style={[
                    styles.exChipText,
                    selectedExForChart === exName && styles.exChipTextActive,
                  ]}
                 numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                  {exName}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <SvgLineChart
            title={selectedExForChart}
            unit="кг"
            data={displayWorkWeightChartData}
            accentColor={COLORS.neon}
          />
        </View>
      )}

      <View style={[styles.blockCard, { borderColor: 'rgba(245, 158, 11, 0.24)' }]}>
        <View style={styles.blockHeader}>
          <View style={[styles.blockIconBadge, { backgroundColor: 'rgba(245, 158, 11, 0.15)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(245, 158, 11, 0.32)' }]}>
            <Trophy size={13} color="#F59E0B" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.blockTitle} numberOfLines={1}>Лучшие рабочие веса</Text>
            <Text style={styles.blockSub} numberOfLines={1}>{personalProgram?.name || 'Программа'}</Text>
          </View>
        </View>

        {bestRecords.length === 0 ? (
          <View style={styles.emptyInsetBox}>
            <Text style={styles.emptyText}>
              Заверши первую тренировку — здесь появятся рекорды рабочих весов.
            </Text>
          </View>
        ) : (
          bestRecords.map(([exName, info]) => (
            <View key={exName} style={styles.prRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.prExercise}>{exName}</Text>
                <Text style={styles.prMeta}>Лучший сет: {info.bestSet} • {info.date.split('-').reverse().join('.')}</Text>
              </View>
              <View style={styles.prBadge}>
                <Text style={styles.prValue}>{info.bestWorkWeight} кг</Text>
                <Text style={styles.prSub}>Макс</Text>
              </View>
            </View>
          ))
        )}
      </View>

      </>
      )}

      {analyticsTab === 'recovery' && (
      <>
      <View style={styles.blockCard}>
        <View style={styles.blockHeader}>
          <View style={[styles.blockIconBadge, { backgroundColor: COLORS.neonDim }]}>
            <Target size={13} color={COLORS.neon} />
          </View>
          <Text style={styles.blockTitle}>Регулярность за 4 недели</Text>
        </View>
        <View style={styles.adherenceBox}>
          {adherenceWeeks.map((week, idx) => {
            const shortStart = `${week.start.slice(8, 10)}.${week.start.slice(5, 7)}`;
            const isCurrent = idx === adherenceWeeks.length - 1;
            return (
              <View key={week.start} style={styles.adherenceRow}>
                <Text style={[styles.adherenceDate, isCurrent && { color: COLORS.textPrimary }]} numberOfLines={1}>
                  с {shortStart}
                </Text>
                <View style={styles.adherenceTrack}>
                  <View style={[styles.adherenceFill, { width: `${week.percent}%` }]} />
                </View>
                <View style={[styles.adherencePill, week.actual >= week.target && week.target > 0 && styles.adherencePillDone]}>
                  <Text style={[styles.adherenceScore, week.actual >= week.target && week.target > 0 && { color: COLORS.success }]}>
                    {week.actual}/{week.target}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <SleepReadinessCard
        sleepSummary={sleepSummary}
        sleepCorr={sleepCorr}
        styles={styles}
      />

      </>
      )}

      {analyticsTab === 'progress' && (
        <FormBannersSection
          styles={styles}
          onOpenFormCheck={() => setShowFormCheck(true)}
          onOpenFormForecast={() => setShowFormForecast(true)}
        />
      )}

      {analyticsTab === 'body' && (
        <BodyTabSection
          activeProfile={activeProfile}
          styles={styles}
          latestMeas={latestMeas}
          prevMeas={prevMeas}
          sortedMeasurements={sortedMeasurements}
          editingMeasKey={editingMeasKey}
          editingMeasVal={editingMeasVal}
          setEditingMeasKey={setEditingMeasKey}
          setEditingMeasVal={setEditingMeasVal}
          handleOpenMeasTile={handleOpenMeasTile}
          handleSaveSingleMeasurement={handleSaveSingleMeasurement}
          showMeasHistory={showMeasHistory}
          setShowMeasHistory={setShowMeasHistory}
          setConfirmDeleteMeas={setConfirmDeleteMeas}
          selectedUploadPoseId={selectedUploadPoseId}
          setSelectedUploadPoseId={setSelectedUploadPoseId}
          handleUploadFormPhoto={handleUploadFormPhoto}
          setShowPhotoCompare={setShowPhotoCompare}
          groupedPhotosByDate={groupedPhotosByDate}
          collapsedPhotoDates={collapsedPhotoDates}
          setCollapsedPhotoDates={setCollapsedPhotoDates}
          setPreviewPhoto={setPreviewPhoto}
          setConfirmDeletePhotoId={setConfirmDeletePhotoId}
        />
      )}

      {analyticsTab === 'progress' && (
      <View style={styles.blockCard}>
        <View style={styles.blockHeader}>
          <View style={[styles.blockIconBadge, { backgroundColor: COLORS.neonDim }]}>
            <Calendar size={13} color={COLORS.cyan} />
          </View>
          <Text style={styles.blockTitle}>Архив тренировок</Text>
        </View>

        {profileSessions.length === 0 ? (
          <View style={styles.emptyInsetBox}>
            <Text style={styles.emptyText}>История тренировок пока пуста.</Text>
          </View>
        ) : (
          profileSessions.slice(0, 15).map((sess) => {
            const dStr = localIsoDate(new Date(sess.finishedAt));
            return (
              <View key={sess.id} style={styles.historyCard}>
                <View style={styles.historyTop}>
                  <Text style={styles.historyTitle}>{sess.dayTitle}</Text>
                  <View style={styles.historyRightActions}>
                    <Text style={styles.historyDate}>{dStr.split('-').reverse().join('.')}</Text>
                    <TouchableOpacity
                      style={styles.deleteSessionBtn}
                      onPress={() => setConfirmSession(sess)}
                      hitSlop={HIT_SLOP_SM}
                      accessibilityRole="button"
                      accessibilityLabel={`Удалить тренировку: ${sess.dayTitle}`}
                    >
                      <Trash2 size={13} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.historyMeta}>
                  Длительность: {formatRestTime(sess.durationSeconds)}, тоннаж:{' '}
                  {Math.round(sess.totalVolume).toLocaleString('ru-RU')} кг
                </Text>
              </View>
            );
          })
        )}
      </View>

      )}

      <WeeklyCheckinModal
        visible={showWeeklyCheckin}
        onClose={() => setShowWeeklyCheckin(false)}
        activeProfile={activeProfile}
        profileSessions={profileSessions}
        thisWeekVolume={thisWeekVolume}
        weekStartIso={weekStartIso}
        sleepSummary={sleepSummary}
        onApplyPlan={(patch) => {
          if (patch.calorieOffsetDelta) {
            onUpdateProfile({
              ...activeProfile,
              calorieOffset: (activeProfile.calorieOffset || 0) + patch.calorieOffsetDelta,
            });
          }
        }}
      />

      <FormCheckModal
        visible={showFormCheck}
        onClose={() => setShowFormCheck(false)}
        profile={activeProfile}
      />

      <FormForecastModal
          visible={showFormForecast}
          onClose={() => setShowFormForecast(false)}
          profile={activeProfile}
          strengthSummary={
            profileSessions.length > 0
              ? profileSessions[0].exercises
                  .filter((e) => !e.isCardio)
                  .slice(0, 5)
                  .map((e) => {
                    const best = e.sets.find((s) => s.completed && s.weight);
                    return best ? `${e.name}: ${best.weight} кг × ${best.reps}` : null;
                  })
                  .filter(Boolean)
                  .join('; ')
              : undefined
          }
        />

      <ConfirmDialog
        visible={!!confirmSession}
        title="Удалить тренировку из архива?"
        message={confirmSession ? `Запись «${confirmSession.dayTitle}» (${localIsoDate(new Date(confirmSession.finishedAt))}) будет удалена из истории и расчётов прогрессии.` : ''}
        confirmLabel="Удалить"
        onCancel={() => setConfirmSession(null)}
        onConfirm={() => {
          if (confirmSession) onDeleteSession(confirmSession.id);
          setConfirmSession(null);
        }}
      />
      <ConfirmDialog
        visible={!!confirmDeleteMeas}
        title="Удалить замер тела?"
        message={confirmDeleteMeas ? `Все обхваты из записи ${confirmDeleteMeas.date.split('-').reverse().join('.')} будут удалены.` : ''}
        confirmLabel="Удалить"
        onCancel={() => setConfirmDeleteMeas(null)}
        onConfirm={() => {
          if (confirmDeleteMeas) {
            onUpdateProfile({
              ...activeProfile,
              measurementsHistory: (activeProfile.measurementsHistory || []).filter((_, i) => i !== confirmDeleteMeas.index),
            });
          }
          setConfirmDeleteMeas(null);
        }}
      />

      <ConfirmDialog
        visible={!!confirmDeletePhotoId}
        title="Удалить фото из отчёта?"
        message="Снимок будет удалён без возможности восстановления."
        confirmLabel="Удалить"
        onCancel={() => setConfirmDeletePhotoId(null)}
        onConfirm={() => {
          if (confirmDeletePhotoId) {
            onUpdateProfile({
              ...activeProfile,
              progressPhotos: (activeProfile.progressPhotos || []).filter((p) => p.id !== confirmDeletePhotoId),
            });
          }
          setConfirmDeletePhotoId(null);
        }}
      />

      <ProgressCompareModal
        visible={showPhotoCompare}
        photos={activeProfile.progressPhotos || []}
        measurementsHistory={activeProfile.measurementsHistory || []}
        onClose={() => setShowPhotoCompare(false)}
      />

      {photoPreviewAnim.mounted && (() => {
        const activePhoto = previewPhoto || lastPreviewPhotoRef.current;
        if (!activePhoto) return null;
        return (
      <Modal visible transparent animationType="none" onRequestClose={() => setPreviewPhoto(null)}>
        <Animated.View style={[styles.photoPreviewBackdrop, photoPreviewAnim.backdropStyle]}>
          <TouchableOpacity
            style={styles.photoPreviewClose}
            onPress={() => setPreviewPhoto(null)}
            accessibilityRole="button"
            accessibilityLabel="Закрыть фотографию"
          >
            <X size={20} color="#F2EEE6" />
          </TouchableOpacity>
          {activePhoto && (
            <>
              <FadeInImage source={{ uri: activePhoto.dataUri }} style={styles.photoPreviewFull} resizeMode="contain" />
              <View style={styles.photoPreviewCaption}>
                <Text style={styles.photoPreviewTitle}>{activePhoto.poseLabel || activePhoto.note}</Text>
                <Text style={styles.photoPreviewSub}>
                  {activePhoto.date.split('-').reverse().join('.')} — {activePhoto.weight} кг
                </Text>
              </View>
            </>
          )}
        </Animated.View>
      </Modal>
        );
      })()}
    </ScrollView>
  );
});
