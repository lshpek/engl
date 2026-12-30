import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Animated,
  StyleSheet,
} from 'react-native';
import { Trophy, Check } from 'lucide-react-native';
import { COLORS, FONTS, getSheetContour, useThemeStyles } from '../constants/theme';

interface WorkoutVictoryModalProps {
  mounted: boolean;
  backdropStyle: any;
  sheetStyle: any;
  dayTitle: string;
  durationMinutes: number;
  totalVolumeKg: number;
  completedSetsCount: number;
  quoteText: string;
  onCancel: () => void;
  onConfirmSave: () => void;
}

export const WorkoutVictoryModal: React.FC<WorkoutVictoryModalProps> = ({
  mounted,
  backdropStyle,
  sheetStyle,
  dayTitle,
  durationMinutes,
  totalVolumeKg,
  completedSetsCount,
  quoteText,
  onCancel,
  onConfirmSave,
}) => {
  const styles = useThemeStyles(createStyles);

  if (!mounted) return null;

  return (
    <Modal statusBarTranslucent visible transparent animationType="none" onRequestClose={onCancel}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Animated.View style={[styles.card, sheetStyle]}>
          <View style={styles.iconWrap}>
            <Trophy size={26} color={COLORS.gold} />
          </View>
          <Text style={styles.eyebrow}>Итог тренировки</Text>
          <Text style={styles.title} numberOfLines={2}>{dayTitle}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statVal}>{durationMinutes} мин</Text>
              <Text style={styles.statLbl}>Время</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={[styles.statVal, { color: COLORS.neon }]}>
                {totalVolumeKg.toLocaleString('ru-RU')}
              </Text>
              <Text style={styles.statLbl}>Тоннаж, кг</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={[styles.statVal, { color: COLORS.success }]}>
                {completedSetsCount}
              </Text>
              <Text style={styles.statLbl}>Подходов</Text>
            </View>
          </View>

          <View style={styles.quoteBox}>
            <Text style={styles.quoteText}>{quoteText}</Text>
          </View>

          <View style={styles.btnsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onCancel}
              activeOpacity={0.8}
            >
              <Text style={styles.cancelText}>Назад</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveBtn}
              onPress={onConfirmSave}
              activeOpacity={0.85}
            >
              <Check size={16} color={COLORS.onAccent} />
              <Text style={styles.saveText}>Сохранить</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const createStyles = () => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 370,
    backgroundColor: COLORS.bgSheet,
    borderRadius: 24,
    ...getSheetContour(true),
    padding: 20,
    alignItems: 'center',
    gap: 11,
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: COLORS.goldDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.bold,
    letterSpacing: 0.2,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    textAlign: 'center',
    letterSpacing: -0.25,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: COLORS.bgDeep,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderSubtle,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: COLORS.bgElevated,
  },
  statVal: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginTop: 3,
  },
  quoteBox: {
    width: '100%',
    backgroundColor: COLORS.bgElevated,
    borderRadius: 12,
    padding: 11,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.neon,
  },
  quoteText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  btnsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.bgCard,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONTS.semibold,
  },
  saveBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.neon,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveText: {
    color: COLORS.onAccent,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONTS.bold,
  },
});
