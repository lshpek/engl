import React from 'react';
import {
  Animated,
  Modal,
  View,
  Text,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useSheetAnimation } from './ScreenReveal';
import {
  COLORS,
  CONCENTRIC_RADII,
  GLASS_SURFACE,
  HIT_SLOP_SM,
  getIconCircleStyle,
  useThemeStyles,
} from '../constants/theme';
import { calculatePlatesForWeight } from '../utils/calculations';
import { hapticSelect } from '../utils/haptics';
import { Disc, X } from 'lucide-react-native';

interface Props {
  visible: boolean;
  targetWeight: number;
  exerciseName: string;
  onClose: () => void;
  onApplyWeight?: (weight: number) => void;
}

const PLATE_COLORS: Record<number, string> = {
  25: '#EF4444',
  20: '#3B82F6',
  15: '#F59E0B',
  10: '#10B981',
  5: '#E2E8F0',
  2.5: '#94A3B8',
  1.25: '#64748B',
};

const PLATE_HEIGHTS: Record<number, number> = {
  25: 84,
  20: 78,
  15: 70,
  10: 62,
  5: 54,
  2.5: 46,
  1.25: 40,
};

export const PlateCalculatorModal: React.FC<Props> = React.memo(({
  visible,
  targetWeight,
  exerciseName,
  onClose,
}) => {
  const styles = useThemeStyles(createStyles);
  const sheetAnim = useSheetAnimation(visible, { scaleFrom: 0.96, slideOffset: 36, onDismiss: onClose });
  if (!sheetAnim.mounted) return null;

  const breakdown = calculatePlatesForWeight(targetWeight, 20);
  const loadedPerSide = breakdown.platesPerSide.reduce((acc, p) => acc + p, 0);
  const remainderPerSide = Math.max(0, Number((breakdown.perSideWeight - loadedPerSide).toFixed(2)));

  return (
    <Modal statusBarTranslucent visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, sheetAnim.backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => onClose()} />
        <Animated.View style={[styles.card, sheetAnim.sheetStyle]}>
          <View style={styles.header} {...sheetAnim.dragHandleHandlers}>
            <View style={styles.titleRow}>
              <View style={styles.iconPill}>
                <Disc size={17} color={COLORS.neon} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.eyebrow}>Калькулятор дисков (гриф 20 кг)</Text>
                <Text style={styles.title} numberOfLines={1}>{exerciseName}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              hitSlop={HIT_SLOP_SM}
              onPress={() => { hapticSelect(); onClose(); }}
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.summaryBox}>
            <Text style={styles.totalValue}>{targetWeight} кг</Text>
            <Text style={styles.subText}>
              Гриф {breakdown.barWeight} кг + по {breakdown.perSideWeight} кг на сторону
            </Text>
          </View>

          {breakdown.platesPerSide.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Вес меньше или равен пустому олимпийскому грифу (20 кг).
              </Text>
            </View>
          ) : (
            <View style={styles.barbellWrap}>
              <View style={styles.barbellShaft} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.platesRow}
              >
                <View style={styles.collar} />
                {breakdown.platesPerSide.map((plate, idx) => {
                  const accent = PLATE_COLORS[plate] || COLORS.neon;
                  const h = PLATE_HEIGHTS[plate] || 56;
                  return (
                    <View
                      key={`${plate}-${idx}`}
                      style={[
                        styles.plateDisc,
                        { height: h, borderColor: accent },
                      ]}
                    >
                      <View style={[styles.plateAccentBar, { backgroundColor: accent }]} />
                      <Text style={styles.plateWeight}>{plate}</Text>
                      <Text style={styles.plateUnit}>кг</Text>
                    </View>
                  );
                })}
              </ScrollView>
              {remainderPerSide > 0 && (
                <Text style={styles.remainderNote}>
                  Ближайший сбор: {breakdown.barWeight + loadedPerSide * 2} кг (остаток {remainderPerSide} кг на сторону)
                </Text>
              )}
            </View>
          )}

          <TouchableOpacity
            style={styles.doneBtn}
            onPress={() => { hapticSelect(); onClose(); }}
            activeOpacity={0.85}
          >
            <Text style={styles.doneBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Понятно</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
});

const createStyles = () => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: COLORS.bgSheet,
    borderRadius: CONCENTRIC_RADII.card,
    ...GLASS_SURFACE,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.neonDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
    marginTop: 1,
  },
  closeBtn: {
    ...getIconCircleStyle(34),
  },
  summaryBox: {
    backgroundColor: COLORS.bgCard,
    borderRadius: CONCENTRIC_RADII.inner,
    ...GLASS_SURFACE,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 4,
  },
  totalValue: {
    color: COLORS.neon,
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  subText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
  },
  emptyBox: {
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  barbellWrap: {
    backgroundColor: COLORS.bgInput,
    borderRadius: CONCENTRIC_RADII.inner,
    ...GLASS_SURFACE,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  barbellShaft: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: '50%',
    height: 6,
    marginTop: -3,
    borderRadius: 3,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  platesRow: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  collar: {
    width: 10,
    height: 28,
    borderRadius: 4,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
  },
  plateDisc: {
    minWidth: 46,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderWidth: 1.5,
    backgroundColor: COLORS.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  plateAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  plateWeight: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  plateUnit: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    marginTop: -1,
  },
  remainderNote: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 10,
    textAlign: 'center',
  },
  doneBtn: {
    height: 46,
    borderRadius: CONCENTRIC_RADII.inner,
    backgroundColor: COLORS.neon,
    borderTopWidth: 1,
    borderTopColor: COLORS.glassEdgeTop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: COLORS.onAccent,
    fontSize: 14.5,
    fontWeight: '600',
  },
});
