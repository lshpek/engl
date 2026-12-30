import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check, Flame, Moon, Scale, TrendingUp, X } from 'lucide-react-native';
import { COLORS, CONCENTRIC_RADII, GLASS_SURFACE, HIT_SLOP_SM, useThemeStyles } from '../constants/theme';
import { UserProfile, WorkoutSessionLog } from '../types';
import { calculateNutritionTargets } from '../utils/calculations';
import { computeAdaptiveCalorieRecommendation } from '../utils/adaptiveCalories';
import { activateDeloadWeek, assessDeloadNeed, loadActiveDeloadUntil } from '../utils/deloadEngine';
import { SleepSummary } from '../utils/sleepTracker';
import { localIsoDate } from '../utils/week';
import { hapticSelect, hapticSuccess } from '../utils/haptics';
import { useSheetAnimation } from './ScreenReveal';

interface WeeklyCheckinModalProps {
  visible: boolean;
  onClose: () => void;
  activeProfile: UserProfile;
  profileSessions: WorkoutSessionLog[];
  thisWeekVolume: number;
  weekStartIso: string;
  sleepSummary: SleepSummary;
  onApplyPlan: (patch: { calorieOffsetDelta?: number; activateDeload?: boolean }) => void;
}

export const WeeklyCheckinModal: React.FC<WeeklyCheckinModalProps> = ({
  visible,
  onClose,
  activeProfile,
  profileSessions,
  thisWeekVolume,
  weekStartIso,
  sleepSummary,
  onApplyPlan,
}) => {
  const styles = useThemeStyles(createStyles);
  const sheetAnim = useSheetAnimation(visible, { slideOffset: 44, scaleFrom: 0.96, onDismiss: onClose });
  const [activeDeloadUntil, setActiveDeloadUntil] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    loadActiveDeloadUntil().then(setActiveDeloadUntil).catch(() => {});
  }, [visible]);

  const report = useMemo(() => {
    const monday = new Date(`${weekStartIso}T12:00:00`);
    const prevMonday = new Date(monday);
    prevMonday.setDate(prevMonday.getDate() - 7);
    const prevStartIso = localIsoDate(prevMonday);

    const prevWeekVolume = profileSessions
      .filter((s) => {
        const d = localIsoDate(new Date(s.finishedAt));
        return d >= prevStartIso && d < weekStartIso;
      })
      .reduce((acc, s) => acc + (s.totalVolume || 0), 0);

    const volumeDeltaPct =
      prevWeekVolume > 0
        ? Math.round(((thisWeekVolume - prevWeekVolume) / prevWeekVolume) * 100)
        : null;

    const baseTargets = calculateNutritionTargets(activeProfile.weight, activeProfile.height, activeProfile.age, activeProfile.goal, undefined, activeProfile.cardioEnabled !== false, activeProfile.gender);
    const proteinGoal = Math.max(80, Math.round(baseTargets.protein));

    const foodByDay = new Map<string, number>();
    for (const item of activeProfile.foodLogs || []) {
      const d = String(item.date || '').slice(0, 10);
      if (d >= weekStartIso) {
        foodByDay.set(d, (foodByDay.get(d) || 0) + (item.protein || 0));
      }
    }
    let proteinHitDays = 0;
    foodByDay.forEach((p) => {
      if (p >= proteinGoal * 0.88) proteinHitDays += 1;
    });

    const adaptive = computeAdaptiveCalorieRecommendation(activeProfile, baseTargets);
    const deload = assessDeloadNeed({
      sessions: profileSessions,
      profileId: activeProfile.id,
      jointFlags: activeProfile.jointFlags,
      shortSleepStreak: sleepSummary.shortSleepStreak,
      activeDeloadUntil,
    });

    const sortedWeights = [...(activeProfile.weightHistory || [])]
      .filter((w) => Number.isFinite(w.weight))
      .sort((a, b) => a.date.localeCompare(b.date));
    const latestW = sortedWeights[sortedWeights.length - 1]?.weight ?? activeProfile.weight;
    const weekAgoW = sortedWeights.find((w) => w.date >= prevStartIso)?.weight ?? latestW;
    const weightDelta = Number((latestW - weekAgoW).toFixed(1));

    let planTitle = 'Сохранить текущий курс';
    let planBody =
      'Объём, восстановление и питание в рабочем коридоре. Продолжай текущий план и шаг прогрессии.';
    let actionPatch: { calorieOffsetDelta?: number; activateDeload?: boolean } = {};
    let ctaLabel = 'Применить план';

    if (deload.level === 'deload_recommended' && deload.activeDaysLeft === 0) {
      planTitle = 'Включить разгрузочную неделю';
      planBody =
        deload.reason ||
        'Накопилась усталость ЦНС и суставов. Снизь рабочие веса на 25–30% на 7 дней.';
      actionPatch = { activateDeload: true };
      ctaLabel = 'Включить разгрузку';
    } else if (
      (adaptive.status === 'increase' || adaptive.status === 'decrease') &&
      adaptive.recommendedDeltaKcal !== 0
    ) {
      const sign = adaptive.recommendedDeltaKcal > 0 ? '+' : '';
      planTitle = `Скорректировать калории (${sign}${adaptive.recommendedDeltaKcal} ккал)`;
      planBody =
        adaptive.detail ||
        `Новая цель на неделю: ${adaptive.recommendedTargetKcal} ккал/день.`;
      actionPatch = { calorieOffsetDelta: adaptive.recommendedDeltaKcal };
      ctaLabel = `Применить ${adaptive.recommendedTargetKcal} ккал`;
    }

    return {
      volumeDeltaPct,
      proteinHitDays,
      avgSleep: sleepSummary.avg7dHours,
      weightDelta,
      latestW,
      planTitle,
      planBody,
      actionPatch,
      ctaLabel,
    };
  }, [activeProfile, profileSessions, thisWeekVolume, weekStartIso, sleepSummary, activeDeloadUntil]);

  if (!sheetAnim.mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, sheetAnim.backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, sheetAnim.sheetStyle]}>
          <View style={styles.header} {...sheetAnim.dragHandleHandlers}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Итоги недели</Text>
              <Text style={styles.subtitle}>Сводка и настройка плана на следующую неделю</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                hapticSelect();
                onClose();
              }}
              hitSlop={HIT_SLOP_SM}
              style={styles.closeBtn}
            >
              <X size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <View style={styles.grid}>
              <View style={styles.metricCard}>
                <TrendingUp size={15} color={COLORS.neon} />
                <Text style={styles.metricValue}>
                  {thisWeekVolume >= 1000
                    ? `${(thisWeekVolume / 1000).toFixed(1)} т`
                    : `${Math.round(thisWeekVolume)} кг`}
                </Text>
                <Text style={styles.metricLabel}>
                  Тоннаж
                  {report.volumeDeltaPct !== null
                    ? ` (${report.volumeDeltaPct >= 0 ? '+' : ''}${report.volumeDeltaPct}%)`
                    : ''}
                </Text>
              </View>

              <View style={styles.metricCard}>
                <Flame size={15} color={COLORS.cyan} />
                <Text style={styles.metricValue}>{report.proteinHitDays} из 7</Text>
                <Text style={styles.metricLabel}>Дней в норме белка</Text>
              </View>

              <View style={styles.metricCard}>
                <Moon size={15} color={COLORS.purple} />
                <Text style={styles.metricValue}>
                  {report.avgSleep !== null ? `${report.avgSleep} ч` : '—'}
                </Text>
                <Text style={styles.metricLabel}>Средний сон</Text>
              </View>

              <View style={styles.metricCard}>
                <Scale size={15} color={COLORS.gold} />
                <Text style={styles.metricValue}>
                  {report.weightDelta > 0 ? `+${report.weightDelta}` : report.weightDelta} кг
                </Text>
                <Text style={styles.metricLabel}>Тренд веса ({report.latestW} кг)</Text>
              </View>
            </View>

            <View style={styles.planCard}>
              <Text style={styles.planHeading}>Рекомендация на неделю</Text>
              <Text style={styles.planTitle}>{report.planTitle}</Text>
              <Text style={styles.planBody}>{report.planBody}</Text>
            </View>
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              hapticSuccess();
              if (report.actionPatch.activateDeload) {
                void activateDeloadWeek(7);
              }
              onApplyPlan(report.actionPatch);
              onClose();
            }}
            style={styles.ctaBtn}
          >
            <Check size={16} color={COLORS.onAccent} />
            <Text style={styles.ctaText}>{report.ctaLabel}</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const createStyles = () =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'center',
      padding: 16,
    },
    sheet: {
      width: '100%',
      maxWidth: 430,
      alignSelf: 'center',
      backgroundColor: COLORS.bgSheet,
      borderRadius: CONCENTRIC_RADII.card,
      padding: 16,
      gap: 14,
      maxHeight: '86%',
      ...GLASS_SURFACE,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    title: {
      color: COLORS.textPrimary,
      fontSize: 19,
      fontWeight: '700',
    },
    subtitle: {
      color: COLORS.textSecondary,
      fontSize: 12.5,
      marginTop: 2,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: COLORS.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    metricCard: {
      width: '48%',
      backgroundColor: COLORS.bgCard,
      borderRadius: CONCENTRIC_RADII.inner,
      padding: 12,
      gap: 5,
      ...GLASS_SURFACE,
    },
    metricValue: {
      color: COLORS.textPrimary,
      fontSize: 18,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
      marginTop: 2,
    },
    metricLabel: {
      color: COLORS.textSecondary,
      fontSize: 11.5,
      fontWeight: '500',
    },
    planCard: {
      backgroundColor: COLORS.bgCard,
      borderRadius: CONCENTRIC_RADII.inner,
      padding: 14,
      gap: 5,
      ...GLASS_SURFACE,
    },
    planHeading: {
      color: COLORS.textSecondary,
      fontSize: 11.5,
      fontWeight: '600',
    },
    planTitle: {
      color: COLORS.textPrimary,
      fontSize: 15.5,
      fontWeight: '700',
    },
    planBody: {
      color: COLORS.textSecondary,
      fontSize: 13,
      lineHeight: 19,
    },
    ctaBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: COLORS.neon,
      borderRadius: CONCENTRIC_RADII.inner,
      paddingVertical: 13,
    },
    ctaText: {
      color: COLORS.onAccent,
      fontSize: 14.5,
      fontWeight: '700',
    },
  });
