import { useMemo } from 'react';
import {
  ExerciseTemplate,
  MuscleGroup,
  ProgramTemplate,
  UserProfile,
  WorkoutSessionLog,
} from '../../types';
import {
  estimateOneRepMax,
  inferMuscleGroup,
} from '../../utils/calculations';
import { getMondayIso, localIsoDate } from '../../utils/week';
import { addMovingAverage, downsampleChartData, formatChartDateLabel } from '../../utils/analytics';

interface UseAnalyticsChartsParams {
  activeProfile: UserProfile;
  programs: ProgramTemplate[];
  onUpdatePrograms: (programs: ProgramTemplate[]) => void;
  chronologicalSessions: WorkoutSessionLog[];
  profileSessions: WorkoutSessionLog[];
  personalProgram: ProgramTemplate | undefined;
  allExercisesList: string[];
  bestMap: Record<string, { bestWorkWeight: number; bestSet: string; date: string }>;
  selectedExForChart: string;
  exChartMode: 'weight' | '1rm';
  muscleRange: 7 | 30;
  setStarterExpanded: (v: boolean) => void;
  setEditingStarterKey: (k: string | null) => void;
  starterWeightDraft: string;
  setStarterWeightDraft: (v: string) => void;
  starterRepsDraft: string;
  setStarterRepsDraft: (v: string) => void;
}

