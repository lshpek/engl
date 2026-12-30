import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Line, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { COLORS, FONTS , useThemeStyles } from '../constants/theme';

interface DataPoint {
  label: string;
  value: number;
  /** Optional smoothed value (e.g. trailing moving average) rendered as a dashed trend line. */
  trend?: number;
}

interface Props {
  title: string;
  unit: string;
  data: DataPoint[];
  accentColor?: string;
  trendColor?: string;
  trendLabel?: string;
}

const buildLinePath = (pts: { x: number; y: number }[]): string =>
  pts.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const prev = arr[i - 1];
    const cpX = ((prev.x + pt.x) / 2).toFixed(1);
    return `${acc} C ${cpX} ${prev.y.toFixed(1)}, ${cpX} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, '');

export const SvgLineChart: React.FC<Props> = React.memo(({
  title,
  unit,
  data,
  accentColor = COLORS.neon,
  trendColor = COLORS.cyan,
  trendLabel = 'Тренд (7 замеров)',
}) => {
  const styles = useThemeStyles(createStyles);
  if (!data || data.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>График появится после первой тренировки</Text>
        </View>
      </View>
    );
  }

  const width = 330;
  const height = 140;
  const padX = 28;
  const padY = 24;

  // The scale covers both the actual measurements and the trend values.
  // A trend line is drawn only when at least two points carry a finite trend.
  const trendValues: number[] = [];
  for (const d of data) {
    if (typeof d.trend === 'number' && Number.isFinite(d.trend)) trendValues.push(d.trend);
  }
  const hasTrend = trendValues.length >= 2;
  const values = hasTrend ? [...data.map((d) => d.value), ...trendValues] : data.map((d) => d.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal === 0 ? 1 : maxVal - minVal;
  const toY = (value: number) => height - padY - ((value - minVal) / range) * (height - padY * 2);

  const points = data.map((d, idx) => {
    const x = data.length === 1
      ? width / 2
      : padX + (idx / (data.length - 1)) * (width - padX * 2);
    const y = toY(d.value);
    const labelIndices = new Set([0, Math.round((data.length - 1) / 4), Math.round((data.length - 1) / 2), Math.round((3 * (data.length - 1)) / 4), data.length - 1]);
    const showLabel = data.length <= 5 || labelIndices.has(idx);
    const showValue = data.length <= 5 || idx === data.length - 1 || d.value === maxVal;
    return { x, y, ...d, showLabel, showValue };
  });

  const pathD = buildLinePath(points);

  const areaD = points.length > 1
    ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${height - padY} L ${points[0].x.toFixed(1)} ${height - padY} Z`
    : '';

  const trendPoints: { x: number; y: number }[] = [];
  if (hasTrend) {
    for (const pt of points) {
      if (typeof pt.trend !== 'number' || !Number.isFinite(pt.trend)) continue;
      trendPoints.push({ x: pt.x, y: toY(pt.trend) });
    }
  }
  const trendPathD = trendPoints.length > 1 ? buildLinePath(trendPoints) : '';
  const showTrendLegend = trendPathD.length > 0;

  const gradId = `cg_${accentColor.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        <View style={[styles.latestPill, { borderColor: `${accentColor}44`, backgroundColor: `${accentColor}16` }]}>
          <Text style={[styles.latestValue, { color: accentColor }]}>
            {data[data.length - 1].value} {unit}
          </Text>
        </View>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={accentColor} stopOpacity="0.16" />
            <Stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
          </LinearGradient>
        </Defs>

        <Line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke={COLORS.borderSubtle}
          strokeOpacity="0.5"
          strokeDasharray="3 4"
          strokeWidth="1"
        />
        <Line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke={COLORS.borderSubtle}
          strokeOpacity="0.6"
          strokeWidth="1"
        />

        {points.length > 1 && (
          <>
            <Path d={areaD} fill={`url(#${gradId})`} />
            <Path
              d={pathD}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {showTrendLegend && (
              <Path
                d={trendPathD}
                fill="none"
                stroke={trendColor}
                strokeWidth="2"
                strokeDasharray="5 4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
          </>
        )}

        {points.map((pt, idx) => {
          const isLast = idx === points.length - 1;
          return (
            <React.Fragment key={idx}>
              {isLast && (
                <Circle
                  cx={pt.x}
                  cy={pt.y}
                  r="7.5"
                  fill={accentColor}
                  fillOpacity="0.14"
                />
              )}
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={isLast ? "4.2" : "3"}
                fill={isLast ? accentColor : COLORS.bgCard}
                stroke={accentColor}
                strokeWidth={isLast ? "1.8" : "2"}
              />
              {pt.showValue && (
                <SvgText
                  x={pt.x}
                  y={pt.y - 9}
                  fill={COLORS.textPrimary}
                  fontSize="9"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {pt.value}
                </SvgText>
              )}
              {pt.showLabel && (
                <SvgText
                  x={pt.x}
                  y={height - 6}
                  fill={COLORS.textMuted}
                  fontSize="8"
                  textAnchor="middle"
                >
                  {pt.label}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}
      </Svg>

      {showTrendLegend && (
        <View style={styles.trendLegend}>
          <Svg width={20} height={6}>
            <Line
              x1="0"
              y1="3"
              x2="20"
              y2="3"
              stroke={trendColor}
              strokeWidth="2"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
          </Svg>
          <Text style={styles.trendLegendText}>{trendLabel}</Text>
        </View>
      )}
    </View>
  );
});

const createStyles = () => StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderSubtle,
    borderTopColor: COLORS.glassEdgeTop,
    padding: 15,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  title: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.9,
  },
  latestPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  latestValue: {
    fontSize: 12.5,
    fontWeight: '600',
    fontFamily: FONTS.mono,
  },
  trendLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  trendLegendText: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  emptyBox: {
    marginTop: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: COLORS.bgInput,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderSubtle,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    lineHeight: 16,
  },
});
