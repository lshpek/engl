import React, { useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { hapticSelect } from '../../utils/haptics';
import {
  PerformedExercise,
  PerformedSet,
  ProgramTemplate,
  SetStatus,
  UserProfile,
  WorkoutDayTemplate,
  WorkoutSessionLog,
} from '../../types';
import {
  buildWarmupSets,
  estimateOneRepMax,
  formatRestTime,
  getExerciseRecentHistory3,
  getHistoricalBest1RM,
  getHistoricalBestWorkingWeight,
  getPreviousExerciseSets,
  getSmartRestSeconds,
  inferEquipmentStep,
  inferMuscleGroup,
  playUiFeedbackSound,
} from '../../utils/calculations';
import { calculateSessionVolume } from '../../utils/analytics';
import {
  cancelRestTimerNotification,
  scheduleRestTimerNotification,
} from '../../storage/notificationService';
import { getDefaultDosageForExercise } from '../../utils/exerciseSwapHierarchy';
import {
  askGeminiExerciseProgressionAdvice,
  evaluateExerciseSwapWithGemini,
  loadGeminiApiKey,
  loadGeminiModel,
  prescribeExerciseDosageWithGemini,
} from '../../utils/geminiNutrition';
import { RIR_CYCLE, STATUS_CYCLE } from './RestTimerHost';

export function useWorkoutActions(ctx: any) {
  const {
    profile,
    program,
    day,
    pastSessions,
    prefs,
    startedAt,
    exercises: _exercises,
    setExercises: _setExercises,
    activeSetRunner,
    setActiveSetRunner,
    aiLoadingEx,
    setAiLoadingEx,
    setAiTipByEx: _setAiTipByEx,
    setCollapsedExIds: _setCollapsedExIds,
    setEditingNoteExIdx,
    noteDraftText,
    setOpenToolsExIdx,
    setPendingConfirm,
    restActive,
    animate,
    setRestConfig: _setRestConfig,
    setSelectedSetByEx: _setSelectedSetByEx,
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
  } = ctx;
  const exercises = _exercises as PerformedExercise[];
  const setExercises = _setExercises as React.Dispatch<React.SetStateAction<PerformedExercise[]>>;
  const setAiTipByEx = _setAiTipByEx as React.Dispatch<React.SetStateAction<Record<string, string>>>;
  const setCollapsedExIds = _setCollapsedExIds as React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  const setRestConfig = _setRestConfig as React.Dispatch<React.SetStateAction<any>>;
  const setSelectedSetByEx = _setSelectedSetByEx as React.Dispatch<React.SetStateAction<Record<string, number>>>;

  const buildNextSetLabel = (exIdx?: number, completedSetIdx?: number): string => {
    if (typeof exIdx === 'number' && exercises[exIdx]) {
      const ex = exercises[exIdx];
      const workSets = ex.sets.filter((s) => s.status !== 'W');
      const totalSets = workSets.length || ex.sets.length;
      const nextSetNum = typeof completedSetIdx === 'number'
        ? ex.sets.slice(0, completedSetIdx + 1).filter((s) => s.status !== 'W').length + 1
        : ex.sets.filter((s) => s.completed && s.status !== 'W').length + 1;
      if (nextSetNum <= totalSets) {
        const nextSetObj = workSets[nextSetNum - 1] || ex.sets[nextSetNum - 1];
        const wStr = nextSetObj?.weight && String(nextSetObj.weight).trim() !== '' && String(nextSetObj.weight).trim() !== '0'
          ? ` (${nextSetObj.weight} кг)`
          : '';
        return `${ex.name} — подход ${nextSetNum}/${totalSets}${wStr}`;
      }
      const nextEx = exercises.slice(exIdx + 1).find((e) => !e.exerciseCompleted && !e.isCardio);
      if (nextEx) {
        const nextWork = nextEx.sets.filter((s) => s.status !== 'W');
        const firstNext = nextWork[0] || nextEx.sets[0];
        const wStr = firstNext?.weight && String(firstNext.weight).trim() !== '' && String(firstNext.weight).trim() !== '0'
          ? ` (${firstNext.weight} кг)`
          : '';
        return `Далее: ${nextEx.name} — подход 1/${nextWork.length || nextEx.sets.length}${wStr}`;
      }
    }
    return day.title;
  };

  const triggerRestTimer = (seconds: number, nextLabel?: string, baseRestSeconds?: number) => {
    if (seconds <= 0) return;
    const now = Date.now();
    const label = nextLabel || day.title;
    const baseSec = baseRestSeconds && baseRestSeconds > 0 ? baseRestSeconds : seconds;
    lastRestLabelRef.current = label;
    elapsedRestRef.current = 0;
    setRestConfig((prev: any) => ({
      sessionId: (prev?.sessionId || 0) + 1,
      totalSeconds: seconds,
      targetEndMs: now + seconds * 1000,
      startedAtMs: now,
      baseRestSeconds: baseSec,
      nextLabel: label,
    }));
    syncTimer(seconds, seconds, 0, true);
    scheduleRestTimerNotification(seconds, label);
  };

  /**
   * Кнопка "Старт подхода" -> фиксирует, сколько секунд атлет реально отдыхал перед этим сетом,
   * выключает таймер отдыха и включает секундомер времени под нагрузкой (TUT).
   */
  const handleStartSetExecution = (exIdx: number, setIdx: number) => {
    if (prefs.soundEnabled) playUiFeedbackSound('startSet');
    const restedBeforeSet = restActive ? elapsedRestRef.current : undefined;
    elapsedRestRef.current = 0;
    setRestConfig(null);
    syncTimer(0, 0, 0, false);
    cancelRestTimerNotification();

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
      startedAtMs: Date.now(),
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
        ? Math.max(1, Math.floor((Date.now() - activeSetRunner.startedAtMs) / 1000))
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

    triggerRestTimer(getSmartRestSeconds(targetEx.restSeconds, targetEx.sets[setIdx]?.rir, targetEx.sets[setIdx]?.status === 'W'), buildNextSetLabel(exIdx, setIdx), targetEx.restSeconds);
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
    if (Platform.OS !== 'web') void Haptics.impactAsync(nextCompleted ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    const restedSec = nextCompleted && restActive ? elapsedRestRef.current : undefined;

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
      triggerRestTimer(getSmartRestSeconds(targetEx.restSeconds, targetEx.sets[setIdx]?.rir, targetEx.sets[setIdx]?.status === 'W'), buildNextSetLabel(exIdx, setIdx), targetEx.restSeconds);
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
        const rawWorkingWeight = Number(String(ex.sets.find((set) => set.status !== 'W')?.weight ?? '').replace(',', '.'));
        const firstWorkW = Number.isFinite(rawWorkingWeight) && rawWorkingWeight > 0 ? rawWorkingWeight : 0;
        const warmups = buildWarmupSets(firstWorkW, ex.exerciseId, !!ex.usesBodyweight);
        if (warmups.length === 0) return ex;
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

  const runAiDosageForSwappedExercise = async (params: {
    targetExId: string;
    originalTemplateExId?: string;
    oldName: string;
    newName: string;
    muscleGroup: string;
    mode: 'all' | 'remaining';
    remainingSetsCount?: number;
    scope: 'today' | 'program';
    fallbackDosage: {
      targetSets: number;
      targetReps: string;
      restSeconds: number;
      usesBodyweight: boolean;
      weightLabel?: string;
    };
    hasOwnHistory: boolean;
    isCustomAiInput?: boolean;
  }) => {
    const {
      targetExId,
      originalTemplateExId,
      oldName,
      newName,
      muscleGroup,
      mode,
      remainingSetsCount,
      scope,
      fallbackDosage,
      hasOwnHistory,
      isCustomAiInput,
    } = params;

    const historyNote = hasOwnHistory
      ? 'подтянуты прошлые веса именно этого упражнения'
      : 'силовые сброшены с нуля под новое движение';

    try {
      const apiKey = await loadGeminiApiKey();
      if (!apiKey.trim()) {
        setAiTipByEx((prev) => ({
          ...prev,
          [targetExId]: `База: ${mode === 'remaining' && remainingSetsCount ? remainingSetsCount : fallbackDosage.targetSets}×${fallbackDosage.targetReps} · отдых ${formatRestTime(fallbackDosage.restSeconds)} (${historyNote}).`,
        }));
        return;
      }

      setAiTipByEx((prev) => ({
        ...prev,
        [targetExId]: `AI подбирает подходы, повторения и отдых под «${newName}»…`,
      }));

      const model = await loadGeminiModel();
      const ai = await prescribeExerciseDosageWithGemini({
        apiKey,
        preferredModel: model,
        exerciseName: newName,
        replacedFrom: oldName,
        muscleGroup,
        goal: profile.goal,
        mode,
        remainingSetsCount,
      });

      setExercises((prev) =>
        prev.map((ex) => {
          if (ex.exerciseId !== targetExId) return ex;
          let nextSets = ex.sets;
          const anyCompleted = ex.sets.some((st) => st.completed);
          if (mode === 'all' && !anyCompleted && ai.sets !== ex.sets.length) {
            if (ai.sets > ex.sets.length) {
              const extra: PerformedSet[] = Array.from({ length: ai.sets - ex.sets.length }, (_, k) => ({
                id: `${targetExId}_ai_${Date.now()}_${k}`,
                setNumber: ex.sets.length + k + 1,
                weight: '',
                reps: '',
                completed: false,
                status: 'normal',
              }));
              nextSets = [...ex.sets, ...extra];
            } else {
              nextSets = ex.sets.slice(0, ai.sets).map((st, idx) => ({ ...st, setNumber: idx + 1 }));
            }
          }
          const finalName = isCustomAiInput && ai.normalizedName ? ai.normalizedName : ex.name;
          return {
            ...ex,
            name: finalName,
            muscleGroup: ai.muscleGroup || ex.muscleGroup,
            targetReps: ai.targetReps,
            restSeconds: ai.restSeconds,
            sets: nextSets,
          };
        })
      );

      const resolvedFinalName = isCustomAiInput && ai.normalizedName ? ai.normalizedName : newName;
      if (scope === 'program' && originalTemplateExId && onUpdateProgramExerciseName) {
        onUpdateProgramExerciseName(program.id, day.id, originalTemplateExId, resolvedFinalName, {
          targetSets: ai.sets,
          targetReps: ai.targetReps,
          restSeconds: ai.restSeconds,
          usesBodyweight: fallbackDosage.usesBodyweight,
          weightLabel: fallbackDosage.weightLabel,
        });
      }

      setAiTipByEx((prev) => ({
        ...prev,
        [targetExId]: `Дозировка: ${ai.sets}×${ai.targetReps}, отдых ${formatRestTime(ai.restSeconds)} — ${ai.reason} (${historyNote})`,
      }));
    } catch {
      setAiTipByEx((prev) => ({
        ...prev,
        [targetExId]: `База: ${mode === 'remaining' && remainingSetsCount ? remainingSetsCount : fallbackDosage.targetSets}×${fallbackDosage.targetReps} · отдых ${formatRestTime(fallbackDosage.restSeconds)} (${historyNote}).`,
      }));
    }
  };

  const handleSwapExercise = (exIdx: number, newName: string, mode: 'all' | 'remaining' = 'all', isCustomAiInput = false) => {
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    animate();
    const prevList = getPreviousExerciseSets(pastSessions, profile.id, newName);
    const hasOwnHistory = prevList.length > 0;
    const targetEx = exercises[exIdx];
    const oldName = targetEx?.name || '';
    const completedSets = targetEx ? targetEx.sets.filter((st) => st.completed) : [];
    const remainingSets = targetEx ? targetEx.sets.filter((st) => !st.completed) : [];
    const defaultDosage = getDefaultDosageForExercise(newName, profile.goal);
    const resolvedMuscle = inferMuscleGroup(newName, targetEx?.muscleGroup);

    if (mode === 'remaining' && targetEx && completedSets.length > 0 && remainingSets.length > 0) {
      const newExId = `${targetEx.exerciseId}_split_${Date.now()}`;
      const newSets: PerformedSet[] = remainingSets.map((st, sI) => {
        const p = prevList[sI] || prevList[prevList.length - 1];
        return {
          ...st,
          id: `${newExId}_s_${sI + 1}`,
          setNumber: sI + 1,
          completed: false,
          status: 'normal',
          // Никогда не переносим веса/повторы со старого упражнения: либо история нового, либо с нуля!
          weight: p?.weight ? String(p.weight) : '',
          reps: p?.reps ? String(p.reps) : '',
          prevWeight: p?.weight,
          prevReps: p?.reps,
          rir: undefined,
        };
      });
      const splitExercise: PerformedExercise = {
        ...targetEx,
        exerciseId: newExId,
        name: newName,
        muscleGroup: resolvedMuscle,
        targetReps: defaultDosage.targetReps,
        restSeconds: defaultDosage.restSeconds,
        usesBodyweight: defaultDosage.usesBodyweight,
        weightLabel: defaultDosage.weightLabel,
        note: profile.pinnedExerciseNotes?.[newName] || '',
        exerciseCompleted: false,
        sets: newSets,
      };
      setExercises((prev) => {
        const next = [...prev];
        next[exIdx] = {
          ...prev[exIdx],
          sets: completedSets.map((st, i) => ({ ...st, setNumber: i + 1 })),
          exerciseCompleted: true,
        };
        next.splice(exIdx + 1, 0, splitExercise);
        return next;
      });
      setCollapsedExIds((prev) => ({ ...prev, [targetEx.exerciseId]: true, [newExId]: false }));
      setOpenToolsExIdx(null);
      setSwapAiEval(null);
      void runAiDosageForSwappedExercise({
        targetExId: newExId,
        oldName,
        newName,
        muscleGroup: resolvedMuscle,
        mode: 'remaining',
        remainingSetsCount: remainingSets.length,
        scope: 'today',
        fallbackDosage: defaultDosage,
        hasOwnHistory,
        isCustomAiInput,
      });
      return;
    }

    const scope = swapScopeByEx[targetEx?.exerciseId || ''] || 'today';
    const freshExId = `swap_${Date.now()}_${exIdx}`;
    const originalTemplateExId = targetEx?.exerciseId;
    if (scope === 'program' && originalTemplateExId && onUpdateProgramExerciseName) {
      onUpdateProgramExerciseName(program.id, day.id, originalTemplateExId, newName, {
        targetSets: defaultDosage.targetSets,
        targetReps: defaultDosage.targetReps,
        restSeconds: defaultDosage.restSeconds,
        usesBodyweight: defaultDosage.usesBodyweight,
        weightLabel: defaultDosage.weightLabel,
      });
    }

    const freshSets: PerformedSet[] = Array.from({ length: defaultDosage.targetSets }, (_, sI) => {
      const p = prevList[sI] || prevList[prevList.length - 1];
      return {
        id: `${freshExId}_s_${sI + 1}`,
        setNumber: sI + 1,
        // Сброс силовых с нуля, если по новому упражнению ещё нет истории
        weight: p?.weight ? String(p.weight) : '',
        reps: p?.reps ? String(p.reps) : '',
        prevWeight: p?.weight,
        prevReps: p?.reps,
        completed: false,
        status: 'normal',
      };
    });

    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        return {
          ...ex,
          exerciseId: freshExId,
          name: newName,
          muscleGroup: resolvedMuscle,
          targetReps: defaultDosage.targetReps,
          restSeconds: defaultDosage.restSeconds,
          usesBodyweight: defaultDosage.usesBodyweight,
          weightLabel: defaultDosage.weightLabel,
          exerciseCompleted: false,
          note: profile.pinnedExerciseNotes?.[newName] || '',
          sets: freshSets,
        };
      })
    );
    setSelectedSetByEx((prev) => ({ ...prev, [freshExId]: 0 }));
    setOpenToolsExIdx(null);
    setSwapAiEval(null);
    void runAiDosageForSwappedExercise({
      targetExId: freshExId,
      originalTemplateExId,
      oldName,
      newName,
      muscleGroup: resolvedMuscle,
      mode: 'all',
      scope,
      fallbackDosage: defaultDosage,
      hasOwnHistory,
      isCustomAiInput,
    });
  };

  const handleEvaluateSwapAi = async (exIdx: number, cand: string, mode: 'all' | 'remaining') => {
    const ex = exercises[exIdx];
    if (!ex) return;
    const busyKey = `${exIdx}::${cand}`;
    if (swapAiBusyKey === busyKey) return;
    const key = await loadGeminiApiKey();
    if (!key.trim()) {
      setSwapAiEval({
        exIdx,
        cand,
        text: 'Добавь Gemini API-ключ в «Профиль → Ассистент».',
      });
      return;
    }
    setSwapAiBusyKey(busyKey);
    try {
      const model = await loadGeminiModel();
      const completedCount = ex.sets.filter((s) => s.completed).length;
      const remainingCount = ex.sets.filter((s) => !s.completed).length;
      const verdict = await evaluateExerciseSwapWithGemini({
        apiKey: key,
        preferredModel: model,
        fromExercise: ex.name,
        toExercise: cand,
        muscleGroup: inferMuscleGroup(ex.name, ex.muscleGroup),
        mode,
        completedSetsCount: completedCount,
        remainingSetsCount: remainingCount,
      });
      setSwapAiEval({ exIdx, cand, text: verdict });
    } catch (err: any) {
      setSwapAiEval({ exIdx, cand, text: `Ошибка AI: ${err?.message || 'проверь ключ и сеть'}` });
    } finally {
      setSwapAiBusyKey(null);
    }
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

  const toggleExCollapsed = (exId: string) => {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCollapsedExIds((prev) => {
      const willOpen = !!prev[exId];
      const next: Record<string, boolean> = {};
      exercises.forEach((e) => {
        next[e.exerciseId] = willOpen ? e.exerciseId !== exId : true;
      });
      return next;
    });
  };

  const [setUndoToast, setSetUndoToast] = useState<{ message: string; snapshot: typeof exercises } | null>(null);
  const [showRirHint, setShowRirHint] = useState(false);

  const handleUndoLastSet = (exIdx: number) => {
    const prevSnapshot = exercises;
    setSetUndoToast({ message: 'Последний подход отменён', snapshot: prevSnapshot });
    const ex = exercises[exIdx];
    if (!ex) return;
    let lastDoneIdx = -1;
    for (let i = ex.sets.length - 1; i >= 0; i--) {
      if (ex.sets[i].completed) {
        lastDoneIdx = i;
        break;
      }
    }
    if (lastDoneIdx < 0) return;
    if (prefs.soundEnabled) playUiFeedbackSound('tap');
    setExercises((prev) =>
      prev.map((item, idx) => {
        if (idx !== exIdx) return item;
        return {
          ...item,
          exerciseCompleted: false,
          sets: item.sets.map((st, sI) => (sI === lastDoneIdx ? { ...st, completed: false } : st)),
        };
      })
    );
    setRestConfig(null);
    syncTimer(0, 0, 0, false);
    cancelRestTimerNotification();
  };

  const handleQuickCompleteNextSet = (exIdx: number) => {
    const ex = exercises[exIdx];
    if (!ex) return;
    const nextIdx = ex.sets.findIndex((s) => !s.completed);
    if (nextIdx >= 0) {
      animate();
      setCollapsedExIds(() => {
        const nextMap: Record<string, boolean> = {};
        exercises.forEach((item, idx) => {
          nextMap[item.exerciseId] = idx !== exIdx;
        });
        return nextMap;
      });
      setSelectedSetByEx((p) => { const c = { ...p }; delete c[ex.exerciseId]; return c; });
      handleToggleSetComplete(exIdx, nextIdx);
    }
  };

  const handleApplyProgressionWeight = (exIdx: number, nextWeight: number, nextReps: number) => {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setExercises((prev) =>
      prev.map((ex, idx) =>
        idx !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((st) =>
                st.completed || st.status === 'W'
                  ? st
                  : { ...st, weight: String(nextWeight), reps: String(nextReps) }
              ),
            }
      )
    );
  };

  const handleAskExerciseAi = async (exIdx: number, historyLabels: string[]) => {
    const ex = exercises[exIdx];
    if (!ex || aiLoadingEx === ex.exerciseId) return;
    const key = await loadGeminiApiKey();
    if (!key.trim()) {
      setAiTipByEx((prev) => ({
        ...prev,
        [ex.exerciseId]: 'Добавь бесплатный Gemini API-ключ в «Питание → AI → Настройки».',
      }));
      return;
    }
    setAiLoadingEx(ex.exerciseId);
    try {
      const model = await loadGeminiModel();
      const firstWork = ex.sets.find((s) => s.status !== 'W');
      const tip = await askGeminiExerciseProgressionAdvice({
        apiKey: key,
        preferredModel: model,
        exerciseName: ex.name,
        targetReps: ex.targetReps,
        historyLabels,
        currentWeight: firstWork?.weight || '',
      });
      setAiTipByEx((prev) => ({ ...prev, [ex.exerciseId]: tip }));
    } catch (err: any) {
      setAiTipByEx((prev) => ({ ...prev, [ex.exerciseId]: `AI: ${err?.message || 'ошибка сети'}` }));
    } finally {
      setAiLoadingEx(null);
    }
  };

  const isFinishingRef = useRef(false);

  const handleFinish = () => {
    if (isFinishingRef.current) return;
    isFinishingRef.current = true;
    if (prefs.soundEnabled) playUiFeedbackSound('finishSet');
    const totalVolume = calculateSessionVolume(exercises, profile.weight);

    const sessionLog: WorkoutSessionLog = {
      id: 'sess_' + Date.now(),
      profileId: profile.id,
      programId: program.id,
      dayId: day.id,
      dayTitle: day.title,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationSeconds: getCurrentElapsedSeconds(),
      totalVolume: Math.round(totalVolume),
      exercises,
    };

    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    onSaveDraft(null);
    onFinishSession(sessionLog);
  };

  return {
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
  };
}