export function useAnalyticsCharts({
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
}: UseAnalyticsChartsParams) {
  const displayWorkWeightChartData = useMemo(() => {
    const allSessionDates = chronologicalSessions.map((session) => localIsoDate(new Date(session.finishedAt)));
    const includeYear = allSessionDates.length > 1 && allSessionDates[0].slice(0, 4) !== allSessionDates[allSessionDates.length - 1].slice(0, 4);
    const pts: { label: string; value: number }[] = [];
    chronologicalSessions.forEach((sess) => {
      const found = sess.exercises.find((e) => e.name === selectedExForChart);
      if (!found) return;
      let sessionMaxWeight = 0;
      found.sets.forEach((st) => {
        if (!st.completed || st.status === 'W' || st.status === 'drop') return;
        const addedWeight = parseFloat(st.weight.replace(',', '.')) || 0;
        const w = addedWeight + (found.usesBodyweight ? (found.bodyWeightAtSession || 0) : 0);
        const r = parseFloat(st.reps.replace(',', '.')) || 0;
        if (r > 0) {
          const metricVal = exChartMode === '1rm' ? estimateOneRepMax(w, r) : w;
          if (metricVal > sessionMaxWeight) sessionMaxWeight = metricVal;
        }
      });
      if (sessionMaxWeight > 0) {
        pts.push({
          label: formatChartDateLabel(localIsoDate(new Date(sess.finishedAt)), includeYear),
          value: sessionMaxWeight,
        });
      }
    });
    return downsampleChartData(pts, 80);
  }, [chronologicalSessions, selectedExForChart, exChartMode]);

  const bodyWeightChartData = useMemo(() => {
    const sorted = [...activeProfile.weightHistory].sort((a, b) => a.date.localeCompare(b.date));
    const includeYear = sorted.length > 1 && sorted[0].date.slice(0, 4) !== sorted[sorted.length - 1].date.slice(0, 4);
    // Сначала тренд по полным данным (окно 7 замеров), затем прореживание:
    // LTTB возвращает исходные объекты точек, поэтому поле trend сохраняется.
    const withTrend = addMovingAverage(sorted.map((entry) => ({
      label: formatChartDateLabel(entry.date, includeYear),
      value: entry.weight,
    })), 7);
    return downsampleChartData(withTrend, 80);
  }, [activeProfile.weightHistory]);

  const weekStartIso = useMemo(() => getMondayIso(), []);
  const todayIso = useMemo(() => localIsoDate(new Date()), []);
  const weeklySetsByMuscle = useMemo<Record<MuscleGroup, number>>(() => {
    const setsByM: Record<MuscleGroup, number> = {
      chest: 0,
      back: 0,
      shoulders: 0,
      biceps: 0,
      triceps: 0,
      legs: 0,
      abs: 0,
      cardio: 0,
    };
    const muscleRangeStartDate = new Date(`${todayIso}T12:00:00`);
    muscleRangeStartDate.setDate(muscleRangeStartDate.getDate() - (muscleRange - 1));
    const muscleRangeStartIso = localIsoDate(muscleRangeStartDate);

    profileSessions
      .filter((s) => { const date = localIsoDate(new Date(s.finishedAt)); return date >= muscleRangeStartIso && date <= todayIso; })
      .forEach((sess) => {
        sess.exercises.forEach((ex) => {
          if (ex.isCardio) return;
          const m = inferMuscleGroup(ex.name, ex.muscleGroup);
          const workingSets = ex.sets.filter(
            (st) => st.completed && st.status !== 'W'
          ).length;
          setsByM[m] = (setsByM[m] || 0) + workingSets;
        });
      });
    return setsByM;
  }, [profileSessions, muscleRange, todayIso]);

  const bestRecords = useMemo(() => Object.entries(bestMap).filter(([name]) => allExercisesList.includes(name)).sort(
    (a, b) => b[1].bestWorkWeight - a[1].bestWorkWeight
  ), [bestMap, allExercisesList]);

  const { thisWeekSessions, thisWeekVolume, thisWeekWorkingSets } = useMemo(() => {
    const wSessions = profileSessions.filter((session) => {
      const date = localIsoDate(new Date(session.finishedAt));
      return date >= weekStartIso && date <= todayIso;
    });
    const wVol = wSessions.reduce((sum, session) => sum + (session.totalVolume || 0), 0);
    const wSets = wSessions.reduce((sum, session) => sum + session.exercises.reduce((exerciseSum, exercise) => exerciseSum + (exercise.isCardio ? 0 : exercise.sets.filter((set) => set.completed && set.status !== 'W').length), 0), 0);
    return { thisWeekSessions: wSessions, thisWeekVolume: wVol, thisWeekWorkingSets: wSets };
  }, [profileSessions, weekStartIso, todayIso]);

  const curWeight = activeProfile.weight || 70;
  const starterExercises = useMemo(() => (personalProgram?.days || []).flatMap((day) => day.exercises.filter((exercise) => !exercise.isCardio).map((exercise) => ({ ...exercise, dayId: day.id })))
    .filter((exercise, index, array) => array.findIndex((candidate) => candidate.name.trim().toLocaleLowerCase('ru-RU') === exercise.name.trim().toLocaleLowerCase('ru-RU')) === index), [personalProgram]);

  const beginStarterEdit = (exercise: ExerciseTemplate & { dayId: string }) => {
    setStarterExpanded(true);
    setEditingStarterKey(`${exercise.dayId}::${exercise.id}`);
    setStarterWeightDraft(String(exercise.defaultWeight ?? ''));
    setStarterRepsDraft(String(exercise.baselineReps || exercise.defaultReps || ''));
  };

  const saveStarterEdit = (dayId: string, exerciseId: string) => {
    const cleanedWeight = starterWeightDraft.trim().replace(',', '.');
    if (cleanedWeight && (!Number.isFinite(Number(cleanedWeight)) || Number(cleanedWeight) < 0)) return;
    const updatedPrograms = programs.map((program) => program.id !== personalProgram?.id ? program : ({
      ...program,
      days: program.days.map((day) => day.id !== dayId ? day : ({
        ...day,
        exercises: day.exercises.map((exercise) => exercise.id !== exerciseId ? exercise : ({
          ...exercise,
          defaultWeight: cleanedWeight,
          defaultReps: starterRepsDraft.trim(),
          baselineReps: starterRepsDraft.trim(),
        })),
      })),
    }));
    onUpdatePrograms(updatedPrograms);
    setEditingStarterKey(null);
  };

  const adherenceWeeks = useMemo(() => Array.from({ length: 4 }, (_, index) => {
    const monday = new Date(`${weekStartIso}T12:00:00`);
    monday.setDate(monday.getDate() - (3 - index) * 7);
    const start = localIsoDate(monday);
    const sunday = new Date(monday);
    sunday.setDate(sunday.getDate() + 6);
    const end = localIsoDate(sunday);
    const actual = personalProgram ? profileSessions.filter((session) => session.programId === personalProgram.id && localIsoDate(new Date(session.finishedAt)) >= start && localIsoDate(new Date(session.finishedAt)) <= end).length : 0;
    const target = personalProgram?.days.length || 0;
    return { start, actual, target, percent: target > 0 ? Math.min(100, Math.round(actual / target * 100)) : 0 };
  }), [weekStartIso, personalProgram, profileSessions]);


  return {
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
  };
}
