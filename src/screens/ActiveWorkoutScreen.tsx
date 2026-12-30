import { UndoToast } from '../components/UndoToast';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Platform,
  AppState,
  ActivityIndicator,
  Animated,
  Modal,
  BackHandler,
  Pressable,
  Vibration,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { hapticSelect } from '../utils/haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import {
  ProgramTemplate,
  WorkoutDayTemplate,
  PerformedExercise,
  PerformedSet,
  SetStatus,
  WorkoutSessionLog,
  ActiveWorkoutDraft,
  UserProfile,
} from '../types';
import { COLORS, DEFAULT_PREFERENCES, FONTS, GLASS_SURFACE, HIT_SLOP_SM, getSheetContour, useThemeStyles } from '../constants/theme';
import { EXERCISE_SWAPS_CATALOG } from '../constants/defaultPrograms';
import {
  formatRestTime,
  getPreviousExerciseSets,
  getHistoricalBestWorkingWeight,
  getProgressionAdviceForExercise,
  estimateOneRepMax,
  getHistoricalBest1RM,
  getSmartRestSeconds,
  getExerciseRecentHistory3,
  getSmartDoubleProgressionHint,
  inferEquipmentStep,
  detectExercisePlateau,
  buildWarmupSets,
  inferMuscleGroup,
  playUiFeedbackSound,
} from '../utils/calculations';
import { calculateSessionVolume } from '../utils/analytics';
import { RestTimerOverlay, OtherProgramTimer } from '../components/RestTimerOverlay';
import { scheduleRestTimerNotification, cancelRestTimerNotification, subscribeRestTimerNotificationActions } from '../storage/notificationService';
import { getJointRiskForExercise, reorderBusyExercise } from '../utils/jointProtection';
import { getExerciseTechniqueGuide } from '../utils/exerciseTechniqueDb';
import { getDefaultDosageForExercise, getRankedExerciseSwaps } from '../utils/exerciseSwapHierarchy';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AnimatedPressableCard } from '../components/AnimatedPressableCard';
import { AnimatedProgressBar, useSheetAnimation } from '../components/ScreenReveal';

