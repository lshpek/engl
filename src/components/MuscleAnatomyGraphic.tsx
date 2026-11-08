import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Rect, G, Defs, LinearGradient, Stop } from 'react-native-svg';
import { MuscleGroup } from '../types';
import { COLORS, FONTS, MUSCLE_LABELS } from '../constants/theme';

interface Props {
  weeklySetsByMuscle: Record<MuscleGroup, number>;
}

/**
 * Детализированный анатомический силуэт атлета (Anterior + V-Taper Silhouette)
 * без обрезанных заголовков и с пропорциональной версткой.
 */
export const MuscleAnatomyGraphic: React.FC<Props> = ({
  weeklySetsByMuscle,
}) => {
  const getMuscleFill = (m: MuscleGroup) => {
    const sets = weeklySetsByMuscle[m] || 0;
    if (sets >= 10) return '#38BDF8';
    if (sets >= 5) return 'rgba(56, 189, 248, 0.65)';
    if (sets >= 1) return 'rgba(56, 189, 248, 0.32)';
    return '#13223D';
  };

  const getMuscleStroke = (m: MuscleGroup) => {
    const sets = weeklySetsByMuscle[m] || 0;
    return sets >= 1 ? '#60A5FA' : '#23385E';
  };

  const displayMuscles: MuscleGroup[] = [
    'chest',
    'back',
    'shoulders',
    'biceps',
    'triceps',
    'legs',
    'abs',
    'cardio',
  ];

  return (
    <View style={styles.card}>
      <View style={styles.headerBlock}>
        <Text style={styles.title}>АНАТОМИЧЕСКАЯ КАРТА НАГРУЗКИ (7 ДНЕЙ)</Text>
        <Text style={styles.subtitle}>
          Подсветка мышечных групп по выполненным рабочим подходам
        </Text>
      </View>

      <View style={styles.bodyRow}>
        <View style={styles.svgBox}>
          <Svg width={132} height={196} viewBox="0 0 160 230">
            <Defs>
              <LinearGradient id="bgGlow" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#0E1B34" />
                <Stop offset="100%" stopColor="#060C18" />
              </LinearGradient>
            </Defs>
            <Rect width="160" height="230" rx="14" fill="url(#bgGlow)" />

            <G>
              {/* Голова, шея и трапеции */}
              <Path
                d="M80 12 C71 12 66 19 66 28 C66 36 72 42 80 42 C88 42 94 36 94 28 C94 19 89 12 80 12 Z"
                fill="#1B2E52"
                stroke="#2B4470"
                strokeWidth="1.2"
              />
              <Path
                d="M73 43 L87 43 L98 52 L62 52 Z"
                fill={getMuscleFill('back')}
                stroke={getMuscleStroke('back')}
                strokeWidth="1.2"
              />

              {/* Передние и средние пучки дельт (Shoulders) */}
              <Path
                d="M60 52 C44 53 34 62 32 76 C35 82 43 83 49 78 L56 58 Z"
                fill={getMuscleFill('shoulders')}
                stroke={getMuscleStroke('shoulders')}
                strokeWidth="1.3"
              />
              <Path
                d="M100 52 C116 53 126 62 128 76 C125 82 117 83 111 78 L104 58 Z"
                fill={getMuscleFill('shoulders')}
                stroke={getMuscleStroke('shoulders')}
                strokeWidth="1.3"
              />

              {/* Пекторальные / Грудные (Chest) */}
              <Path
                d="M57 53 L79 53 L79 83 C69 85 58 82 52 75 Z"
                fill={getMuscleFill('chest')}
                stroke={getMuscleStroke('chest')}
                strokeWidth="1.4"
              />
              <Path
                d="M103 53 L81 53 L81 83 C91 85 102 82 108 75 Z"
                fill={getMuscleFill('chest')}
                stroke={getMuscleStroke('chest')}
                strokeWidth="1.4"
              />

              {/* Широчайшие мышцы спины (Lats V-Taper) */}
              <Path
                d="M50 77 L58 84 L62 118 C53 108 48 93 50 77 Z"
                fill={getMuscleFill('back')}
                stroke={getMuscleStroke('back')}
                strokeWidth="1.2"
              />
              <Path
                d="M110 77 L102 84 L98 118 C107 108 112 93 110 77 Z"
                fill={getMuscleFill('back')}
                stroke={getMuscleStroke('back')}
                strokeWidth="1.2"
              />

              {/* Бицепс и Трицепс + Предплечья */}
              <Path
                d="M32 79 C28 91 28 104 32 114 L44 112 C46 101 47 89 48 80 Z"
                fill={getMuscleFill('biceps')}
                stroke={getMuscleStroke('biceps')}
                strokeWidth="1.3"
              />
              <Path
                d="M128 79 C132 91 132 104 128 114 L116 112 C114 101 113 89 112 80 Z"
                fill={getMuscleFill('triceps')}
                stroke={getMuscleStroke('triceps')}
                strokeWidth="1.3"
              />
              <Path
                d="M31 116 L42 114 L38 142 L28 139 Z"
                fill="#192B4D"
                stroke="#294270"
                strokeWidth="1"
              />
              <Path
                d="M129 116 L118 114 L122 142 L132 139 Z"
                fill="#192B4D"
                stroke="#294270"
                strokeWidth="1"
              />

              {/* Прямая и косые мышцы живота (Abs) */}
              <Path
                d="M64 86 L78 86 L78 98 L64 98 Z M82 86 L96 86 L96 98 L82 98 Z M64 101 L78 101 L78 113 L64 113 Z M82 101 L96 101 L96 113 L82 113 Z M66 116 L78 116 L78 128 L66 128 Z M82 116 L94 116 L94 128 L82 128 Z"
                fill={getMuscleFill('abs')}
                stroke={getMuscleStroke('abs')}
                strokeWidth="1.1"
              />

              {/* Квадрицепсы и Приводящие мышцы бедра (Legs) */}
              <Path
                d="M58 133 L78 133 L75 184 C65 186 57 180 55 166 Z"
                fill={getMuscleFill('legs')}
                stroke={getMuscleStroke('legs')}
                strokeWidth="1.4"
              />
              <Path
                d="M102 133 L82 133 L85 184 C95 186 103 180 105 166 Z"
                fill={getMuscleFill('legs')}
                stroke={getMuscleStroke('legs')}
                strokeWidth="1.4"
              />

              {/* Голени */}
              <Path
                d="M57 188 L73 188 L70 220 L59 220 Z M87 188 L103 188 L101 220 L90 220 Z"
                fill="#192B4D"
                stroke="#294270"
                strokeWidth="1"
              />
            </G>
          </Svg>
        </View>

        <View style={styles.barsCol}>
          {displayMuscles.map((mKey) => {
            const count = weeklySetsByMuscle[mKey] || 0;
            const target = mKey === 'cardio' ? 3 : 12;
            const pct = Math.min(100, Math.round((count / target) * 100));
            return (
              <View key={mKey} style={styles.muscleRow}>
                <Text style={styles.muscleLabel} numberOfLines={1}>
                  {MUSCLE_LABELS[mKey]}
                </Text>
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      {
                        width: `${pct}%`,
                        backgroundColor:
                          count >= target
                            ? COLORS.success
                            : count >= 4
                            ? COLORS.neon
                            : COLORS.cyan,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.setsCount}>{count}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 13,
    marginBottom: 14,
  },
  headerBlock: {
    marginBottom: 10,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  svgBox: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  barsCol: {
    flex: 1,
    gap: 7,
  },
  muscleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  muscleLabel: {
    width: 54,
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  track: {
    flex: 1,
    height: 6,
    backgroundColor: COLORS.bgInput,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  setsCount: {
    width: 22,
    textAlign: 'right',
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
});
