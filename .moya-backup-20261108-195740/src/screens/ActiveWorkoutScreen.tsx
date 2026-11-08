import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Platform,
  LayoutAnimation,
} from 'react-native';
import * as Haptics from 'expo-haptics';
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
import { COLORS, DEFAULT_PREFERENCES, FONTS } from '../constants/theme';
import { EXERCISE_SWAPS_CATALOG } from '../constants/defaultPrograms';
import {
  calculateEpley1RM,
  formatRestTime,
  getPreviousExerciseSets,
  getHistoricalBest1RM,
  getSmartProgressionAdvice,
  detectExercisePlateau,
  buildWarmupSets,
  inferMuscleGroup,
  playUiFeedbackSound,
} from '../utils/calculations';
import { RestTimerOverlay } from '../components/RestTimerOverlay';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlateCalculatorModal } from '../components/PlateCalculatorModal';
import {
  Check,
  Plus,
  Minus,
  Trophy,
  Clock,
  CheckCircle2,
  XCircle,
  Disc,
  RefreshCw,
  TrendingUp,
  SlidersHorizontal,
  Pin,
  Flame,
  AlertTriangle,
  Play,
  Square,
  Trash2,
} from 'lucide-react-native';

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
}

const STATUS_CYCLE: SetStatus[] = ['normal', 'W', 'F', 'drop'];
const RIR_CYCLE: number[] = [2, 1, 0, 3];

const STATUS_BADGE: Record<
  SetStatus,
  { label: string; color: string; bg: string }
