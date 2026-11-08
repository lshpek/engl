import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import {
  UserProfile,
  WorkoutSessionLog,
  MuscleGroup,
  ProgramTemplate,
} from '../types';
import { COLORS, FONTS } from '../constants/theme';
import {
  calculateEpley1RM,
  formatRestTime,
  inferMuscleGroup,
  playUiFeedbackSound,
} from '../utils/calculations';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SvgLineChart } from '../components/SvgLineChart';
import { MuscleAnatomyGraphic } from '../components/MuscleAnatomyGraphic';
import { getMondayIso, localIsoDate } from '../utils/week';
import { downsampleChartData, formatChartDateLabel } from '../utils/analytics';
import {
  Trophy,
  Flame,
  Calendar,
  TrendingUp,
  Award,
  Compass,
  Trash2,
} from 'lucide-react-native';

interface Props {
  activeProfile: UserProfile;
  programs: ProgramTemplate[];
  sessions: WorkoutSessionLog[];
  onDeleteSession: (sessionId: string) => void;
}

export const AnalyticsScreen: React.FC<Props> = ({
  activeProfile,
  programs,
  sessions,
  onDeleteSession,
}) => {
  const profileSessions = sessions
    .filter((s) => s.profileId === activeProfile.id)
    .sort(
      (a, b) =>
        new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime()
    );

  const chronologicalSessions = [...profileSessions].reverse();

  const totalWorkouts = profileSessions.length;
  const totalVolumeAllTime = profileSessions.reduce(
    (acc, s) => acc + (s.totalVolume || 0),
    0
  );

  // Лучший рабочий вес и 1ПМ по каждому упражнению
  const bestMap: Record<
    string,
    { max1RM: number; bestWorkWeight: number; bestSet: string; date: string }
  > = {};

  const allExercisesList: string[] = [];
  const addUniqueEx = (name: string) => {
    if (!name.toLowerCase().includes('кардио') && !allExercisesList.includes(name)) {
      allExercisesList.push(name);
    }
  };

  const personalProgram = programs.find((program) => program.id === 'prog_3day_split') || programs[0];
  personalProgram?.days.forEach((day) => day.exercises.forEach((exercise) => addUniqueEx(exercise.name)));

  profileSessions.forEach((sess) => {
    sess.exercises.forEach((ex) => {
      addUniqueEx(ex.name);
      if (ex.isCardio) return;
      ex.sets.forEach((st) => {
        if (!st.completed || st.status === 'W' || st.status === 'drop') return;
        const addedWeight = parseFloat(st.weight.replace(',', '.')) || 0;
        const w = addedWeight + (ex.usesBodyweight ? (ex.bodyWeightAtSession || 0) : 0);
        const r = parseFloat(st.reps.replace(',', '.')) || 0;
        const e1rm = calculateEpley1RM(w, r);
        if (e1rm <= 0) return;

        const current = bestMap[ex.name];
        if (!current || e1rm > current.max1RM) {
          bestMap[ex.name] = {
            max1RM: e1rm,
            bestWorkWeight: w,
            bestSet: `${w} кг × ${r}`,
            date: localIsoDate(new Date(sess.finishedAt)),
          };
        }
      });
    });
  });

  const [selectedExForChart, setSelectedExForChart] = useState<string>(
    allExercisesList[0] || 'Жим гантелей на наклонной скамье 30°'
  );
  const [confirmSession, setConfirmSession] = useState<WorkoutSessionLog | null>(null);
  const [selectedBodyMetric, setSelectedBodyMetric] = useState<'chest' | 'waist' | 'shoulders' | 'biceps' | 'forearm' | 'neck' | 'thigh' | 'calf' | 'hips'>('chest');

  const allSessionDates = chronologicalSessions.map((session) => localIsoDate(new Date(session.finishedAt)));
  const allWeightDates = [...activeProfile.weightHistory].map((entry) => entry.date).sort();
  const showYearInChartLabels = (dates: string[]) => dates.length > 1 && dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
  const sessionLabelsIncludeYear = showYearInChartLabels(allSessionDates);
  const weightLabelsIncludeYear = showYearInChartLabels(allWeightDates);

  const e1rmChartData: { label: string; value: number }[] = [];
  chronologicalSessions.forEach((sess) => {
    const found = sess.exercises.find((e) => e.name === selectedExForChart);
    if (!found) return;
    let sessionMax1RM = 0;
    found.sets.forEach((st) => {
      if (!st.completed || st.status === 'W' || st.status === 'drop') return;
      const addedWeight = parseFloat(st.weight.replace(',', '.')) || 0;
      const w = addedWeight + (found.usesBodyweight ? (found.bodyWeightAtSession || 0) : 0);
      const r = parseFloat(st.reps.replace(',', '.')) || 0;
      const v = calculateEpley1RM(w, r);
      if (v > sessionMax1RM) sessionMax1RM = v;
    });
    if (sessionMax1RM > 0) {
      e1rmChartData.push({
        label: formatChartDateLabel(localIsoDate(new Date(sess.finishedAt)), sessionLabelsIncludeYear),
        value: sessionMax1RM,
      });
    }
  });

  const display1RMChartData = downsampleChartData(e1rmChartData, 80);

  // Keep the entire measurement timeline; only drawing density is reduced for long histories.
  const bodyWeightChartData = downsampleChartData([...activeProfile.weightHistory]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      label: formatChartDateLabel(entry.date, weightLabelsIncludeYear),
      value: entry.weight,
    })), 80);

  const weekStartIso = getMondayIso();
  const todayIso = localIsoDate(new Date());
  const weeklySetsByMuscle: Record<MuscleGroup, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    biceps: 0,
    triceps: 0,
    legs: 0,
    abs: 0,
    cardio: 0,
  };

  profileSessions
    .filter((s) => { const date = localIsoDate(new Date(s.finishedAt)); return date >= weekStartIso && date <= todayIso; })
    .forEach((sess) => {
      sess.exercises.forEach((ex) => {
        if (ex.isCardio) return;
        const m = inferMuscleGroup(ex.name, ex.muscleGroup);
        const workingSets = ex.sets.filter(
          (st) => st.completed && st.status !== 'W'
        ).length;
        weeklySetsByMuscle[m] = (weeklySetsByMuscle[m] || 0) + workingSets;
      });
    });

  const workoutDatesSet = new Set(
    profileSessions.map((s) => localIsoDate(new Date(s.finishedAt)))
  );
  const last28Days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - (27 - i));
    const iso = localIsoDate(d);
    return {
      iso,
      dayNum: d.getDate(),
      active: workoutDatesSet.has(iso),
    };
  });

  const bestRecords = Object.entries(bestMap).sort(
    (a, b) => b[1].max1RM - a[1].max1RM
  );
  const thisWeekSessions = profileSessions.filter((session) => {
    const date = localIsoDate(new Date(session.finishedAt));
    return date >= weekStartIso && date <= todayIso;
  });
  const thisWeekVolume = thisWeekSessions.reduce((sum, session) => sum + (session.totalVolume || 0), 0);
  const thisWeekWorkingSets = Object.values(weeklySetsByMuscle).reduce((sum, count) => sum + count, 0);
  const sessionVolumeChartData = downsampleChartData(chronologicalSessions.map((session) => ({
    label: formatChartDateLabel(localIsoDate(new Date(session.finishedAt)), sessionLabelsIncludeYear),
    value: session.totalVolume || 0,
  })), 80);
  const bodyMeasurementHistory = [...(activeProfile.measurementsHistory || [])].sort((a, b) => a.date.localeCompare(b.date));
  const measurementDates = bodyMeasurementHistory.map((entry) => entry.date);
  const measurementLabelsIncludeYear = showYearInChartLabels(measurementDates);
  const measurementLabels: Record<typeof selectedBodyMetric, string> = { chest: 'Грудь', waist: 'Талия', shoulders: 'Плечи', biceps: 'Бицепс', forearm: 'Предплечье', neck: 'Шея', thigh: 'Бедро', calf: 'Икра', hips: 'Таз' };
  const measurementChart = (key: typeof selectedBodyMetric) => downsampleChartData(bodyMeasurementHistory
    .filter((entry) => typeof entry[key] === 'number' && Number(entry[key]) > 0)
    .map((entry) => ({ label: formatChartDateLabel(entry.date, measurementLabelsIncludeYear), value: Number(entry[key]) })), 80);

  const curWeight = activeProfile.weight || 72;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>
        ПРОГРЕССИЯ И АНАТОМИЯ • {activeProfile.name.toUpperCase()}
      </Text>

      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Flame size={15} color={COLORS.neon} />
          <Text style={styles.kpiValue}>{totalWorkouts}</Text>
          <Text style={styles.kpiLabel}>Сессий</Text>
        </View>

        <View style={styles.kpiCard}>
          <TrendingUp size={15} color={COLORS.cyan} />
          <Text style={styles.kpiValue}>
            {Math.round(totalVolumeAllTime).toLocaleString('ru-RU')} кг
          </Text>
          <Text style={styles.kpiLabel}>Объём работы</Text>
        </View>

        <View style={styles.kpiCard}>
          <Award size={15} color={COLORS.gold} />
          <Text style={styles.kpiValue}>{curWeight} кг</Text>
          <Text style={styles.kpiLabel}>Текущий вес</Text>
        </View>
      </View>

      <View style={styles.weekPerformanceCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.weekPerformanceEyebrow}>ТЕКУЩАЯ НЕДЕЛЯ · С ПОНЕДЕЛЬНИКА</Text>
          <Text style={styles.weekPerformanceTitle}>{thisWeekSessions.length} тренировок · {thisWeekWorkingSets} рабочих подходов</Text>
          <Text style={styles.weekPerformanceSub}>Объём: {Math.round(thisWeekVolume).toLocaleString('ru-RU')} кг. При смене календарной недели этот блок начнёт новый подсчёт; архив и рекорды не сбрасываются.</Text>
        </View>
      </View>

      <View style={styles.reboundCard}>
        <View style={styles.reboundHeader}>
          <TrendingUp size={14} color={COLORS.cyan} />
          <Text style={styles.reboundTitle}>КАК ЧИТАТЬ ОБЪЁМ РАБОТЫ</Text>
        </View>
        <Text style={styles.reboundDesc}>
          Объём работы — сумма нагрузки × повторения во всех выполненных подходах. Если вводишь вес одной гантели или одной руки, расчёт учитывает обе стороны. Для подтягиваний и брусьев добавляется масса тела и дополнительное отягощение. Это показатель выполненной работы, а не масса набранных мышц.
        </Text>
      </View>

      <MuscleAnatomyGraphic weeklySetsByMuscle={weeklySetsByMuscle} />

      <View style={styles.matrixCard}>
        <View style={styles.matrixHeader}>
          <Compass size={14} color={COLORS.neon} />
          <View style={{ flex: 1 }}>
            <Text style={styles.matrixTitle}>ТВОИ СТАРТОВЫЕ РАБОЧИЕ ПОКАЗАТЕЛИ</Text>
            <Text style={styles.matrixSub}>Это введённая тобой база для новых тренировок. Пустые значения заполни после выполнения упражнения.</Text>
          </View>
        </View>
        <View style={styles.tableHeadRow}>
          <Text style={[styles.thText, { flex: 1.5 }]}>УПРАЖНЕНИЕ</Text>
          <Text style={[styles.thText, { width: 64, textAlign: 'center' }]}>ВЕС</Text>
          <Text style={[styles.thText, { width: 50, textAlign: 'right' }]}>ПОВТ.</Text>
        </View>
        {(personalProgram?.days || []).flatMap((day) => day.exercises.filter((exercise) => !exercise.isCardio)).map((exercise) => (
          <TouchableOpacity
            key={exercise.id}
            style={[styles.tableDataRow, selectedExForChart === exercise.name && styles.tableDataRowSelected]}
            onPress={() => { playUiFeedbackSound('tap'); setSelectedExForChart(exercise.name); }}
          >
            <Text style={[styles.tdName, { flex: 1.5 }]} numberOfLines={2}>{exercise.name}</Text>
            <Text style={[styles.tdVal, { width: 64 }]}>
              {exercise.usesBodyweight ? 'Свой вес' : exercise.defaultWeight !== undefined ? `${exercise.defaultWeight} ${exercise.weightLabel || 'кг'}` : '—'}
            </Text>
            <Text style={[styles.tdVal, { width: 50, textAlign: 'right' }]}>{exercise.baselineReps || exercise.defaultReps || '—'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <SvgLineChart
        title={`ИСТОРИЯ РАБОЧИХ ПОКАЗАТЕЛЕЙ: ${selectedExForChart.toUpperCase()}`}
        unit="кг"
        data={display1RMChartData}
        accentColor={COLORS.neon}
      />

      <SvgLineChart
        title="ДИНАМИКА ВЕСА ТЕЛА · ФАКТИЧЕСКИЕ ЗАМЕРЫ"
        unit="кг"
        data={bodyWeightChartData}
        accentColor={COLORS.success}
      />

      <SvgLineChart
        title="ОБЪЁМ ВЫПОЛНЕННОЙ РАБОТЫ ПО ТРЕНИРОВКАМ"
        unit="кг"
        data={sessionVolumeChartData}
        accentColor={COLORS.cyan}
      />
      {bodyMeasurementHistory.length > 0 && (
        <View style={styles.measurementAnalyticsCard}>
          <Text style={styles.measurementAnalyticsTitle}>ИСТОРИЯ ОБХВАТОВ · ВСЕ ЗАМЕРЫ</Text>
          <View style={styles.metricSelector}>
            {(Object.keys(measurementLabels) as (keyof typeof measurementLabels)[]).map((key) => (
              <TouchableOpacity
                key={key}
                onPress={() => setSelectedBodyMetric(key)}
                style={[styles.metricChip, selectedBodyMetric === key && styles.metricChipActive]}
              >
                <Text style={[styles.metricChipText, selectedBodyMetric === key && styles.metricChipTextActive]}>{measurementLabels[key]}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <SvgLineChart
            title={`${measurementLabels[selectedBodyMetric].toUpperCase()} · ИСТОРИЯ`}
            unit="см"
            data={measurementChart(selectedBodyMetric)}
            accentColor={COLORS.cyan}
          />
          <Text style={styles.measurementAnalyticsFootnote}>График строится только по сохранённым измерениям. Пропущенные даты не интерполируются.</Text>
        </View>
      )}

      <View style={styles.heatmapCard}>
        <Text style={styles.heatmapTitle}>
          МАТРИЦА ДИСЦИПЛИНЫ (28 ДНЕЙ)
        </Text>
        <View style={styles.heatmapGrid}>
          {last28Days.map((item) => (
            <View
              key={item.iso}
              style={[
                styles.heatCell,
                item.active && styles.heatCellActive,
              ]}
            >
              <Text
                style={[
                  styles.heatCellText,
                  item.active && { color: '#050A14', fontWeight: '900' },
                ]}
              >
                {item.dayNum}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <Text style={styles.sectionTitle}>ЛИЧНЫЕ РЕКОРДЫ · РАСЧЁТНЫЙ 1ПМ</Text>
      {bestRecords.length === 0 ? (
        <View style={styles.emptyCard}>
          <Trophy size={18} color={COLORS.textMuted} />
          <Text style={styles.emptySub}>
            Рекорды появятся после отметки выполненных рабочих подходов. 1ПМ здесь — расчётная оценка по весу и повторениям, а не проверка максимума.
          </Text>
        </View>
      ) : (
        <View style={styles.recordsList}>
          {bestRecords.map(([exName, rec]) => (
            <View key={exName} style={styles.recordRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.recName}>{exName}</Text>
                <Text style={styles.recSub}>
                  Лучший сет: {rec.bestSet} ({rec.date})
                </Text>
              </View>
              <View style={styles.oneRmBadge}>
                <Text style={styles.oneRmLabel}>1ПМ</Text>
                <Text style={styles.oneRmValue}>{rec.max1RM} кг</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
        АРХИВ ТРЕНИРОВОК
      </Text>
      {profileSessions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Calendar size={18} color={COLORS.textMuted} />
          <Text style={styles.emptySub}>Архив сессий пуст.</Text>
        </View>
      ) : (
        <View style={styles.sessionsList}>
          {profileSessions.map((sess) => (
            <View key={sess.id} style={styles.sessionCard}>
              <View style={styles.sessionHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sessionTitle}>{sess.dayTitle}</Text>
                  <Text style={styles.sessionDate}>{new Date(sess.finishedAt).toLocaleDateString('ru-RU')}</Text>
                </View>
                <TouchableOpacity style={styles.deleteSessionBtn} onPress={() => setConfirmSession(sess)}>
                  <Trash2 size={13} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
              <Text style={styles.sessionStats}>
                Время: {formatRestTime(sess.durationSeconds)} • Объём:{' '}
                <Text style={{ color: COLORS.neon }}>{sess.totalVolume} кг</Text>
              </Text>
              {sess.exercises.map((ex) => {
                const doneSets = ex.sets.filter((set) => set.completed && set.status !== 'W');
                if (doneSets.length === 0 && !ex.exerciseCompleted) return null;
                return (
                  <Text key={ex.exerciseId} style={styles.sessionExLine}>
                    • {ex.exerciseCompleted ? '✓ ' : ''}{ex.name}{doneSets.length ? `: ${doneSets.map((set) => `${set.weight}×${set.reps}`).join(', ')}` : ' — отмечено выполненным'}
                  </Text>
                );
              })}
            </View>
          ))}
        </View>
      )}
      <ConfirmDialog
        visible={!!confirmSession}
        title="Удалить тренировку из архива?"
        message={confirmSession ? `Запись «${confirmSession.dayTitle}» от ${new Date(confirmSession.finishedAt).toLocaleDateString('ru-RU')} будет удалена. Личные рекорды пересчитаются по оставшимся тренировкам.` : ''}
        onCancel={() => setConfirmSession(null)}
        onConfirm={() => { if (confirmSession) onDeleteSession(confirmSession.id); setConfirmSession(null); }}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  content: {
    padding: 12,
    paddingBottom: 40,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
    marginBottom: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    gap: 2,
  },
  kpiValue: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  kpiLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  reboundCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    borderRadius: 16,
    padding: 13,
    marginBottom: 14,
  },
  reboundHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  reboundTitle: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  reboundDesc: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 10,
  },
  goldBold: {
    color: COLORS.gold,
    fontWeight: '900',
  },
  neonBold: {
    color: COLORS.neon,
    fontWeight: '900',
  },
  weightProjRow: {
    flexDirection: 'row',
    gap: 6,
  },
  weightProjBox: {
    flex: 1,
    backgroundColor: COLORS.bgElevated,
    borderRadius: 9,
    paddingVertical: 7,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  weightProjLabel: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  weightProjVal: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '900',
    fontFamily: FONTS.mono,
    marginTop: 2,
  },
  matrixCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
  },
  matrixHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginBottom: 10,
  },
  matrixTitle: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  matrixSub: {
    color: COLORS.textSecondary,
    fontSize: 9,
    marginTop: 2,
  },
  tableHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 4,
  },
  thText: {
    color: COLORS.textMuted,
    fontSize: 8,
    fontWeight: '900',
  },
  tableDataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  tableDataRowSelected: {
    backgroundColor: COLORS.bgElevated,
    borderColor: COLORS.neon,
  },
  tdName: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  tdUnit: {
    color: COLORS.textMuted,
    fontSize: 9,
  },
  tdVal: {
    width: 46,
    textAlign: 'center',
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  measurementAnalyticsCard: { backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 12, marginBottom: 14 },
  measurementAnalyticsTitle: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '900', letterSpacing: 0.6, marginBottom: 10 },
  metricSelector: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  metricChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: 'rgba(148,163,184,0.08)', borderWidth: 1, borderColor: COLORS.border },
  metricChipActive: { backgroundColor: 'rgba(56,189,248,0.16)', borderColor: COLORS.neon },
  metricChipText: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '700' },
  metricChipTextActive: { color: COLORS.neon },
  measurementAnalyticsFootnote: { color: COLORS.textMuted, fontSize: 9, lineHeight: 13, marginTop: -4 },
  weekPerformanceCard: { flexDirection: 'row', backgroundColor: '#0B1930', borderWidth: 1, borderColor: '#1D3A5D', borderRadius: 14, padding: 12, marginBottom: 12 },
  weekPerformanceEyebrow: { color: COLORS.cyan, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  weekPerformanceTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '900', marginTop: 5 },
  weekPerformanceSub: { color: COLORS.textSecondary, fontSize: 9, lineHeight: 14, marginTop: 5 },
  heatmapCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 13,
    marginBottom: 16,
  },
  heatmapTitle: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  heatmapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  heatCell: {
    width: 34,
    height: 30,
    borderRadius: 7,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatCellActive: {
    backgroundColor: COLORS.neon,
    borderColor: COLORS.neon,
  },
  heatCellText: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontFamily: FONTS.mono,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 15,
    alignItems: 'center',
    gap: 6,
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    textAlign: 'center',
  },
  recordsList: {
    gap: 7,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 11,
    gap: 10,
  },
  recName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  recSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
    fontFamily: FONTS.mono,
  },
  oneRmBadge: {
    backgroundColor: COLORS.neonDim,
    borderWidth: 1,
    borderColor: COLORS.neon,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignItems: 'center',
  },
  oneRmLabel: {
    color: COLORS.neon,
    fontSize: 8,
    fontWeight: '900',
  },
  oneRmValue: {
    color: COLORS.neon,
    fontSize: 12,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  sessionsList: {
    gap: 8,
  },
  sessionCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 12,
  },
  deleteSessionBtn: { width: 30, height: 30, borderRadius: 8, backgroundColor: COLORS.dangerDim, alignItems: 'center', justifyContent: 'center' },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  sessionTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  sessionDate: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontFamily: FONTS.mono,
  },
  sessionStats: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
  },
  sessionExLine: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
});
