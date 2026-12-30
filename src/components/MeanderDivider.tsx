import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { COLORS } from '../constants/theme';

interface MeanderDividerProps {
  color?: string;
  opacity?: number;
  progress?: number; // 0..1 optional filled progress bar mode
  height?: number;
}

/**
 * Lightweight Greek meander SVG divider / progress accent.
 * Uses pure vector paths (zero raster assets, 90 FPS safe on Honor X8a).
 */
export const MeanderDivider: React.FC<MeanderDividerProps> = ({
  color,
  opacity = 0.42,
  progress,
  height = 8,
}) => {
  const strokeColor = color || COLORS.neon;
  // Repeating Greek key unit (24px wide, 8px tall)
  const units = 16;
  const unitW = 20;
  const totalW = units * unitW;
  let d = 'M0 7';
  for (let i = 0; i < units; i++) {
    const x = i * unitW;
    d += ` L${x + 14} 7 L${x + 14} 1 L${x + 4} 1 L${x + 4} 5 L${x + 10} 5 L${x + 10} 3 L${x + 7} 3 M${x + 14} 7 L${x + 20} 7`;
  }

  if (typeof progress === 'number') {
    const clamped = Math.max(0, Math.min(1, progress));
    return (
      <View style={[styles.wrap, { height }]}>
        <Svg width="100%" height={height} viewBox={`0 0 ${totalW} 8`} preserveAspectRatio="xMinYMid slice">
          <Path d={d} stroke={strokeColor} strokeOpacity={0.2} strokeWidth={1.1} fill="none" />
        </Svg>
        <View style={[styles.progressClip, { width: `${Math.round(clamped * 100)}%`, height }]}>
          <Svg width={totalW} height={height} viewBox={`0 0 ${totalW} 8`} preserveAspectRatio="xMinYMid slice">
            <Path d={d} stroke={strokeColor} strokeOpacity={0.9} strokeWidth={1.25} fill="none" />
          </Svg>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { height }]}>
      <Svg width="100%" height={height} viewBox={`0 0 ${totalW} 8`} preserveAspectRatio="xMinYMid slice">
        <Path d={d} stroke={strokeColor} strokeOpacity={opacity} strokeWidth={1.1} fill="none" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  progressClip: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
  },
});

export default MeanderDivider;
