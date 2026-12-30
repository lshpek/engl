import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Body from 'react-native-body-highlighter';
import { MuscleGroup } from '../types';
import { COLORS, FONTS, isLightTheme, useReduceMotion, useThemeId, useThemeStyles } from '../constants/theme';
import { AnimatedPressableCard } from './AnimatedPressableCard';

interface Props {
  weeklySetsByMuscle: Record<MuscleGroup, number>;
  rangeDays: 7 | 30;
  onRangeChange: (d: 7 | 30) => void;
}

const MUSCLE_ROWS: { key: MuscleGroup; label: string }[] = [
  { key: 'chest', label: 'Грудь' },
  { key: 'back', label: 'Спина' },
  { key: 'shoulders', label: 'Дельты' },
  { key: 'biceps', label: 'Бицепс' },
  { key: 'triceps', label: 'Трицепс' },
  { key: 'legs', label: 'Ноги' },
  { key: 'abs', label: 'Пресс' },
];

const GROUP_TO_SLUGS: Record<MuscleGroup, string[]> = {
  chest: ['chest'],
  back: ['upper-back', 'trapezius', 'lower-back'],
  shoulders: ['deltoids'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  legs: ['quadriceps', 'hamstring', 'gluteal', 'calves', 'adductors', 'tibialis', 'abductors'],
  abs: ['abs', 'obliques'],
  cardio: [],
};

const SLUG_TO_GROUP: Record<string, MuscleGroup> = {
  chest: 'chest',
  'upper-back': 'back',
  trapezius: 'back',
  'lower-back': 'back',
  deltoids: 'shoulders',
  biceps: 'biceps',
  forearm: 'biceps',
  triceps: 'triceps',
  quadriceps: 'legs',
  hamstring: 'legs',
  gluteal: 'legs',
  calves: 'legs',
  adductors: 'legs',
  tibialis: 'legs',
  abductors: 'legs',
  abs: 'abs',
  obliques: 'abs',
};

const LEGEND_STEPS = [
  { color: '#1A2436', label: 'Отдых', range: '0' },
  { color: '#1D4ED8', label: 'Лёгкая', range: '1–4' },
  { color: '#0A84FF', label: 'Рабочая', range: '5–9' },
  { color: '#38BDF8', label: 'Рост', range: '10–18' },
  { color: COLORS.gold, label: 'Пик', range: '19+' },
];

// Уровень 1 — спокойный OLED-графит для отдыхающих мышц/силуэта; 2..5 — активная нагрузка
const HEAT_COLORS = ['#1A2438', '#1D4ED8', '#0A84FF', '#38BDF8', '#E5C07B'];
const BASE_BODY_SLUGS = ['head', 'neck', 'forearm', 'knees', 'ankles', 'feet', 'hands', 'hair'];

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(index)).current;
  const itemW = w > 0 ? (w - 4) / options.length : 0;

  useEffect(() => {
    if (reduceMotion) {
      x.setValue(index);
      return;
    }
    const anim = Animated.spring(x, {
      toValue: index,
      stiffness: 420,
      damping: 30,
      mass: 0.7,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [index, reduceMotion, x]);

  return (
    <View
      style={styles.segment}
      onLayout={(e: LayoutChangeEvent) => {
        const nw = Math.round(e.nativeEvent.layout.width);
        setW((prev) => (prev === nw ? prev : nw));
      }}
    >
      {itemW > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentThumb,
            {
              width: itemW,
              transform: [
                {
                  translateX: x.interpolate({
                    inputRange: [0, options.length - 1 || 1],
                    outputRange: [0, itemW * (options.length - 1)],
                  }),
                },
              ],
            },
          ]}
        />
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <AnimatedPressableCard
            key={String(o.value)}
            style={styles.segmentItem}
            scaleTo={0.96}
            onPress={() => onChange(o.value)}
            accessibilityLabel={o.label}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {o.label}
            </Text>
          </AnimatedPressableCard>
        );
      })}
    </View>
  );
}