> = {
  normal: { label: 'РАБ', color: COLORS.textPrimary, bg: COLORS.bgInput },
  W: { label: 'РАЗМ', color: COLORS.warning, bg: COLORS.warningDim },
  F: { label: 'ОТКАЗ', color: COLORS.danger, bg: COLORS.dangerDim },
  drop: { label: 'ДРОП', color: COLORS.purple, bg: COLORS.purpleDim },
};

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
}) => {
  const prefs = { ...DEFAULT_PREFERENCES, ...(profile.preferences || {}) };

  const [startedAt] = useState<string>(
    initialDraft?.startedAt || new Date().toISOString()
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    initialDraft?.elapsedSeconds || 0
  );

  // Таймер отдыха + секундомер фактического отдыха между сетами
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restTotal, setRestTotal] = useState<number>(0);
  const [elapsedRestSeconds, setElapsedRestSeconds] = useState<number>(0);
  const [restActive, setRestActive] = useState<boolean>(false);

  // Секундомер активного выполнения подхода ("Старт подхода" -> "Конец подхода")
  const [activeSetRunner, setActiveSetRunner] = useState<{
    exIdx: number;
    setIdx: number;
    secondsUnderTension: number;
  } | null>(null);

  const [plateCalcTarget, setPlateCalcTarget] = useState<{
    exIdx: number;
    setIdx: number;
    weight: number;
  } | null>(null);

  const [openToolsExIdx, setOpenToolsExIdx] = useState<number | null>(null);
  const [editingNoteExIdx, setEditingNoteExIdx] = useState<number | null>(null);
  const [noteDraftText, setNoteDraftText] = useState<string>('');
  const [pendingConfirm, setPendingConfirm] = useState<{ title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void } | null>(null);

  const [exercises, setExercises] = useState<PerformedExercise[]>(() => {
    if (initialDraft && initialDraft.exercises.length > 0) {
      return initialDraft.exercises;
    }
    return day.exercises.map((ex) => {
      const prevList = getPreviousExerciseSets(pastSessions, profile.id, ex.name);
      const advice = prefs.showProgressionHints
        ? getSmartProgressionAdvice(prevList, ex.targetReps, ex.weightLabel || '', ex.targetSets)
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

  const animate = () => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {}
  };

  useEffect(() => {
    onSaveDraft({
      profileId: profile.id,
      programId: program.id,
      dayId: day.id,
      dayTitle: day.title,
      startedAt,
      elapsedSeconds,
      exercises,
    });
  }, [exercises, elapsedSeconds]);

  // Общий секундомер сессии + секундомер активного подхода
  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      setActiveSetRunner((curr) =>
        curr ? { ...curr, secondsUnderTension: curr.secondsUnderTension + 1 } : null
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Таймер отдыха между подходами + подсчет фактического времени отдыха
  useEffect(() => {
    if (!restActive) return;
    const timer = setInterval(() => {
      setElapsedRestSeconds((e) => e + 1);
      setRestRemaining((r) => {
        if (r === 1) {
          if (prefs.soundEnabled) {
            playUiFeedbackSound('timerDone');
          }
          if (Platform.OS !== 'web') {
            Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success
            ).catch(() => {});
          }
        }
        return Math.max(0, r - 1);
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [restActive, prefs.soundEnabled]);

  const triggerRestTimer = (seconds: number) => {
    if (!prefs.autoStartRestTimer || seconds <= 0) return;
    setRestTotal(seconds);
    setRestRemaining(seconds);
    setElapsedRestSeconds(0);
    setRestActive(true);
  };

  /**
   * Кнопка "Старт подхода" -> фиксирует, сколько секунд атлет реально отдыхал перед этим сетом,
   * выключает таймер отдыха и включает секундомер времени под нагрузкой (TUT).
   */
  const handleStartSetExecution = (exIdx: number, setIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('startSet');
    const restedBeforeSet = restActive ? elapsedRestSeconds : undefined;
    setRestActive(false);
    setRestRemaining(0);

    if (restedBeforeSet !== undefined && restedBeforeSet > 0) {
      setExercises((prev) =>
        prev.map((ex, eI) =>
          eI === exIdx
            ? {
                ...ex,
                sets: ex.sets.map((st, sI) =>
                  sI === setIdx
                    ? { ...st, actualRestSeconds: restedBeforeSet }
                    : st
                ),
              }
            : ex
        )
      );
    }

    setActiveSetRunner({
      exIdx,
      setIdx,
      secondsUnderTension: 0,
    });
  };

  /**
   * Кнопка "Конец подхода" -> сохраняет время под нагрузкой, отмечает подход выполненным
   * и автоматически запускает таймер отдыха до следующего подхода.
   */
  const handleEndSetExecution = (exIdx: number, setIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('finishSet');
    const tutSeconds =
      activeSetRunner &&
      activeSetRunner.exIdx === exIdx &&
      activeSetRunner.setIdx === setIdx
        ? activeSetRunner.secondsUnderTension
        : undefined;

    setActiveSetRunner(null);

    const targetEx = exercises[exIdx];
    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((st, sI) =>
            sI === setIdx
              ? {
                  ...st,
                  completed: true,
                  setDurationSeconds: tutSeconds ?? st.setDurationSeconds,
                }
              : st
          ),
          exerciseCompleted: ex.sets.every((st, sI) => sI === setIdx || st.completed || st.status === 'W'),
        };
      })
    );

    triggerRestTimer(targetEx.restSeconds);
  };

  const handleToggleSetComplete = (exIdx: number, setIdx: number) => {
    const targetEx = exercises[exIdx];
    const targetSet = targetEx.sets[setIdx];

    if (
      activeSetRunner &&
      activeSetRunner.exIdx === exIdx &&
      activeSetRunner.setIdx === setIdx
    ) {
      handleEndSetExecution(exIdx, setIdx);
      return;
    }

    const nextCompleted = !targetSet.completed;
    if (prefs.soundEnabled) {
      playUiFeedbackSound(nextCompleted ? 'finishSet' : 'tap');
    }

    const restedSec = nextCompleted && restActive ? elapsedRestSeconds : undefined;

    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        const nextSets = ex.sets.map((st, sI) =>
          sI === setIdx
            ? {
                ...st,
                completed: nextCompleted,
                actualRestSeconds: restedSec ?? st.actualRestSeconds,
              }
            : st
        );
        const workSets = nextSets.filter((st) => st.status !== 'W');
        return {
          ...ex,
          sets: nextSets,
          exerciseCompleted: workSets.length > 0 && workSets.every((st) => st.completed),
        };
      })
    );

    if (nextCompleted) {
      triggerRestTimer(targetEx.restSeconds);
    }
  };

  const handleToggleExerciseCompleted = (exIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    setExercises((prev) => prev.map((ex, idx) =>
      idx === exIdx ? { ...ex, exerciseCompleted: !ex.exerciseCompleted } : ex
    ));
  };

  const handleInsertWarmupSets = (exIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    animate();
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        const firstWorkW =
          parseFloat((ex.sets[0]?.weight || '50').replace(',', '.')) || 50;
        const warmups = buildWarmupSets(firstWorkW, ex.exerciseId);
        const combined = [...warmups, ...ex.sets].map((s, i) => ({
          ...s,
          setNumber: i + 1,
        }));
        return { ...ex, sets: combined };
      })
    );
    setOpenToolsExIdx(null);
  };

  const handleSavePinnedNote = (exName: string) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    const nextNotes = {
      ...(profile.pinnedExerciseNotes || {}),
      [exName]: noteDraftText.trim(),
    };
    onUpdateProfile({
      ...profile,
      pinnedExerciseNotes: nextNotes,
    });
    setEditingNoteExIdx(null);
    setOpenToolsExIdx(null);
  };

  const handleCycleStatus = (exIdx: number, setIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((st, sI) => {
            if (sI !== setIdx) return st;
            const nextStatus =
              STATUS_CYCLE[
                (STATUS_CYCLE.indexOf(st.status) + 1) % STATUS_CYCLE.length
              ];
            return { ...st, status: nextStatus };
          }),
        };
      })
    );
  };

  const handleCycleRir = (exIdx: number, setIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((st, sI) => {
            if (sI !== setIdx) return st;
            const cur = st.rir ?? 1;
            const next =
              RIR_CYCLE[(RIR_CYCLE.indexOf(cur) + 1) % RIR_CYCLE.length];
            return { ...st, rir: next };
          }),
        };
      })
    );
  };

  const handleUpdateField = (
    exIdx: number,
    setIdx: number,
    field: 'weight' | 'reps',
    value: string
  ) => {
    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((st, sI) =>
            sI === setIdx ? { ...st, [field]: value } : st
          ),
        };
      })
    );
  };

  const handleStepValue = (
    exIdx: number,
    setIdx: number,
    field: 'weight' | 'reps',
    delta: number
  ) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((st, sI) => {
            if (sI !== setIdx) return st;
            const current =
              parseFloat((st[field] || '0').replace(',', '.')) || 0;
            const next = Math.max(0, Math.round((current + delta) * 10) / 10);
            return { ...st, [field]: String(next) };
          }),
        };
      })
    );
  };

  const handleSwapExercise = (exIdx: number, newName: string) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    animate();
    const prevList = getPreviousExerciseSets(pastSessions, profile.id, newName);
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        return {
          ...ex,
          name: newName,
          sets: ex.sets.map((st, sI) => {
            const p = prevList[sI] || prevList[prevList.length - 1];
            return {
              ...st,
              weight: p?.weight || st.weight,
              reps: p?.reps || st.reps,
              prevWeight: p?.weight,
              prevReps: p?.reps,
            };
          }),
        };
      })
    );
    setOpenToolsExIdx(null);
  };

  const handleAddSet = (exIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    animate();
    setExercises((prev) =>
      prev.map((ex, eI) => {
        if (eI !== exIdx) return ex;
        const lastSet = ex.sets[ex.sets.length - 1];
        const newSet: PerformedSet = {
          id: `${ex.exerciseId}_s_${ex.sets.length + 1}_${Date.now()}`,
          setNumber: ex.sets.length + 1,
          status: 'normal',
          weight: lastSet?.weight || '',
          reps: lastSet?.reps || '',
          rir: 1,
          completed: false,
          prevWeight: lastSet?.prevWeight,
          prevReps: lastSet?.prevReps,
        };
        return { ...ex, sets: [...ex.sets, newSet] };
      })
    );
  };

  const handleDeleteSet = (exIdx: number, setIdx: number) => {
    const targetExercise = exercises[exIdx];
    const targetSet = targetExercise?.sets[setIdx];
    if (!targetExercise || !targetSet || targetExercise.sets.length <= 1) return;
    setPendingConfirm({
      title: 'Удалить подход?',
      message: `Подход №${targetSet.setNumber} упражнения «${targetExercise.name}» будет удалён из текущей тренировки.`,
      onConfirm: () => {
        if (activeSetRunner?.exIdx === exIdx && activeSetRunner.setIdx === setIdx) setActiveSetRunner(null);
        setExercises((prev) => prev.map((exercise, index) => {
          if (index !== exIdx) return exercise;
          const nextSets = exercise.sets.filter((_, indexInExercise) => indexInExercise !== setIdx)
            .map((set, indexInExercise) => ({ ...set, setNumber: indexInExercise + 1 }));
          return { ...exercise, sets: nextSets, exerciseCompleted: false };
        }));
        setPendingConfirm(null);
      },
    });
  };

  const handleFinish = () => {
    if (prefs.soundEnabled) playUiFeedbackSound('finishSet');
    let totalVolume = 0;
    exercises.forEach((ex) => {
      if (ex.isCardio) return;
      ex.sets.forEach((st) => {
        if (st.completed && st.status !== 'W') {
          const w = parseFloat(st.weight.replace(',', '.')) || 0;
          const r = parseFloat(st.reps.replace(',', '.')) || 0;
          const sideMultiplier = /ГАНТЕЛЬ|РУКА/i.test(ex.weightLabel || '') ? 2 : 1;
          const totalExternalLoad = w * sideMultiplier;
          totalVolume += (totalExternalLoad + (ex.usesBodyweight ? (ex.bodyWeightAtSession || profile.weight) : 0)) * r;
        }
      });
    });

    const sessionLog: WorkoutSessionLog = {
      id: 'sess_' + Date.now(),
      profileId: profile.id,
      programId: program.id,
      dayId: day.id,
      dayTitle: day.title,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationSeconds: elapsedSeconds,
      totalVolume: Math.round(totalVolume),
      exercises,
    };

    onSaveDraft(null);
    onFinishSession(sessionLog);
  };

  return (
    <View style={styles.container}>
      <View style={styles.hudBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hudTitle} numberOfLines={1}>
            {day.title}
          </Text>
          <View style={styles.hudSubRow}>
            <Clock size={11} color={COLORS.neon} />
            <Text style={styles.hudTimer}>{formatRestTime(elapsedSeconds)}</Text>
            <Text style={styles.hudDot}>•</Text>
            <Text style={styles.hudHint}>ХРОНОМЕТРАЖ ПОДХОДОВ И ОТДЫХА</Text>
          </View>
        </View>

        <View style={styles.hudActions}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => setPendingConfirm({
              title: 'Выйти из тренировки?',
              message: 'Текущая сессия и её незавершённый прогресс будут сброшены.',
              confirmLabel: 'Выйти',
              onConfirm: () => { onSaveDraft(null); onCancelSession(); setPendingConfirm(null); },
            })}
          >
            <XCircle size={16} color={COLORS.danger} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.finishBtn}
            onPress={() => setPendingConfirm({
              title: 'Завершить тренировку?',
              message: 'Сессия попадёт в архив. В расчётах учтутся только подходы, отмеченные выполненными.',
              confirmLabel: 'Завершить',
              danger: false,
              onConfirm: () => { setPendingConfirm(null); handleFinish(); },
            })}
            activeOpacity={0.85}
          >
            <CheckCircle2 size={14} color="#050A14" />
            <Text style={styles.finishBtnText}>ЗАВЕРШИТЬ</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {exercises.map((ex, exIdx) => {
          const prevList = getPreviousExerciseSets(
            pastSessions,
            profile.id,
            ex.name
          );
          const smartAdvice =
            prefs.showProgressionHints && !ex.isCardio
              ? getSmartProgressionAdvice(prevList, ex.targetReps, ex.weightLabel || '', ex.sets.filter((set) => set.status !== 'W').length)
              : null;
          const plateauMsg =
            prefs.showPlateauWarnings && !ex.isCardio
              ? detectExercisePlateau(pastSessions, profile.id, ex.name)
              : null;
          const histBest1RM = getHistoricalBest1RM(
            pastSessions,
            profile.id,
            ex.name
          );
          const muscle = inferMuscleGroup(ex.name, ex.muscleGroup);
          const swapCandidates = EXERCISE_SWAPS_CATALOG[muscle] || [];
          const pinnedNote = profile.pinnedExerciseNotes?.[ex.name] || ex.note || '';
          const toolsOpen = openToolsExIdx === exIdx;

          return (
            <View
              key={ex.exerciseId}
              style={[
                styles.exCard,
                ex.isCardio && styles.exCardCardio,
              ]}
            >
              <View style={styles.exHeader}>
                <View style={{ flex: 1 }}>
                  <View style={styles.exTitleRow}>
                    <Text style={[styles.exTitle, ex.exerciseCompleted && styles.exTitleCompleted]}>
                      {exIdx + 1}. {ex.name}
                    </Text>
                    {ex.supersetGroup && (
                      <View style={styles.supersetPill}>
                        <Text style={styles.supersetText}>
                          ПАРА {ex.supersetGroup}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.exMetaRow}>
                    <Text style={styles.exMeta}>
                      {ex.isCardio ? (
                        <Text style={{ color: COLORS.success }}>
                          Режим: Наклон 10–12% • Скорость 4.8–5.5 км/ч • 20 минут
                        </Text>
                      ) : (
                        <>
                          Цель:{' '}
                          <Text style={styles.exMetaNeon}>{ex.targetReps}</Text>{' '}
                          • Отдых Plan:{' '}
                          {ex.restSeconds === 0
                            ? '0с'
                            : formatRestTime(ex.restSeconds)}
                        </>
                      )}
                    </Text>

                    {smartAdvice && (
                      <View style={styles.inlineAdvice}>
                        <TrendingUp
                          size={10}
                          color={smartAdvice.isWeightUp ? COLORS.gold : COLORS.neon}
                        />
                        <Text
                          style={[
                            styles.inlineAdviceText,
                            smartAdvice.isWeightUp && { color: COLORS.gold },
                          ]}
                        >
                          {smartAdvice.badge}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.toolsTriggerBtn,
                    toolsOpen && styles.toolsTriggerBtnActive,
                  ]}
                  onPress={() => {
                    if (prefs.soundEnabled) playUiFeedbackSound('tap');
                    animate();
                    setOpenToolsExIdx(toolsOpen ? null : exIdx);
                  }}
                >
                  <SlidersHorizontal
                    size={14}
                    color={toolsOpen ? '#050A14' : COLORS.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.exerciseDoneToggle, ex.exerciseCompleted && styles.exerciseDoneToggleActive]}
                onPress={() => handleToggleExerciseCompleted(exIdx)}
                activeOpacity={0.8}
              >
                <CheckCircle2 size={13} color={ex.exerciseCompleted ? '#050A14' : COLORS.success} />
                <Text style={[styles.exerciseDoneText, ex.exerciseCompleted && styles.exerciseDoneTextActive]}>
                  {ex.exerciseCompleted ? 'Этап выполнен · отменить' : 'Отметить упражнение выполненным'}
                </Text>
              </TouchableOpacity>

              {pinnedNote ? (
                <View style={styles.pinnedNoteBar}>
                  <Pin size={10} color={COLORS.cyan} />
                  <Text style={styles.pinnedNoteText}>{pinnedNote}</Text>
                </View>
              ) : null}

              {plateauMsg ? (
                <View style={styles.plateauBar}>
                  <AlertTriangle size={11} color={COLORS.gold} />
                  <Text style={styles.plateauText}>{plateauMsg}</Text>
                </View>
              ) : null}

              {toolsOpen && (
                <View style={styles.toolsDrawer}>
                  <View style={styles.toolsQuickActions}>
                    {prefs.showWarmupBuilder && !ex.isCardio && (
                      <TouchableOpacity
                        style={styles.toolActionChip}
                        onPress={() => handleInsertWarmupSets(exIdx)}
                      >
                        <Flame size={12} color={COLORS.warning} />
                        <Text style={styles.toolActionText}>
                          +3 разминочных сета (50/70/85%)
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.toolActionChip}
                      onPress={() => {
                        setNoteDraftText(pinnedNote);
                        setEditingNoteExIdx(
                          editingNoteExIdx === exIdx ? null : exIdx
                        );
                      }}
                    >
                      <Pin size={12} color={COLORS.cyan} />
                      <Text style={styles.toolActionText}>
                        {pinnedNote ? 'Изменить заметку' : 'Закрепить заметку'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {editingNoteExIdx === exIdx && (
                    <View style={styles.noteEditRow}>
                      <TextInput
                        style={styles.noteInput}
                        value={noteDraftText}
                        onChangeText={setNoteDraftText}
                        placeholder="Напр: скамья 30°, рукоять узкая"
                        placeholderTextColor={COLORS.textMuted}
                      />
                      <TouchableOpacity
                        style={styles.noteSaveBtn}
                        onPress={() => handleSavePinnedNote(ex.name)}
                      >
                        <Text style={styles.noteSaveText}>ОК</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <Text style={styles.swapTitle}>
                    БЫСТРАЯ ЗАМЕНА УПРАЖНЕНИЯ:
                  </Text>
                  <View style={styles.swapList}>
                    {swapCandidates.map((cand) => (
                      <TouchableOpacity
                        key={cand}
                        style={styles.swapChip}
                        onPress={() => handleSwapExercise(exIdx, cand)}
                      >
                        <RefreshCw size={10} color={COLORS.textSecondary} />
                        <Text style={styles.swapChipText}>{cand}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {ex.sets.map((st, setIdx) => {
                const badge = STATUS_BADGE[st.status];
                const wNum = parseFloat(st.weight.replace(',', '.')) || 0;
                const rNum = parseFloat(st.reps.replace(',', '.')) || 0;
                const effectiveWeight = wNum + (ex.usesBodyweight ? (ex.bodyWeightAtSession || profile.weight) : 0);
          const est1RM = ex.isCardio ? 0 : calculateEpley1RM(effectiveWeight, rNum);
                const isLivePR =
                  !ex.isCardio &&
                  st.status !== 'W' &&
                  est1RM > 0 &&
                  histBest1RM > 0 &&
                  est1RM > histBest1RM;

                const isSetRunning =
                  activeSetRunner &&
                  activeSetRunner.exIdx === exIdx &&
                  activeSetRunner.setIdx === setIdx;

                return (
                  <View
                    key={st.id}
                    style={[
                      styles.setCard,
                      isSetRunning && styles.setCardRunning,
                      st.completed && styles.setCardCompleted,
                    ]}
                  >
                    <View style={styles.setTopMeta}>
                      <TouchableOpacity
                        style={[styles.statusBadge, { backgroundColor: badge.bg }]}
                        onPress={() => handleCycleStatus(exIdx, setIdx)}
                      >
                        <Text
                          style={[styles.statusBadgeText, { color: badge.color }]}
                        >
                          #{st.setNumber} {ex.isCardio ? 'КАРДИО' : badge.label}
                        </Text>
                      </TouchableOpacity>

                      {!ex.isCardio && (
                        <TouchableOpacity
                          style={styles.prevTouch}
                          onPress={() => {
                            if (st.prevWeight && st.prevReps) {
                              handleUpdateField(exIdx, setIdx, 'weight', st.prevWeight);
                              handleUpdateField(exIdx, setIdx, 'reps', st.prevReps);
                            }
                          }}
                        >
                          <Text style={styles.prevLabel}>
                            Прошл:{' '}
                            <Text style={styles.prevValBold}>
                              {st.prevWeight && st.prevReps
                                ? `${st.prevWeight}×${st.prevReps}`
                                : '—'}
                            </Text>
                          </Text>
                        </TouchableOpacity>
                      )}

                      {st.actualRestSeconds !== undefined && (
                        <View style={styles.restedPill}>
                          <Text style={styles.restedPillText}>
                            Отдых: {formatRestTime(st.actualRestSeconds)}
                          </Text>
                        </View>
                      )}

                      {st.setDurationSeconds !== undefined && (
                        <View style={styles.tutPill}>
                          <Text style={styles.tutPillText}>
                            Сет: {st.setDurationSeconds}с
                          </Text>
                        </View>
                      )}

                      {isLivePR && (
                        <View style={styles.prBadge}>
                          <Trophy size={9} color="#050A14" />
                          <Text style={styles.prBadgeText}>PR</Text>
                        </View>
                      )}

                      {ex.sets.length > 1 && (
                        <TouchableOpacity style={styles.deleteSetBtn} onPress={() => handleDeleteSet(exIdx, setIdx)}>
                          <Trash2 size={12} color={COLORS.danger} />
                        </TouchableOpacity>
                      )}
                      <View style={{ flex: 1 }} />

                      {prefs.showRirSelector && !ex.isCardio && (
                        <TouchableOpacity
                          style={styles.rirBadge}
                          onPress={() => handleCycleRir(exIdx, setIdx)}
                        >
                          <Text style={styles.rirText}>RIR {st.rir ?? 1}</Text>
                        </TouchableOpacity>
                      )}

                      {!ex.isCardio && (
                        <TouchableOpacity
                          style={styles.plateBtn}
                          onPress={() =>
                            setPlateCalcTarget({
                              exIdx,
                              setIdx,
                              weight: wNum || 60,
                            })
                          }
                        >
                          <Disc size={12} color={COLORS.neon} />
                        </TouchableOpacity>
                      )}
                    </View>

                    <View style={styles.setControlsRow}>
                      {/* Поле 1: Вес кг (или Наклон % для кардио) */}
                      <View style={styles.stepperBox}>
                        <TouchableOpacity
                          style={styles.stepButton}
                          onPress={() =>
                            handleStepValue(
                              exIdx,
                              setIdx,
                              'weight',
                              ex.isCardio ? -1 : -2.5
                            )
                          }
                        >
                          <Minus size={12} color={COLORS.textSecondary} />
                        </TouchableOpacity>
                        <View style={styles.inputWrap}>
                          <TextInput
                            style={styles.numInput}
                            value={st.weight}
                            onChangeText={(v) =>
                              handleUpdateField(exIdx, setIdx, 'weight', v)
                            }
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor={COLORS.textMuted}
                          />
                          <Text style={styles.unitSub}>
                            {ex.isCardio ? 'НАКЛОН %' : (ex.weightLabel || 'КГ')}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.stepButton}
                          onPress={() =>
                            handleStepValue(
                              exIdx,
                              setIdx,
                              'weight',
                              ex.isCardio ? 1 : 2.5
                            )
                          }
                        >
                          <Plus size={12} color={COLORS.neon} />
                        </TouchableOpacity>
                      </View>

                      {/* Поле 2: Повторы (или Минуты для кардио) */}
                      <View style={styles.stepperBox}>
                        <TouchableOpacity
                          style={styles.stepButton}
                          onPress={() =>
                            handleStepValue(exIdx, setIdx, 'reps', -1)
                          }
                        >
                          <Minus size={12} color={COLORS.textSecondary} />
                        </TouchableOpacity>
                        <View style={styles.inputWrap}>
                          <TextInput
                            style={styles.numInput}
                            value={st.reps}
                            onChangeText={(v) =>
                              handleUpdateField(exIdx, setIdx, 'reps', v)
                            }
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor={COLORS.textMuted}
                          />
                          <Text style={styles.unitSub}>
                            {ex.isCardio ? 'МИНУТ' : 'ПОВТ'}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.stepButton}
                          onPress={() =>
                            handleStepValue(exIdx, setIdx, 'reps', 1)
                          }
                        >
                          <Plus size={12} color={COLORS.neon} />
                        </TouchableOpacity>
                      </View>

                      {/* Кнопка СТАРТ ПОДХОДА / КОНЕЦ ПОДХОДА */}
                      {!st.completed && (
                        <TouchableOpacity
                          style={[
                            styles.startStopSetBtn,
                            isSetRunning && styles.startStopSetBtnRunning,
                          ]}
                          onPress={() =>
                            isSetRunning
                              ? handleEndSetExecution(exIdx, setIdx)
                              : handleStartSetExecution(exIdx, setIdx)
                          }
                          activeOpacity={0.85}
                        >
                          {isSetRunning ? (
                            <>
                              <Square size={11} color="#050A14" fill="#050A14" />
                              <Text style={styles.startStopRunningText}>
                                {activeSetRunner.secondsUnderTension}с
                              </Text>
                            </>
                          ) : (
                            <>
                              <Play size={11} color={COLORS.neon} fill={COLORS.neon} />
                              <Text style={styles.startStopIdleText}>Старт</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}

                      {/* Кнопка мгновенного завершения сета */}
                      <TouchableOpacity
                        style={[
                          styles.doneButton,
                          st.completed && styles.doneButtonActive,
                        ]}
                        onPress={() => handleToggleSetComplete(exIdx, setIdx)}
                        activeOpacity={0.8}
                      >
                        <Check
                          size={17}
                          color={st.completed ? '#050A14' : COLORS.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              {!ex.isCardio && (
                <TouchableOpacity
                  style={styles.addSetBtn}
                  onPress={() => handleAddSet(exIdx)}
                >
                  <Plus size={13} color={COLORS.textSecondary} />
                  <Text style={styles.addSetText}>Добавить подход</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </ScrollView>

      {plateCalcTarget && (
        <PlateCalculatorModal
          initialWeight={plateCalcTarget.weight}
          onApplyWeight={(w) =>
            handleUpdateField(
              plateCalcTarget.exIdx,
              plateCalcTarget.setIdx,
              'weight',
              w
            )
          }
          onClose={() => setPlateCalcTarget(null)}
        />
      )}

      <RestTimerOverlay
        remainingSeconds={restRemaining}
        totalSeconds={restTotal}
        elapsedRestSeconds={elapsedRestSeconds}
        isActive={restActive}
        onAddSeconds={(sec) =>
          setRestRemaining((r) => Math.max(0, r + sec))
        }
        onReset={() => {
          setRestRemaining(restTotal);
          setElapsedRestSeconds(0);
        }}
        onDismiss={() => {
          setRestActive(false);
          setRestRemaining(0);
          setElapsedRestSeconds(0);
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
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  hudBar: {
    backgroundColor: COLORS.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  hudTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  hudSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  hudTimer: {
    color: COLORS.neon,
    fontSize: 12,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  hudDot: {
    color: COLORS.textMuted,
  },
  hudHint: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  hudActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cancelBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: COLORS.dangerDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishBtn: {
    backgroundColor: COLORS.neon,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  finishBtnText: {
    color: '#050A14',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  scrollContent: {
    padding: 10,
    paddingBottom: 110,
  },
  exCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 11,
    marginBottom: 11,
  },
  exCardCardio: {
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  exHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 7,
    gap: 8,
  },
  exTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  exTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  exTitleCompleted: { textDecorationLine: 'line-through', color: COLORS.textMuted },
  exerciseDoneToggle: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgElevated,
    borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6, marginBottom: 8,
  },
  exerciseDoneToggleActive: { backgroundColor: COLORS.success, borderColor: COLORS.success },
  exerciseDoneText: { color: COLORS.success, fontSize: 10, fontWeight: '800' },
  exerciseDoneTextActive: { color: '#050A14' },
  supersetPill: {
    backgroundColor: COLORS.purpleDim,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  supersetText: {
    color: COLORS.purple,
    fontSize: 8,
    fontWeight: '900',
  },
  exMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 3,
  },
  exMeta: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  exMetaNeon: {
    color: COLORS.neon,
    fontFamily: FONTS.mono,
    fontWeight: '800',
  },
  inlineAdvice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bgElevated,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  inlineAdviceText: {
    color: COLORS.neon,
    fontSize: 9,
    fontWeight: '800',
  },
  toolsTriggerBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolsTriggerBtnActive: {
    backgroundColor: COLORS.neon,
    borderColor: COLORS.neon,
  },
  pinnedNoteBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    marginBottom: 7,
    gap: 6,
  },
  pinnedNoteText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
  },
  plateauBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.goldDim,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    marginBottom: 7,
    gap: 6,
  },
  plateauText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
  },
  toolsDrawer: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 9,
    gap: 8,
  },
  toolsQuickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  toolActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
    gap: 5,
  },
  toolActionText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
  noteEditRow: {
    flexDirection: 'row',
    gap: 6,
  },
  noteInput: {
    flex: 1,
    height: 34,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingHorizontal: 9,
    color: COLORS.textPrimary,
    fontSize: 11,
  },
  noteSaveBtn: {
    backgroundColor: COLORS.cyan,
    paddingHorizontal: 12,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteSaveText: {
    color: '#050A14',
    fontSize: 11,
    fontWeight: '900',
  },
  swapTitle: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  swapList: {
    gap: 4,
  },
  swapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 6,
    gap: 6,
  },
  swapChipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  setCard: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: 11,
    padding: 7,
    marginBottom: 7,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  setCardRunning: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(245, 158, 11, 0.09)',
  },
  setCardCompleted: {
    borderColor: COLORS.success,
    backgroundColor: 'rgba(16, 185, 129, 0.07)',
  },
  setTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
    gap: 5,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  prevTouch: {
    paddingVertical: 1,
  },
  prevLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  prevValBold: {
    color: COLORS.textPrimary,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  restedPill: {
    backgroundColor: COLORS.neonDim,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  restedPillText: {
    color: COLORS.neon,
    fontSize: 8,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  tutPill: {
    backgroundColor: COLORS.goldDim,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tutPillText: {
    color: COLORS.gold,
    fontSize: 8,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.gold,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    gap: 2,
  },
  prBadgeText: {
    color: '#050A14',
    fontSize: 8,
    fontWeight: '900',
  },
  rirBadge: {
    backgroundColor: COLORS.bgInput,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  rirText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  plateBtn: {
    width: 24,
    height: 22,
    borderRadius: 5,
    backgroundColor: COLORS.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stepperBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 40,
  },
  stepButton: {
    width: 26,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numInput: {
    width: '100%',
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
    paddingVertical: 0,
    fontFamily: FONTS.mono,
  },
  unitSub: {
    color: COLORS.textMuted,
    fontSize: 7,
    fontWeight: '800',
    marginTop: -2,
  },
  startStopSetBtn: {
    height: 40,
    paddingHorizontal: 9,
    borderRadius: 9,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.neon,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  startStopSetBtnRunning: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  startStopIdleText: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '900',
  },
  startStopRunningText: {
    color: '#050A14',
    fontSize: 10,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  doneButton: {
    width: 40,
    height: 40,
    borderRadius: 9,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonActive: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  deleteSetBtn: { width: 28, height: 28, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.dangerDim, marginRight: 5 },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    gap: 5,
    marginTop: 2,
  },
  addSetText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
});
