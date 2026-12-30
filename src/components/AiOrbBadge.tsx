import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleProp, View, ViewStyle } from 'react-native';
import { COLORS } from '../constants/theme';

const AI_OLYMPUS_ICON = require('../../assets/ai_olympus_icon.jpg');

interface AiOrbBadgeProps {
  size?: number;
  accentColor?: string;
  pulse?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Flagship KALOS antique marble AI emblem with clean circular crop and optional soft pulse.
 */
export const AiOrbBadge: React.FC<AiOrbBadgeProps> = React.memo(({
  size = 38,
  pulse = false,
  style,
}) => {
  const radius = size / 2;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!pulse) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, pulseAnim]);

  const inner = (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: COLORS.bgCard,
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.14)',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Image
        source={AI_OLYMPUS_ICON}
        style={{ width: size, height: size, borderRadius: radius }}
        resizeMode="cover"
      />
    </View>
  );

  if (!pulse) return inner;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size + 8,
          height: size + 8,
          borderRadius: (size + 8) / 2,
          borderWidth: 1.5,
          borderColor: 'rgba(239, 236, 230, 0.45)',
          backgroundColor: 'rgba(239, 236, 230, 0.08)',
          opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.58] }),
          transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.14] }) }],
        }}
      />
      <Animated.View
        style={{
          transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
        }}
      >
        {inner}
      </Animated.View>
    </View>
  );
});