const VOLUME_CORRIDORS: Record<MuscleGroup, { mev: number; mavMin: number; mavMax: number; mrv: number }> = {
  chest:     { mev: 8,  mavMin: 12, mavMax: 16, mrv: 20 },
  back:      { mev: 10, mavMin: 14, mavMax: 18, mrv: 22 },
  shoulders: { mev: 8,  mavMin: 14, mavMax: 20, mrv: 24 },
  biceps:    { mev: 6,  mavMin: 10, mavMax: 14, mrv: 18 },
  triceps:   { mev: 6,  mavMin: 10, mavMax: 14, mrv: 18 },
  legs:      { mev: 8,  mavMin: 12, mavMax: 16, mrv: 20 },
  abs:       { mev: 4,  mavMin: 8,  mavMax: 12, mrv: 16 },
  cardio:    { mev: 2,  mavMin: 3,  mavMax: 5,  mrv: 7  },
};

const BarFill: React.FC<{ pct: number; color: string }> = React.memo(({ pct, color }) => {
  const styles = useThemeStyles(createStyles);
  return <View style={[styles.fill, { backgroundColor: color, width: `${pct}%` }]} />;
});

export const MuscleAnatomyGraphic: React.FC<Props> = React.memo(({
  weeklySetsByMuscle,
  rangeDays,
  onRangeChange,
}) => {
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const activeThemeId = useThemeId();
  const restMuscleHex = isLightTheme() ? '#D4D4D8' : activeThemeId === 'pure_black' ? '#242429' : '#1A2438';
  const activeHeatColors = useMemo(() => [restMuscleHex, '#1D4ED8', '#0A84FF', '#38BDF8', COLORS.gold], [restMuscleHex, COLORS.gold]);
  const activeLegendSteps = useMemo(() => [{ ...LEGEND_STEPS[0], color: restMuscleHex }, ...LEGEND_STEPS.slice(1)], [restMuscleHex]);
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [showLegend, setShowLegend] = useState(false);
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(null);
  const sideAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => () => { sideAnim.stopAnimation(); }, [sideAnim]);

  const handleChangeSide = (next: 'front' | 'back') => {
    if (next === side) return;
    setSide(next);
    sideAnim.stopAnimation();
    if (reduceMotion) {
      sideAnim.setValue(1);
      return;
    }
    sideAnim.setValue(0);
    Animated.timing(sideAnim, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const scale = rangeDays === 7 ? 1 : 4;
  const targetSets = rangeDays === 7 ? 12 : 48;

  const getIntensity = (m: MuscleGroup): 0 | 1 | 2 | 3 | 4 => {
    const sets = weeklySetsByMuscle[m] || 0;
    if (sets <= 0) return 0;
    if (sets >= 19 * scale) return 4;
    if (sets >= 10 * scale) return 3;
    if (sets >= 5 * scale) return 2;
    return 1;
  };

  const bodyData = useMemo(() => {
    const items: { slug: any; intensity: number }[] = BASE_BODY_SLUGS.map((slug) => ({
      slug,
      intensity: 1,
    }));
    MUSCLE_ROWS.forEach(({ key }) => {
      const activeLevel = getIntensity(key);
      const intensity = activeLevel > 0 ? activeLevel + 1 : 1;
      for (const slug of GROUP_TO_SLUGS[key]) {
        items.push({ slug, intensity });
      }
    });
    return items;
  }, [weeklySetsByMuscle, rangeDays]);

  return (
    <View style={styles.card}>

      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Нагрузка по мышцам</Text>
            <Text style={styles.subtitle}>
              Рабочие подходы за неделю, в норме{' '}
              {MUSCLE_ROWS.filter(({ key }) => {
                const c = VOLUME_CORRIDORS[key];
                const s = weeklySetsByMuscle[key] || 0;
                return s >= c.mavMin * scale && s <= c.mavMax * scale;
              }).length}/{MUSCLE_ROWS.length}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.infoBtn, showLegend && styles.infoBtnActive]}
            onPress={() => setShowLegend((v) => !v)}
            activeOpacity={0.75}
            hitSlop={8}
            accessibilityLabel="Обозначения уровней нагрузки"
          >
            <Text style={[styles.infoBtnText, showLegend && styles.infoBtnTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>!</Text>
          </TouchableOpacity>
        </View>

        {showLegend && (
          <View style={styles.legendStrip}>
            {activeLegendSteps.map((st) => (
              <View key={st.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: st.color }]} />
                <Text style={styles.legendText}>{st.label}</Text>
                <Text style={styles.legendRange}>{st.range}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.controlsRow}>
          <Segmented
            value={rangeDays}
            onChange={onRangeChange}
            options={[
              { value: 7, label: '7 дн' },
              { value: 30, label: '30 дн' },
            ]}
          />
          <Segmented
            value={side}
            onChange={handleChangeSide}
            options={[
              { value: 'front', label: 'Спереди' },
              { value: 'back', label: 'Сзади' },
            ]}
          />
        </View>
      </View>

      <View style={styles.bodyRow}>
        <Animated.View
          style={[
            styles.svgBox,
            {
              opacity: sideAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
              transform: [{ scale: sideAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
            },
          ]}
        >
          <Body
            data={bodyData}
            gender="male"
            side={side}
            scale={0.58}
            colors={activeHeatColors}
            border="#27354C"
            defaultFill="#151E2E"
            defaultStroke="#27354C"
            defaultStrokeWidth={0.6}
            onBodyPartPress={(part: any) => {
              const mapped = part?.slug ? SLUG_TO_GROUP[String(part.slug)] : undefined;
              if (mapped) {
                setSelectedMuscle((cur) => (cur === mapped ? null : mapped));
              }
            }}
          />
        </Animated.View>

        <View style={styles.barsCol}>
          {MUSCLE_ROWS.map(({ key, label }) => {
            const sets = weeklySetsByMuscle[key] || 0;
            const c = VOLUME_CORRIDORS[key];
            const mavMax = c.mavMax * scale;
            const mrv = c.mrv * scale;
            const mavMin = c.mavMin * scale;
            const lv = getIntensity(key);
            const pct = Math.min(100, Math.round((sets / mrv) * 100));
            const mavMinPct = Math.round((mavMin / mrv) * 100);
            const mavMaxPct = Math.round((mavMax / mrv) * 100);
            const color =
              sets === 0
                ? '#2E3B52'
                : sets > mrv
                ? '#EF4444'
                : sets >= mavMin
                ? '#10B981'
                : HEAT_COLORS[Math.max(0, lv - 1)];
            const isSelected = selectedMuscle === key;

            return (
              <TouchableOpacity
                key={key}
                style={[styles.muscleRow, isSelected && styles.muscleRowSelected]}
                onPress={() => setSelectedMuscle((cur) => (cur === key ? null : key))}
                activeOpacity={0.8}
              >
                <Text style={[styles.muscleLabel, isSelected && { color: COLORS.neon }]} numberOfLines={1}>
                  {label}
                </Text>
                <View style={styles.track}>
                  <View
                    pointerEvents="none"
                    style={[
                      styles.optimalZoneBand,
                      { left: `${mavMinPct}%`, width: `${Math.max(8, mavMaxPct - mavMinPct)}%` },
                    ]}
                  />
                  <BarFill pct={pct} color={color} />
                </View>
                <Text style={[styles.setsCount, { color: sets === 0 ? COLORS.textMuted : color }]}>
                  {sets}
                  <Text style={styles.setsTarget}>/{mavMax}</Text>
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {selectedMuscle && (() => {
        const c = VOLUME_CORRIDORS[selectedMuscle];
        const sets = weeklySetsByMuscle[selectedMuscle] || 0;
        const mev = c.mev * scale;
        const mavMin = c.mavMin * scale;
        const mavMax = c.mavMax * scale;
        const mrv = c.mrv * scale;
        const rowMeta = MUSCLE_ROWS.find((r) => r.key === selectedMuscle);
        const statusText =
          sets === 0
            ? 'Нет подходов'
            : sets < mev
            ? 'Мало для роста'
            : sets < mavMin
            ? 'Поддержка'
            : sets <= mavMax
            ? 'Оптимум роста'
            : sets <= mrv
            ? 'Высокий объём'
            : 'Риск перетрена';
        const statusColor =
          sets === 0 || sets < mev
            ? '#94A3B8'
            : sets < mavMin
            ? COLORS.cyan
            : sets <= mavMax
            ? '#10B981'
            : sets <= mrv
            ? COLORS.gold
            : '#EF4444';
        const advice =
          sets < mavMin
            ? `Добавь +${Math.max(1, mavMin - sets)}–${Math.max(2, mavMax - sets)} рабочих сет. для оптимального роста.`
            : sets <= mavMax
            ? 'Оптимальный объём для роста мышц — держи его и постепенно расти веса.'
            : sets <= mrv
            ? 'Близко к пределу восстановления — следи за запасом повторений и сном.'
            : 'Выше предела восстановления — убери 3–4 подхода или сделай лёгкую неделю.';
        return (
          <View style={styles.corridorDetailBox}>
            <View style={styles.corridorDetailTop}>
              <Text style={styles.corridorDetailTitle}>
                {rowMeta?.label || selectedMuscle}: {sets} сет.
              </Text>
              <View style={[styles.corridorStatusPill, { backgroundColor: `${statusColor}20`, borderColor: `${statusColor}55` }]}>
                <Text style={[styles.corridorStatusText, { color: statusColor }]}>{statusText}</Text>
              </View>
            </View>
            <Text style={styles.corridorMeta}>
              Мин. {mev}, оптимум {mavMin}–{mavMax}, предел {mrv} подх./нед
            </Text>
            <Text style={styles.corridorAdvice}>{advice}</Text>
          </View>
        );
      })()}
    </View>
  );
});

const createStyles = () => StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderStrong,
    padding: 14,
    marginBottom: 12,
    overflow: 'hidden',
  },
  headerBlock: {
    gap: 10,
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 2,
  },
  infoBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.30)',
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBtnActive: {
    borderColor: COLORS.border,
    backgroundColor: 'rgba(10, 132, 255, 0.16)',
  },
  infoBtnText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  infoBtnTextActive: {
    color: COLORS.neon,
  },
  legendStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgInput,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 4,
  },
  legendItem: {
    alignItems: 'center',
    gap: 2,
    flex: 1,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '600',
  },
  legendRange: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontFamily: FONTS.mono,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.bgInput,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.16)',
    borderRadius: 11,
    padding: 2,
    height: 34,
  },
  segmentThumb: {
    position: 'absolute',
    left: 2,
    top: 2,
    bottom: 2,
    borderRadius: 9,
    backgroundColor: COLORS.neon,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: COLORS.onAccent,
    fontWeight: '700',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  svgBox: {
    width: 124,
    minHeight: 256,
    backgroundColor: COLORS.bgInput,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingVertical: 4,
  },
  barsCol: {
    flex: 1,
    backgroundColor: COLORS.bgInput,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 9,
  },
  muscleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRadius: 8,
  },
  muscleRowSelected: {
    backgroundColor: 'rgba(10, 132, 255, 0.12)',
  },
  muscleLabel: {
    width: 76,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  track: {
    flex: 1,
    height: 6,
    backgroundColor: 'rgba(138, 175, 235, 0.10)',
    borderRadius: 8,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 8,
  },
  optimalZoneBand: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  setsTarget: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  corridorDetailBox: {
    marginTop: 12,
    backgroundColor: COLORS.bgCard,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 4,
  },
  corridorDetailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  corridorDetailTitle: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  corridorStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  corridorStatusText: {
    fontSize: 10,
    fontWeight: '600',
  },
  corridorMeta: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '600',
  },
  corridorAdvice: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  setsCount: {
    width: 32,
    textAlign: 'right',
    fontSize: 12.5,
    fontWeight: '600',
    fontFamily: FONTS.mono,
  },
});
