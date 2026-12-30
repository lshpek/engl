import React, { useMemo, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Award, CheckCircle2, Clock, Dumbbell, Flame, TrendingDown, TrendingUp, Trophy, X } from 'lucide-react-native';
import {
  COLORS,
  FONTS,
  MUSCLE_LABELS,
  getIconCircleStyle,
  getSheetContour,
  useThemeStyles,
} from '../constants/theme';
import { MuscleGroup, WorkoutSessionLog } from '../types';
import { estimateOneRepMax, inferMuscleGroup } from '../utils/calculations';
import { useSheetAnimation } from './ScreenReveal';

interface Props {
  session: WorkoutSessionLog | null;
  pastSessions: WorkoutSessionLog[];
  onClose: () => void;
}

interface PrHit {
  exerciseName: string;
  bestSet: string;
  e1rm: number;
  prevBestE1rm: number;
}

export const PostWorkoutSummaryModal: React.FC<Props> = React.memo(({
  session,
  pastSessions,
  onClose,
}) => {
  const styles = useThemeStyles(createStyles);
  const lastSessionRef = useRef<WorkoutSessionLog | null>(session);
  if (session) lastSessionRef.current = session;
  const activeSession = session || lastSessionRef.current;
  const { mounted, anim } = useSheetAnimation(Boolean(session));

  const summary = useMemo(() => {
    if (!activeSession) return null;

    const priorForProfile = pastSessions.filter(
      (s) => s.profileId === activeSession.profileId && s.id !== activeSession.id
    );

    // Duration in minutes
    const startMs = new Date(activeSession.startedAt).getTime();
    const endMs = new Date(activeSession.finishedAt).getTime();
    const durationMin = Math.max(1, Math.round((endMs - startMs) / 60000));

    // Working sets & muscle map
    let completedSets = 0;
    const muscleCounts: Partial<Record<MuscleGroup, number>> = {};

    activeSession.exercises.forEach((ex) => {
      if (ex.isCardio) return;
      const done = ex.sets.filter((st) => st.completed && st.status !== 'W').length;
      completedSets += done;
      if (done > 0) {
        const m = inferMuscleGroup(ex.name, ex.muscleGroup);
        muscleCounts[m] = (muscleCounts[m] || 0) + done;
      }
    });

    // Previous session of the same day for tonnage delta
    const prevSameDay = priorForProfile
      .filter((s) => s.dayId === activeSession.dayId || s.dayTitle === activeSession.dayTitle)
      .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime())[0];

    const curVol = Math.round(activeSession.totalVolume || 0);
    const prevVol = prevSameDay ? Math.round(prevSameDay.totalVolume || 0) : null;
    const volDelta = prevVol !== null ? curVol - prevVol : null;
    const volDeltaPct =
      prevVol && prevVol > 0 && volDelta !== null
        ? Number(((volDelta / prevVol) * 100).toFixed(1))
        : null;

    // Historical best e1RM per exercise
    const histBestE1rm: Record<string, number> = {};
    priorForProfile.forEach((s) => {
      s.exercises.forEach((ex) => {
        if (ex.isCardio) return;
        ex.sets.forEach((st) => {
          if (!st.completed || st.status === 'W' || st.status === 'drop') return;
          const added = parseFloat(st.weight.replace(',', '.')) || 0;
          const w = added + (ex.usesBodyweight ? ex.bodyWeightAtSession || 0 : 0);
          const r = parseFloat(st.reps.replace(',', '.')) || 0;
          if (w > 0 && r > 0) {
            const e1 = estimateOneRepMax(w, r);
            if (!histBestE1rm[ex.name] || e1 > histBestE1rm[ex.name]) {
              histBestE1rm[ex.name] = e1;
            }
          }
        });
      });
    });

    // Detect PRs in current session
    const prs: PrHit[] = [];
    activeSession.exercises.forEach((ex) => {
      if (ex.isCardio) return;
      let bestE1 = 0;
      let bestSetStr = '';
      ex.sets.forEach((st) => {
        if (!st.completed || st.status === 'W' || st.status === 'drop') return;
        const added = parseFloat(st.weight.replace(',', '.')) || 0;
        const w = added + (ex.usesBodyweight ? ex.bodyWeightAtSession || 0 : 0);
        const r = parseFloat(st.reps.replace(',', '.')) || 0;
        if (w > 0 && r > 0) {
          const e1 = estimateOneRepMax(w, r);
          if (e1 > bestE1) {
            bestE1 = e1;
            bestSetStr = `${w} кг × ${r}`;
          }
        }
      });
      const prevBest = histBestE1rm[ex.name] || 0;
      if (bestE1 > 0 && prevBest > 0 && bestE1 > prevBest + 0.4) {
        prs.push({
          exerciseName: ex.name,
          bestSet: bestSetStr,
          e1rm: Math.round(bestE1 * 10) / 10,
          prevBestE1rm: Math.round(prevBest * 10) / 10,
        });
      }
    });

    const musclesSorted = (Object.entries(muscleCounts) as [MuscleGroup, number][])
      .sort((a, b) => b[1] - a[1]);

    return {
      durationMin,
      completedSets,
      curVol,
      volDelta,
      volDeltaPct,
      prs,
      musclesSorted,
    };
  }, [activeSession, pastSessions]);

  if (!mounted || !activeSession || !summary) return null;

  return (
    <Modal statusBarTranslucent visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          style={[
            styles.card,
            {
              opacity: anim,
              transform: [
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1],
                  }),
                },
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [18, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.topGlow} />

          <View style={styles.headerRow}>
            <View style={styles.crownBadge}>
              <Trophy size={18} color={COLORS.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>Тренировка завершена</Text>
              <Text style={styles.title} numberOfLines={1}>
                {activeSession.dayTitle}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.75}>
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
            {/* Hero KPI Strip */}
            <View style={styles.kpiStrip}>
              <View style={styles.kpiCell}>
                <Clock size={14} color={COLORS.cyan} />
                <Text style={styles.kpiVal}>{summary.durationMin} мин</Text>
                <Text style={styles.kpiLbl}>Время</Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiCell}>
                <Dumbbell size={14} color={COLORS.neon} />
                <Text style={styles.kpiVal}>{summary.completedSets}</Text>
                <Text style={styles.kpiLbl}>Рабочих сетов</Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiCell}>
                <Flame size={14} color={COLORS.gold} />
                <Text style={[styles.kpiVal, { color: COLORS.gold }]}>
                  {summary.curVol.toLocaleString('ru-RU')}
                </Text>
                <Text style={styles.kpiLbl}>Тоннаж, кг</Text>
              </View>
            </View>

            {/* Tonnage comparison vs previous session */}
            <View style={styles.deltaCard}>
              <View style={styles.deltaLeft}>
                {summary.volDelta === null ? (
                  <Award size={15} color={COLORS.cyan} />
                ) : summary.volDelta >= 0 ? (
                  <TrendingUp size={15} color={COLORS.success} />
                ) : (
                  <TrendingDown size={15} color={COLORS.warning} />
                )}
                <Text style={styles.deltaLabel}>
                  {summary.volDelta === null
                    ? 'Базовая точка для этого дня зафиксирована'
                    : 'Сравнение с прошлой сессией'}
                </Text>
              </View>
              {summary.volDelta !== null && (
                <View
                  style={[
                    styles.deltaPill,
                    {
                      backgroundColor:
                        summary.volDelta >= 0
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(245, 158, 11, 0.14)',
                      borderColor:
                        summary.volDelta >= 0
                          ? 'rgba(16, 185, 129, 0.32)'
                          : 'rgba(245, 158, 11, 0.32)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.deltaPillText,
                      { color: summary.volDelta >= 0 ? COLORS.success : COLORS.warning },
                    ]}
                  >
                    {summary.volDelta >= 0 ? '+' : ''}
                    {summary.volDelta.toLocaleString('ru-RU')} кг
                    {summary.volDeltaPct !== null
                      ? ` (${summary.volDeltaPct >= 0 ? '+' : ''}${summary.volDeltaPct}%)`
                      : ''}
                  </Text>
                </View>
              )}
            </View>

            {/* Personal Records block */}
            {summary.prs.length > 0 && (
              <View style={styles.prBox}>
                <View style={styles.prHeader}>
                  <Trophy size={13} color={COLORS.gold} />
                  <Text style={styles.prHeaderText}>
                    Новые рекорды силы ({summary.prs.length})
                  </Text>
                </View>
                {summary.prs.slice(0, 4).map((pr, idx) => (
                  <View
                    key={pr.exerciseName}
                    style={[styles.prRow, idx < Math.min(4, summary.prs.length) - 1 && styles.prRowBorder]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prName} numberOfLines={1}>
                        {pr.exerciseName}
                      </Text>
                      <Text style={styles.prSub}>
                        Лучший подход: {pr.bestSet}
                      </Text>
                    </View>
                    <View style={styles.prBadge}>
                      <Text style={styles.prBadgeVal}>1RM {pr.e1rm} кг</Text>
                      <Text style={styles.prBadgeDelta}>
                        +{(pr.e1rm - pr.prevBestE1rm).toFixed(1)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Worked muscle groups */}
            {summary.musclesSorted.length > 0 && (
              <View style={styles.musclesSection}>
                <Text style={styles.musclesEyebrow}>Проработанные мышцы</Text>
                <View style={styles.musclesWrap}>
                  {summary.musclesSorted.map(([m, count]) => (
                    <View key={m} style={styles.muscleChip}>
                      <Text style={styles.muscleChipName}>{MUSCLE_LABELS[m] || m}</Text>
                      <Text style={styles.muscleChipCount}>{count} сет.</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </ScrollView>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.85}>
            <CheckCircle2 size={16} color={COLORS.onAccent} />
            <Text style={styles.doneBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Перейти к прогрессии</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
});

const createStyles = () => {
  const isLightTheme =
    String(COLORS.bgDeep || '').toLowerCase().startsWith('#f') ||
    String(COLORS.bgDeep || '').toLowerCase().startsWith('#e');
  const solidSheetBg = COLORS.bgSheet;
  const solidCardBg = COLORS.bgCard;
  const solidInputBg = COLORS.bgInput;

  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    card: {
      width: '100%',
      maxWidth: 380,
      maxHeight: '84%',
      backgroundColor: solidSheetBg,
      borderRadius: 24,
      ...getSheetContour(true),
      padding: 16,
      overflow: 'hidden',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.6,
      shadowRadius: 24,
      elevation: 18,
    },
    topGlow: {
      position: 'absolute',
      top: 0,
      left: 24,
      right: 24,
      height: 1.5,
      backgroundColor: 'rgba(229, 192, 123, 0.55)',
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 14,
    },
    crownBadge: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(229, 192, 123, 0.14)',
      borderWidth: 1,
      borderColor: 'rgba(229, 192, 123, 0.32)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    eyebrow: {
      color: COLORS.gold,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 0.15,
    },
    title: {
      color: COLORS.textPrimary,
      fontSize: 16,
      fontWeight: '700',
      fontFamily: FONTS.sans,
      marginTop: 1,
    },
    closeBtn: {
      ...getIconCircleStyle(36),
    },
    body: {
      flexShrink: 1,
    },
    bodyContent: {
      gap: 10,
      paddingBottom: 12,
    },
    kpiStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: solidCardBg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      paddingVertical: 13,
      paddingHorizontal: 6,
    },
    kpiCell: {
      flex: 1,
      alignItems: 'center',
      gap: 3,
    },
    kpiDivider: {
      width: StyleSheet.hairlineWidth,
      height: 32,
      backgroundColor: COLORS.bgElevated,
    },
    kpiVal: {
      color: COLORS.textPrimary,
      fontSize: 16,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    kpiLbl: {
      color: COLORS.textMuted,
      fontSize: 10.5,
      fontWeight: '600',
    },
    deltaCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      backgroundColor: solidCardBg,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    deltaLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    deltaLabel: {
      flex: 1,
      color: COLORS.textSecondary,
      fontSize: 11.5,
      fontWeight: '600',
    },
    deltaPill: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
    },
    deltaPillText: {
      fontSize: 11,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    prBox: {
      backgroundColor: 'rgba(229, 192, 123, 0.07)',
      borderRadius: 16,
      borderWidth: 1,
      borderColor: 'rgba(229, 192, 123, 0.25)',
      overflow: 'hidden',
    },
    prHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: 'rgba(229, 192, 123, 0.18)',
    },
    prHeaderText: {
      color: COLORS.gold,
      fontSize: 10.5,
      fontWeight: '600',
      letterSpacing: 0.6,
    },
    prRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    prRowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    prName: {
      color: COLORS.textPrimary,
      fontSize: 12.5,
      fontWeight: '600',
    },
    prSub: {
      color: '#8896AE',
      fontSize: 11,
      marginTop: 1,
    },
    prBadge: {
      alignItems: 'flex-end',
    },
    prBadgeVal: {
      color: COLORS.gold,
      fontSize: 12,
      fontWeight: '600',
    },
    prBadgeDelta: {
      color: COLORS.success,
      fontSize: 10.5,
      fontWeight: '600',
    },
    musclesSection: {
      gap: 7,
      marginTop: 2,
    },
    musclesEyebrow: {
      color: '#9AA7BE',
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 0.15,
    },
    musclesWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    muscleChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: solidCardBg,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    muscleChipName: {
      color: COLORS.textPrimary,
      fontSize: 11.5,
      fontWeight: '600',
    },
    muscleChipCount: {
      color: COLORS.neon,
      fontSize: 11,
      fontWeight: '600',
    },
    doneBtn: {
      marginTop: 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: COLORS.neon,
      borderRadius: 14,
      minHeight: 46,
    },
    doneBtnText: {
      color: COLORS.onAccent,
      fontSize: 13.5,
      fontWeight: '700',
    },
  });
};
