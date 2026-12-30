import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, useThemeStyles } from '../constants/theme';

interface SkeletonBlockProps {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  width = '100%',
  height = 14,
  borderRadius = 8,
  style,
}) => {
  const styles = useThemeStyles(createStyles);
  const pulse = useRef(new Animated.Value(0.38)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.72,
          duration: 720,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.36,
          duration: 720,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        styles.base,
        {
          width,
          height,
          borderRadius,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
};

export const SkeletonLines: React.FC<{ lines?: number; style?: StyleProp<ViewStyle> }> = ({
  lines = 3,
  style,
}) => {
  const styles = useThemeStyles(createStyles);
  const widths: `${number}%`[] = ['92%', '78%', '64%', '85%'];
  return (
    <View style={[styles.linesWrap, style]}>
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          width={widths[idx % widths.length]}
          height={11}
          borderRadius={6}
        />
      ))}
    </View>
  );
};

const createStyles = () => StyleSheet.create({
  base: {
    backgroundColor: COLORS.bgElevated,
  },
  linesWrap: {
    gap: 8,
    width: '100%',
  },
});
