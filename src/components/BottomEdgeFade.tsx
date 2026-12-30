import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS, useThemeId } from '../constants/theme';

export const BottomEdgeFade: React.FC = React.memo(() => {
  const themeId = useThemeId();
  const gradId = `bottom_edge_fade_${themeId}`;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={COLORS.bgDeep} stopOpacity="0" />
            <Stop offset="58%" stopColor={COLORS.bgDeep} stopOpacity="0.72" />
            <Stop offset="100%" stopColor={COLORS.bgDeep} stopOpacity="0.98" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 82,
    zIndex: 690,
  },
});