import { PlateCalculatorModal } from '../components/PlateCalculatorModal';
import { WorkoutVictoryModal } from '../components/WorkoutVictoryModal';
import { askGeminiExerciseProgressionAdvice, evaluateExerciseSwapWithGemini, loadGeminiApiKey, loadGeminiModel, prescribeExerciseDosageWithGemini } from '../utils/geminiNutrition';
import { MOTIVATIONAL_QUOTES } from '../constants/motivationalQuotes';
import {
  Check,
  Plus,
  Minus,
  Trophy,

  ChevronUp,
  ChevronDown,
  Clock,
  CheckCircle2,
  MoreHorizontal,
  Disc,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  Pin,
  Flame,
  AlertTriangle,
  ShieldAlert,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react-native';

import { createActiveWorkoutStyles } from './activeWorkout/styles';
import {
  RestTimerConfig, RestTimerHost,
} from './activeWorkout/RestTimerHost';
import { useWorkoutActions } from './activeWorkout/useWorkoutActions';
import { ActiveWorkoutBody } from './activeWorkout/ActiveWorkoutBody';
import { ExerciseMenuModals } from './activeWorkout/ExerciseMenuModals';
interface Props {
  program: ProgramTemplate;
  day: WorkoutDayTemplate;
  profile: UserProfile;
  pastSessions: WorkoutSessionLog[];
  initialDraft?: ActiveWorkoutDraft | null;
  onSaveDraft: (draft: ActiveWorkoutDraft | null) => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onFinishSession: (log: WorkoutSessionLog) => void;
  onCancelSession: () => void;
  activeDraftCount?: number;
  initialRestTimer?: OtherProgramTimer | null;
  otherRestTimers?: OtherProgramTimer[];
  onSyncRestTimer?: (timer: OtherProgramTimer | null) => void;
  onOpenProgramSwitcher?: () => void;
  onUpdateProgramExerciseName?: (
    programId: string,
    dayId: string,
    exerciseId: string,
    newName: string,
    dosage?: {
      targetSets?: number;
      targetReps?: string;
      restSeconds?: number;
      usesBodyweight?: boolean;
      weightLabel?: string;
    }
  ) => void;
  onSwitchToProgram?: (programId: string, dayId: string) => void;
}

export const ActiveWorkoutScreen: React.FC<Props> = ({
  program,
  day,
  profile,
  pastSessions,
  initialDraft,
  onSaveDraft,
  onUpdateProfile,
  onFinishSession,
  onCancelSession,
  activeDraftCount = 1,
  initialRestTimer = null,
  otherRestTimers = [],
  onSyncRestTimer,
  onOpenProgramSwitcher,
  onSwitchToProgram,
  onUpdateProgramExerciseName,
}) => {
  const styles = useThemeStyles(createActiveWorkoutStyles);
  const prefs = { ...DEFAULT_PREFERENCES, ...(profile.preferences || {}) };

  const [startedAt] = useState<string>(
    initialDraft?.startedAt || new Date().toISOString()
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    initialDraft?.elapsedSeconds || 0
  );

  // Таймер отдыха изолирован в RestTimerHost (0 лишних рендеров ActiveWorkoutScreen в секунду)
  const [restConfig, setRestConfig] = useState<RestTimerConfig | null>(() =>
    initialRestTimer
      ? {
          sessionId: 1,
          totalSeconds: initialRestTimer.totalSeconds,
          targetEndMs: initialRestTimer.targetEndMs,
          startedAtMs: initialRestTimer.startedAtMs,
        }
      : null
  );
  const restActive = !!restConfig;

  // Секундомер активного выполнения подхода ("Старт подхода" -> "Конец подхода")
  const [activeSetRunner, setActiveSetRunner] = useState<{
    exIdx: number;
    setIdx: number;
    startedAtMs: number;
  } | null>(null);

  const [plateCalcTarget, setPlateCalcTarget] = useState<{
    exIdx: number;
    setIdx: number;
    weight: number;
  } | null>(null);

  const [openToolsExIdx, setOpenToolsExIdx] = useState<number | null>(null);
  const lastToolsExIdxRef = useRef<number | null>(null);
  if (openToolsExIdx !== null) lastToolsExIdxRef.current = openToolsExIdx;
  const toolsSheetAnim = useSheetAnimation(openToolsExIdx !== null, { slideOffset: 28, onDismiss: () => setOpenToolsExIdx(null) });
  const [toolsSheetStep, setToolsSheetStep] = useState<'menu' | 'swap'>('menu');
  const [collapsedExIds, setCollapsedExIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    const src = initialDraft?.exercises || day.exercises || [];
    let firstExpandedSet = false;
    src.forEach((e: any) => {
      const key = e.exerciseId || e.id;
      if (!key) return;
      const isDone = Array.isArray(e.sets) && e.sets.length > 0 && e.sets.every((s: any) => s.completed);
      if (!firstExpandedSet && !isDone) {
        init[key] = false;
        firstExpandedSet = true;
      } else {
        init[key] = true;
      }
    });
    return init;
  });
  const [swapScopeByEx, setSwapScopeByEx] = useState<Record<string, 'today' | 'program'>>({});
  const [customSwapInputByEx, setCustomSwapInputByEx] = useState<Record<string, string>>({});
  const [selectedSetByEx, setSelectedSetByEx] = useState<Record<string, number>>({});

  const handleSetRir = (exIdx: number, setIdx: number, rirVal: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    setExercises((prev) =>
      prev.map((ex, eI) =>
        eI !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((st, sI) => (sI === setIdx ? { ...st, rir: rirVal } : st)),
            }
      )
    );
  };
  const [aiTipByEx, setAiTipByEx] = useState<Record<string, string>>({});
  const [aiLoadingEx, setAiLoadingEx] = useState<string | null>(null);
  const [swapModeByEx, setSwapModeByEx] = useState<Record<string, 'all' | 'remaining'>>({});
  const [swapAiEval, setSwapAiEval] = useState<{ exIdx: number; cand: string; text: string } | null>(null);
  const [swapAiBusyKey, setSwapAiBusyKey] = useState<string | null>(null);
  const [showVictoryModal, setShowVictoryModal] = useState(false);
  const victoryAnim = useSheetAnimation(showVictoryModal, { scaleFrom: 0.93, slideOffset: 16 });
  const [victoryQuoteIdx, setVictoryQuoteIdx] = useState(0);
  useEffect(() => {
    const unsub = subscribeRestTimerNotificationActions({
      onAdd15: () => {
        setRestConfig((prev) => {
          if (!prev) return prev;
          const now = Date.now();
          const curRem = Math.max(0, Math.ceil((prev.targetEndMs - now) / 1000));
          const nextRem = curRem + 15;
          const nextTotal = Math.max(15, prev.totalSeconds + 15);
          void scheduleRestTimerNotification(nextRem, lastRestLabelRef.current || day.title);
          return {
            ...prev,
            totalSeconds: nextTotal,
            targetEndMs: now + nextRem * 1000,
          };
        });
      },
      onStartNext: () => {
        setRestConfig(null);
        void cancelRestTimerNotification();
      },
    });
    return unsub;
  }, [day.title]);

  useEffect(() => () => { void cancelRestTimerNotification(); }, []);

  const elapsedRestRef = useRef(
    initialRestTimer ? Math.max(0, Math.floor((Date.now() - initialRestTimer.startedAtMs) / 1000)) : 0
  );
  const [editingNoteExIdx, setEditingNoteExIdx] = useState<number | null>(null);
  const [openTechExIds, setOpenTechExIds] = useState<Record<string, boolean>>({});
  const [busyNotice, setBusyNotice] = useState<{ title: string; sub: string } | null>(null);
  const [busyDeferredIds, setBusyDeferredIds] = useState<Record<string, boolean>>({});
  const busyToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMarkEquipmentBusy = (exIdx: number) => {
    const res = reorderBusyExercise(exercises, exIdx);
    if (!res) {
      setBusyNotice({
        title: 'Нет других незавершённых упражнений',
        sub: 'Это последнее оставшееся упражнение в тренировке.',
      });
    } else {
      playUiFeedbackSound('tap');
      const busyId = exercises[exIdx]?.exerciseId;
      setExercises(res.nextExercises);
      if (busyId) {
        setBusyDeferredIds((prev) => ({ ...prev, [busyId]: true }));
        setCollapsedExIds((prev) => ({ ...prev, [busyId]: true, [res.promotedId]: false }));
      }
      setBusyNotice({
        title: `Занят → сначала «${res.promotedName}»`,
        sub: res.reason,
      });
    }
    if (busyToastTimerRef.current) clearTimeout(busyToastTimerRef.current);
    busyToastTimerRef.current = setTimeout(() => setBusyNotice(null), 3600);
  };

  const handleApplyJointSafeSwap = (exIdx: number, safeName: string) => {
    playUiFeedbackSound('tap');
    setExercises((prev) =>
      prev.map((item, idx) => (idx === exIdx ? { ...item, name: safeName } : item))
    );
    setBusyNotice({
      title: `Безопасная замена: ${safeName}`,
      sub: 'Нагрузка снята с проблемного сустава.',
    });
    if (busyToastTimerRef.current) clearTimeout(busyToastTimerRef.current);
    busyToastTimerRef.current = setTimeout(() => setBusyNotice(null), 3200);
  };
  const [noteDraftText, setNoteDraftText] = useState<string>('');
  const [pendingConfirm, setPendingConfirm] = useState<{ title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void } | null>(null);

  const [exercises, setExercises] = useState<PerformedExercise[]>(() => {
    if (initialDraft && initialDraft.exercises.length > 0) {
      return initialDraft.exercises;
    }
    return day.exercises.map((ex) => {
      const prevList = getPreviousExerciseSets(pastSessions, profile.id, ex.name, ex.id);
      const advice = prefs.showProgressionHints
        ? getProgressionAdviceForExercise(pastSessions, profile.id, ex.name, ex.id, ex.targetReps, ex.weightLabel || '', ex.targetSets, !!ex.usesBodyweight)
        : null;

      const sets: PerformedSet[] = Array.from(
        { length: ex.targetSets },
        (_, i) => {
          const prev = prevList[i] || prevList[prevList.length - 1];
          const defaultWeight = ex.isCardio
            ? '11'
            : advice?.suggestedWeight || prev?.weight || ex.defaultWeight || '';
          const defaultReps = ex.isCardio ? '20' : prev?.reps || ex.defaultReps || '';
          return {
            id: `${ex.id}_s_${i + 1}`,
            setNumber: i + 1,
            status: 'normal',
            weight: defaultWeight,
            reps: defaultReps,
            rir: 1,
            completed: false,
            prevWeight: prev?.weight,
            prevReps: prev?.reps,
          };
        }
      );

      return {
        exerciseId: ex.id,
        name: ex.name,
        muscleGroup: inferMuscleGroup(ex.name, ex.muscleGroup),
        targetReps: ex.targetReps,
        restSeconds: ex.restSeconds,
        supersetGroup: ex.supersetGroup,
        isCardio: ex.isCardio,
        usesBodyweight: ex.usesBodyweight,
        bodyWeightAtSession: ex.usesBodyweight ? profile.weight : undefined,
        weightLabel: ex.weightLabel,
        note: profile.pinnedExerciseNotes?.[ex.name] || ex.notes || '',
        sets,
      };
    });
  });

  // Отключаем тяжёлый LayoutAnimation для мгновенного отклика на слабых устройствах
  const animate = () => {};

  const sessionMountMsRef = useRef<number>(Date.now());
  const getCurrentElapsedSeconds = () => elapsedSeconds + Math.max(0, Math.floor((Date.now() - sessionMountMsRef.current) / 1000));
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Android hardware Back gesture/button protection during active workout
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pendingConfirm) {
        setPendingConfirm(null);
        return true;
      }
      if (plateCalcTarget) {
        setPlateCalcTarget(null);
        return true;
      }
      if (openToolsExIdx !== null) {
        setOpenToolsExIdx(null);
        return true;
      }
      if (showVictoryModal) {
        setShowVictoryModal(false);
        return true;
      }
      setPendingConfirm({
        title: 'Выйти из тренировки?',
        message: 'Текущая сессия и её незавершённый прогресс будут сброшены.',
        confirmLabel: 'Выйти',
        onConfirm: () => {
          if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
          onSaveDraft(null);
          onCancelSession();
          setPendingConfirm(null);
        },
      });
      return true;
    });
    return () => sub.remove();
  }, [pendingConfirm, plateCalcTarget, openToolsExIdx, showVictoryModal, onSaveDraft, onCancelSession]);

  // Отложенное сохранение черновика (450 мс debounce) — исключает лаги при вводе веса/повторений
  useEffect(() => {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      onSaveDraft({
        profileId: profile.id,
        programId: program.id,
        dayId: day.id,
        dayTitle: day.title,
        startedAt,
        elapsedSeconds: getCurrentElapsedSeconds(),
        exercises,
      });
    }, 450);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [exercises, profile.id, program.id, day.id, day.title, startedAt]);


  // Не гасить экран во время активной тренировки (только пока приложение открыто на экране)
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const tag = 'moya-active-workout';
    void activateKeepAwakeAsync(tag).catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void activateKeepAwakeAsync(tag).catch(() => {});
      } else {
        try { deactivateKeepAwake(tag); } catch {}
      }
    });
    return () => {
      sub.remove();
      try { deactivateKeepAwake(tag); } catch {}
    };
  }, []);

  // Секундомер подхода изолирован в LiveSetTimerText (0 лишних рендеров экрана)

  useEffect(() => {
    return () => {
      if (busyToastTimerRef.current) clearTimeout(busyToastTimerRef.current);
    };
  }, []);


  const historyStatsByEx = useMemo(() => {
    const map: Record<string, {
      advice: ReturnType<typeof getProgressionAdviceForExercise>;
      plateau: string | null;
      bestWeight: number;
      best1RM: number;
      prevSets: ReturnType<typeof getPreviousExerciseSets>;
    }> = {};
    exercises.forEach((ex) => {
      const key = ex.exerciseId || ex.name;
      if (map[key]) return;
      const progSets = ex.sets.filter((s) => s.status !== 'W' && s.status !== 'drop').length;
      const jointRisk = !ex.isCardio ? getJointRiskForExercise(ex.name, profile.jointFlags) : null;
      const rawAdvice = prefs.showProgressionHints && !ex.isCardio
        ? getProgressionAdviceForExercise(pastSessions, profile.id, ex.name, ex.exerciseId, ex.targetReps, ex.weightLabel || '', progSets, !!ex.usesBodyweight)
        : null;
      // Безопасность: при активном флаге боли сустава никогда не предлагаем повышать вес
      const safeAdvice =
        jointRisk && rawAdvice?.isWeightUp
          ? {
              ...rawAdvice,
              isWeightUp: false,
              nextWeight: undefined,
              text: `Щадящий режим (${jointRisk.jointLabel}): не повышай вес при дискомфорте — оставь текущий или выбери замену.`,
            }
          : rawAdvice;
      map[key] = {
        advice: safeAdvice,
        plateau: prefs.showPlateauWarnings && !ex.isCardio
          ? detectExercisePlateau(pastSessions, profile.id, ex.name, ex.exerciseId)
          : null,
        bestWeight: getHistoricalBestWorkingWeight(pastSessions, profile.id, ex.name, ex.exerciseId),
        best1RM: getHistoricalBest1RM(pastSessions, profile.id, ex.name, ex.exerciseId),
        prevSets: !ex.isCardio ? getPreviousExerciseSets(pastSessions, profile.id, ex.name, ex.exerciseId) : [],
      };
    });
    return map;
  }, [pastSessions, profile.id, profile.jointFlags, exercises.length, prefs.showProgressionHints, prefs.showPlateauWarnings]);

  const timerKey = `${program.id}::${day.id}`;

  const syncTimer = (remSec: number, totSec: number, elSec: number, active: boolean) => {
    if (!onSyncRestTimer) return;
    if (!active) {
      onSyncRestTimer(null);
      return;
    }
    const now = Date.now();
    onSyncRestTimer({
      key: timerKey,
      programId: program.id,
      dayId: day.id,
      programName: program.name,
      dayTitle: day.title,
      totalSeconds: totSec,
      targetEndMs: now + remSec * 1000,
      startedAtMs: now - elSec * 1000,
    });
  };

  const lastRestLabelRef = useRef<string>(day.title);

  const {
    isFinishingRef,
    buildNextSetLabel,
    triggerRestTimer,
    handleStartSetExecution,
    handleEndSetExecution,
    handleToggleSetComplete,
    handleToggleExerciseCompleted,
    handleInsertWarmupSets,
    handleSavePinnedNote,
    handleCycleStatus,
    handleCycleRir,
    handleUpdateField,
    handleStepValue,
    runAiDosageForSwappedExercise,
    handleSwapExercise,
    handleEvaluateSwapAi,
    handleAddSet,
    handleDeleteSet,
    toggleExCollapsed,
    handleUndoLastSet,
    handleQuickCompleteNextSet,
    handleApplyProgressionWeight,
    handleAskExerciseAi,
    handleFinish,
    setUndoToast,
    setSetUndoToast,
    showRirHint,
    setShowRirHint,
  } = useWorkoutActions({
    profile,
    program,
    day,
    pastSessions,
    prefs,
    startedAt,
    exercises,
    setExercises,
    activeSetRunner,
    setActiveSetRunner,
    aiLoadingEx,
    setAiLoadingEx,
    setAiTipByEx,
    setCollapsedExIds,
    setEditingNoteExIdx,
    noteDraftText,
    setOpenToolsExIdx,
    setPendingConfirm,
    restActive,
    animate,
    setRestConfig,
    setSelectedSetByEx,
    swapAiBusyKey,
    setSwapAiBusyKey,
    setSwapAiEval,
    swapScopeByEx,
    draftTimerRef,
    elapsedRestRef,
    lastRestLabelRef,
    getCurrentElapsedSeconds,
    syncTimer,
    onFinishSession,
    onSaveDraft,
    onUpdateProfile,
    onUpdateProgramExerciseName,
  });

  return (
    <View style={styles.container}>
      <ActiveWorkoutBody
        ctx={{
          styles,
          profile,
          program,
          day,
          pastSessions,
          prefs,
          exercises,
          elapsedSeconds,
          sessionMountMsRef,
          draftTimerRef,
          restActive,
          busyNotice,
          setBusyNotice,
          collapsedExIds,
          toggleExCollapsed,
          selectedSetByEx,
          setSelectedSetByEx,
          activeSetRunner,
          aiLoadingEx,
          aiTipByEx,
          historyStatsByEx,
          plateCalcTarget,
          setPlateCalcTarget,
          openToolsExIdx,
          setOpenToolsExIdx,
          setToolsSheetStep,
          setPendingConfirm,
          setVictoryQuoteIdx,
          setShowVictoryModal,
          onCancelSession,
          onSaveDraft,
          handleAddSet,
          handleApplyJointSafeSwap,
          handleApplyProgressionWeight,
          handleAskExerciseAi,
          handleCycleStatus,
          handleQuickCompleteNextSet,
          animate,
          showRirHint,
          setShowRirHint,
          handleSetRir,
          handleStepValue,
          handleUndoLastSet,
          handleUpdateField,
          handleStartSetExecution,
          handleEndSetExecution,
          handleToggleSetComplete,
          handleToggleExerciseCompleted,
        }}
      />

      <RestTimerHost
        config={restConfig}
        soundEnabled={prefs.soundEnabled}
        elapsedRestRef={elapsedRestRef}
        onOpenProgramSwitcher={onOpenProgramSwitcher}
        activeProgramCount={activeDraftCount}
        otherRestTimers={otherRestTimers}
        onSwitchToProgram={onSwitchToProgram}
        onFinishWorkout={() => {
          if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          setVictoryQuoteIdx(Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length));
          setShowVictoryModal(true);
        }}
        onAddSeconds={(sec) => {
          const now = Date.now();
          setRestConfig((prev) => {
            if (!prev) return prev;
            const curEl = Math.max(0, Math.floor((now - prev.startedAtMs) / 1000));
            const baseEnd = Math.max(now, prev.targetEndMs);
            const nextTargetEndMs = Math.max(now, baseEnd + sec * 1000);
            const nextRem = Math.max(0, Math.ceil((nextTargetEndMs - now) / 1000));
            const nextTotal = Math.max(15, curEl + nextRem);
            syncTimer(nextRem, nextTotal, curEl, true);
            if (nextRem >= 2) scheduleRestTimerNotification(nextRem, lastRestLabelRef.current || day.title);
            else cancelRestTimerNotification();
            return {
              sessionId: prev.sessionId,
              totalSeconds: nextTotal,
              targetEndMs: nextTargetEndMs,
              startedAtMs: prev.startedAtMs,
              baseRestSeconds: prev.baseRestSeconds,
              nextLabel: prev.nextLabel,
            };
          });
        }}
        onReset={() => {
          const now = Date.now();
          elapsedRestRef.current = 0;
          setRestConfig((prev) => {
            const tot = prev?.baseRestSeconds || prev?.totalSeconds || 90;
            syncTimer(tot, tot, 0, true);
            scheduleRestTimerNotification(tot, lastRestLabelRef.current || day.title);
            return {
              sessionId: (prev?.sessionId || 0) + 1,
              totalSeconds: tot,
              targetEndMs: now + tot * 1000,
              startedAtMs: now,
              baseRestSeconds: tot,
              nextLabel: prev?.nextLabel,
            };
          });
        }}
        onDismiss={() => {
          elapsedRestRef.current = 0;
          setRestConfig(null);
          syncTimer(0, 0, 0, false);
          cancelRestTimerNotification();
        }}
      />
      {/* МЕНЮ УПРАЖНЕНИЯ ОКНОМ СНИЗУ (Шаг 1: Инструменты · Шаг 2: Замена упражнения) */}
      <ExerciseMenuModals
        ctx={{
          styles,
          profile,
          program,
          day,
          prefs,
          exercises,
          toolsSheetAnim,
          toolsSheetStep,
          setToolsSheetStep,
          openToolsExIdx,
          setOpenToolsExIdx,
          lastToolsExIdxRef,
          editingNoteExIdx,
          setEditingNoteExIdx,
          noteDraftText,
          setNoteDraftText,
          openTechExIds,
          setOpenTechExIds,
          swapScopeByEx,
          setSwapScopeByEx,
          swapModeByEx,
          setSwapModeByEx,
          customSwapInputByEx,
          setCustomSwapInputByEx,
          swapAiBusyKey,
          swapAiEval,
          setSwapAiEval,
          handleSavePinnedNote,
          handleInsertWarmupSets,
          handleAddSet,
          handleDeleteSet,
          handleMarkEquipmentBusy,
          handleSwapExercise,
          handleEvaluateSwapAi,
          victoryAnim,
          victoryQuoteIdx,
          setShowVictoryModal,
          getCurrentElapsedSeconds,
          handleFinish,
        }}
      />

      <ConfirmDialog
        visible={!!pendingConfirm}
        title={pendingConfirm?.title || ''}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Подтвердить'}
        danger={pendingConfirm?.danger !== false}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => pendingConfirm?.onConfirm()}
      />
      <UndoToast
        visible={!!setUndoToast}
        message={setUndoToast?.message || ''}
        bottomOffset={104}
        onUndo={() => {
          if (setUndoToast) setExercises(setUndoToast.snapshot);
        }}
        onDismiss={() => setSetUndoToast(null)}
      />
    </View>
  );
};

