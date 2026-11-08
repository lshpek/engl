import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Line, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../constants/theme';

interface DataPoint {
  label: string;
  value: number;
}

interface Props {
  title: string;
  unit: string;
  data: DataPoint[];
  accentColor?: string;
}

export const SvgLineChart: React.FC<Props> = ({
  title,
  unit,
  data,
  accentColor = COLORS.neon,
}) => {
  if (!data || data.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.emptyText}>Недостаточно точек для построения графика</Text>
      </View>
    );
  }

  const width = 330;
  const height = 140;
  const padX = 28;
  const padY = 24;

  const values = data.map((d) => d.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal === 0 ? 1 : maxVal - minVal;

  const points = data.map((d, idx) => {
    const x = data.length === 1
      ? width / 2
      : padX + (idx / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - ((d.value - minVal) / range) * (height - padY * 2);
    const labelIndices = new Set([0, Math.round((data.length - 1) / 4), Math.round((data.length - 1) / 2), Math.round((3 * (data.length - 1)) / 4), data.length - 1]);
    const showLabel = data.length <= 5 || labelIndices.has(idx);
    const showValue = data.length <= 5 || idx === data.length - 1 || d.value === maxVal;
    return { x, y, ...d, showLabel, showValue };
  });

  const pathD = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.latestValue, { color: accentColor }]}>
          {data[data.length - 1].value} {unit}
        </Text>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke={COLORS.border}
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <Line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke={COLORS.border}
          strokeWidth="1"
        />

        {points.length > 1 && (
          <Path
            d={pathD}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.5"
          />
        )}

        {points.map((pt, idx) => (
          <React.Fragment key={idx}>
            <Circle
              cx={pt.x}
              cy={pt.y}
              r="4"
              fill={COLORS.bgDeep}
              stroke={accentColor}
              strokeWidth="2.5"
            />
            {pt.showValue && (
              <SvgText
                x={pt.x}
                y={pt.y - 8}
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
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  title: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  latestValue: {
    fontSize: 14,
    fontWeight: '900',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 12,
    paddingVertical: 12,
  },
});
