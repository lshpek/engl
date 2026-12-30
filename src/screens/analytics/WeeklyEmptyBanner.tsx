import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Dumbbell } from 'lucide-react-native';
import { COLORS, FONTS, useThemeStyles } from '../../constants/theme';

interface WeeklyEmptyBannerProps {
  weekRangeLabel: string;
  onStartWorkout?: () => void;
}

export const WeeklyEmptyBanner: React.FC<WeeklyEmptyBannerProps> = React.memo(({ weekRangeLabel, onStartWorkout }) => {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.iconWrap}>
          <Dumbbell size={18} color={COLORS.neon} />
        </View>
        <View style={styles.textCol}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>Неделя ещё не открыта</Text>
            <View style={styles.datePill}>
              <Text style={styles.dateText}>{weekRangeLabel}</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>
            Завершите первую тренировку — здесь появятся тоннаж, рабочие сеты и разбор восстановления.
          </Text>
        </View>
      </View>

      <View style={styles.statsStrip}>
        <View style={styles.statCell}>
          <Text style={styles.statValue}>0</Text>
          <Text style={styles.statLabel}>Тренировок</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statCell}>
          <Text style={styles.statValue}>0</Text>
          <Text style={styles.statLabel}>Рабочих сетов</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statCell}>
          <Text style={styles.statValue}>
            0<Text style={styles.statUnit}> кг</Text>
          </Text>
          <Text style={styles.statLabel}>Тоннаж</Text>
        </View>
      </View>
      {onStartWorkout && (
        <TouchableOpacity style={styles.ctaBtn} onPress={onStartWorkout} activeOpacity={0.85}>
          <Text style={styles.ctaBtnText}>Начать тренировку</Text>
        </TouchableOpacity>
      )}
    </View>
  );
});

const createStyles = () =>
  StyleSheet.create({
    card: {
      backgroundColor: COLORS.bgCard,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderSubtle,
      borderTopColor: COLORS.glassEdgeTop,
      padding: 16,
      marginBottom: 14,
      gap: 14,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    iconWrap: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: COLORS.neonDim,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    textCol: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    ctaBtn: { height: 44, borderRadius: 12, backgroundColor: COLORS.neon, alignItems: 'center', justifyContent: 'center' },
    ctaBtnText: { color: COLORS.onAccent, fontSize: 14, fontWeight: '700' },
    title: {
      flex: 1,
      color: COLORS.textPrimary,
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: -0.2,
      flexShrink: 1,
    },
    datePill: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: COLORS.bgElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderSubtle,
    },
    dateText: {
      color: COLORS.textMuted,
      fontSize: 11,
      fontWeight: '500',
      fontVariant: ['tabular-nums'],
    },
    subtitle: {
      color: COLORS.textSecondary,
      fontSize: 12.5,
      lineHeight: 17.5,
    },
    statsStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.bgInput,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderSubtle,
      paddingVertical: 11,
    },
    statCell: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    divider: {
      width: StyleSheet.hairlineWidth,
      height: 24,
      backgroundColor: COLORS.borderSubtle,
    },
    statValue: {
      color: COLORS.textMuted,
      fontSize: 16,
      fontWeight: '700',
      fontFamily: FONTS.bold,
      fontVariant: ['tabular-nums'],
    },
    statUnit: {
      fontSize: 11,
      fontWeight: '500',
      color: COLORS.textMuted,
    },
    statLabel: {
      color: COLORS.textMuted,
      fontSize: 10,
      fontWeight: '600',
      marginTop: 2,
    },
  });
