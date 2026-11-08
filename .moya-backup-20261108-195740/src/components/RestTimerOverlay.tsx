import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { COLORS, FONTS } from '../constants/theme';
import { formatRestTime, playUiFeedbackSound } from '../utils/calculations';
import { Plus, Minus, X, RotateCcw } from 'lucide-react-native';

interface Props {
  remainingSeconds: number;
  totalSeconds: number;
  elapsedRestSeconds: number;
  isActive: boolean;
  onAddSeconds: (sec: number) => void;
  onReset: () => void;
  onDismiss: () => void;
}

/**
 * Премиальный хронограф отдыха между подходами с круговым SVG-кольцом,
 * контролем недоотдыха / переотдыха и быстрой подстройкой.
 */
export const RestTimerOverlay: React.FC<Props> = ({
  remainingSeconds,
  totalSeconds,
  elapsedRestSeconds,
  isActive,
  onAddSeconds,
  onReset,
  onDismiss,
}) => {
  if (!isActive && remainingSeconds <= 0 && elapsedRestSeconds <= 0) return null;

  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const progress =
    totalSeconds > 0 ? Math.min(1, Math.max(0, remainingSeconds / totalSeconds)) : 0;
  const strokeDashoffset = circumference * (1 - progress);

  // Оценка качества отдыха: слишком мало (< 50% от плана), оптимально, или переотдых
  const isOverResting = remainingSeconds === 0 && elapsedRestSeconds > totalSeconds + 25;
  const ringColor = isOverResting
    ? COLORS.gold
    : remainingSeconds === 0
    ? COLORS.success
    : COLORS.neon;

  return (
    <View style={styles.wrapper}>
      <View style={styles.contentRow}>
        {/* Круговой SVG хронограф */}
        <View style={styles.timerLeft}>
          <View style={styles.ringBox}>
            <Svg width={54} height={54} viewBox="0 0 54 54">
              <Circle
                cx="27"
                cy="27"
                r={radius}
                stroke={COLORS.bgInput}
                strokeWidth="4"
                fill="none"
              />
              <Circle
                cx="27"
                cy="27"
                r={radius}
                stroke={ringColor}
                strokeWidth="4"
                fill="none"
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                transform="rotate(-90 27 27)"
              />
            </Svg>
            <Text style={[styles.ringCenterDigits, { color: ringColor }]}>
              {formatRestTime(remainingSeconds)}
            </Text>
          </View>

          <View>
            <Text style={styles.timerLabel}>
              {remainingSeconds > 0
                ? 'ОТДЫХ МЕЖДУ ПОДХОДАМИ'
                : isOverResting
                ? 'ВНИМАНИЕ: ПЕРЕОТДЫХ!'
                : 'ГОТОВ К СЛЕДУЮЩЕМУ СЕТУ'}
            </Text>
            <Text style={styles.elapsedSub}>
              Прошло отдыха: <Text style={styles.elapsedBold}>{formatRestTime(elapsedRestSeconds)}</Text> / План {formatRestTime(totalSeconds)}
            </Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={styles.adjustBtn}
            onPress={() => {
              playUiFeedbackSound('tap');
              onAddSeconds(-15);
            }}
          >
            <Minus size={12} color={COLORS.textPrimary} />
            <Text style={styles.adjustText}>15с</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.adjustBtn}
            onPress={() => {
              playUiFeedbackSound('tap');
              onAddSeconds(30);
            }}
          >
            <Plus size={12} color={COLORS.neon} />
            <Text style={[styles.adjustText, { color: COLORS.neon }]}>30с</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              playUiFeedbackSound('tap');
              onReset();
            }}
          >
            <RotateCcw size={14} color={COLORS.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => {
              playUiFeedbackSound('tap');
              onDismiss();
            }}
          >
            <X size={15} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#081121',
    borderTopWidth: 1.5,
    borderTopColor: COLORS.neon,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  ringBox: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenterDigits: {
    position: 'absolute',
    fontSize: 12,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  timerLabel: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  elapsedSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  elapsedBold: {
    color: COLORS.neon,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  adjustBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 2,
  },
  adjustText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.dangerDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
