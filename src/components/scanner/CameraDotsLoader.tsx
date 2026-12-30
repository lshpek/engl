import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const FLUID_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const FLUID_IN = Easing.bezier(0.4, 0, 1, 1);

export const CameraDotsLoader: React.FC<{
  active: boolean;
  reduceMotion: boolean;
  color: string;
}> = React.memo(({ active, reduceMotion, color }) => {
  const [shown, setShown] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const dots = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    if (active) {
      delayTimer = setTimeout(() => setShown(true), 180);
    } else if (shown) {
      Animated.timing(fade, {
        toValue: 0,
        duration: 140,
        easing: FLUID_IN,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setShown(false);
      });
    }
    return () => {
      if (delayTimer) clearTimeout(delayTimer);
    };
  }, [active, shown, fade]);

  useEffect(() => {
    if (!shown) return;
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: 180,
      easing: FLUID_OUT,
      useNativeDriver: true,
    }).start();

    if (reduceMotion) {
      dots.forEach((d) => d.setValue(0));
      return;
    }

    const loops = dots.map((dot, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(idx * 125),
          Animated.timing(dot, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 300,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, (2 - idx) * 125) + 140),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => {
      loops.forEach((l) => l.stop());
      dots.forEach((d) => d.setValue(0));
    };
  }, [shown, reduceMotion, fade, dots]);

  if (!shown) return null;

  return (
    <Animated.View pointerEvents="none" style={[dotStyles.wrap, { opacity: fade }]}>
      <View style={dotStyles.pill}>
        {dots.map((dot, i) => (
          <Animated.View
            key={i}
            style={[
              dotStyles.dot,
              {
                backgroundColor: color,
                opacity: dot.interpolate({ inputRange: [0, 1], outputRange: [0.42, 1] }),
                transform: [
                  { translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [0, -9] }) },
                  { scale: dot.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.14] }) },
                ],
              },
            ]}
          />
        ))}
      </View>
    </Animated.View>
  );
});

const dotStyles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(10, 11, 15, 0.72)',
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
});
