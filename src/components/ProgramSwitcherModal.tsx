import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Pressable,
  Animated,
  StyleSheet,
} from 'react-native';
import { X, Check } from 'lucide-react-native';
import { ActiveWorkoutDraft, ProgramTemplate, WorkoutDayTemplate } from '../types';
import { OtherProgramTimer } from './RestTimerOverlay';
import { useSheetAnimation } from './ScreenReveal';
import { COLORS, getSelectedContour, getSheetContour, useThemeStyles } from '../constants/theme';
import { formatRestTime } from '../utils/calculations';

interface ProgramSwitcherModalProps {
  visible: boolean;
  onClose: () => void;
  programs: ProgramTemplate[];
  currentKey: string;
  sessionDrafts: Record<string, ActiveWorkoutDraft>;
  restTimers: Record<string, OtherProgramTimer>;
  onSelectDay: (program: ProgramTemplate, day: WorkoutDayTemplate, resumeDraft: ActiveWorkoutDraft | null) => void;
}

/**
 * Isolated program-switcher sheet holding its own 1s rest-timer tick
 * so App.tsx and all background tabs never re-render every second.
 */
export const ProgramSwitcherModal: React.FC<ProgramSwitcherModalProps> = ({
  visible,
  onClose,
  programs,
  currentKey,
  sessionDrafts,
  restTimers,
  onSelectDay,
}) => {
  const styles = useThemeStyles(createStyles);
  const switcherAnim = useSheetAnimation(visible, { slideOffset: 34, onDismiss: onClose });
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [visible]);

  if (!switcherAnim.mounted) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
     statusBarTranslucent>
      <Animated.View style={[styles.backdrop, switcherAnim.backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, switcherAnim.sheetStyle]}>
          <View style={styles.header} {...switcherAnim.dragHandleHandlers}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>Параллельная тренировка</Text>
              <Text style={styles.title}>Сменить программу или день</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.hint}>
            Прогресс текущей программы сохраняется автоматически — можно переключаться между двумя программами прямо во время тренировки.
          </Text>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {programs.map((prog) => (
              <View key={prog.id} style={styles.progBlock}>
                <Text style={styles.progTitle}>{prog.name}</Text>
                {prog.days.map((d) => {
                  const key = `${prog.id}::${d.id}`;
                  const isCurrent = key === currentKey;
                  const hasSavedDraft = !!sessionDrafts[key];
                  const activeTimer = restTimers[key];
                  const timerRem = activeTimer
                    ? Math.max(0, Math.ceil((activeTimer.targetEndMs - Date.now()) / 1000))
                    : null;

                  return (
                    <TouchableOpacity
                      key={d.id}
                      style={[styles.dayRow, isCurrent && styles.dayRowActive]}
                      activeOpacity={0.8}
                      onPress={() => {
                        onClose();
                        if (!isCurrent) {
                          onSelectDay(prog, d, sessionDrafts[key] || null);
                        }
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.dayTitle}>{d.title}</Text>
                        <Text style={styles.dayMeta}>
                          {d.exercises.length} упр.
                          {isCurrent
                            ? ' — открыта'
                            : hasSavedDraft
                            ? ' — в процессе'
                            : ''}
                          {timerRem !== null
                            ? (timerRem > 0 ? ` — отдых ${formatRestTime(timerRem)}` : ' — готово к подходу')
                            : ''}
                        </Text>
                      </View>
                      {isCurrent ? (
                        <Check size={16} color={COLORS.neon} />
                      ) : hasSavedDraft ? (
                        <View style={styles.inProgressPill}>
                          <Text style={styles.inProgressText}>Продолжить</Text>
                        </View>
                      ) : (
                        <View style={styles.startPill}>
                          <Text style={styles.startText}>Открыть</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const createStyles = () => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    backgroundColor: COLORS.bgSheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    ...getSheetContour(false),
    padding: 18,
    maxHeight: '78%',
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrow: {
    color: COLORS.neon,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.9,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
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
  hint: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  list: {
    maxHeight: 420,
  },
  progBlock: {
    marginBottom: 12,
    gap: 6,
  },
  progTitle: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  dayRowActive: {
    ...getSelectedContour(),
  },
  dayTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  dayMeta: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  inProgressPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.neonDim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  inProgressText: {
    color: COLORS.neon,
    fontSize: 11,
    fontWeight: '600',
  },
  startPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.bgElevated,
  },
  startText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
});
