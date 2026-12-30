import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { ANIM_MS, useReduceMotion } from '../constants/theme';
import { IOS_DECEL } from './ScreenReveal';

interface Props {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: PressableProps['accessibilityRole'];
  accessibilityState?: PressableProps['accessibilityState'];
  'aria-selected'?: boolean;
  accessibilityHint?: string;
  hitSlop?: PressableProps['hitSlop'];
  onLayout?: PressableProps['onLayout'];
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const AnimatedPressableCard: React.FC<Props> = React.memo(({
  children,
  onPress,
  style,
  scaleTo = 0.97,
  disabled = false,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityState,
  'aria-selected': ariaSelected,
  accessibilityHint,
  hitSlop,
  onLayout,
}) => {
  const press = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();

  useEffect(() => () => { press.stopAnimation(); }, [press]);

  const handlePressIn = useCallback(() => {
    press.stopAnimation();
    if (reduceMotion) {
      press.setValue(1);
      return;
    }
    Animated.timing(press, {
      toValue: 1,
      duration: ANIM_MS.pressIn,
      easing: IOS_DECEL,
      useNativeDriver: true,
    }).start();
  }, [press, reduceMotion]);

  const handlePressOut = useCallback(() => {
    press.stopAnimation();
    if (reduceMotion) {
      press.setValue(0);
      return;
    }
    Animated.spring(press, {
      toValue: 0,
      stiffness: 520,
      damping: 28,
      mass: 0.55,
      useNativeDriver: true,
    }).start();
  }, [press, reduceMotion]);

  const scale = useMemo(
    () =>
      press.interpolate({
        inputRange: [0, 1],
        outputRange: [1, reduceMotion ? 1 : scaleTo],
      }),
    [press, reduceMotion, scaleTo]
  );

  const opacity = useMemo(
    () =>
      press.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.94],
      }),
    [press]
  );

  const webStyle = (Platform.OS === 'web'
    ? { userSelect: 'none', cursor: disabled ? 'default' : 'pointer', touchAction: 'manipulation' }
    : null) as ViewStyle | null;

  return (
    <AnimatedPressable
      onLayout={onLayout}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      aria-selected={ariaSelected}
      aria-checked={accessibilityState?.checked}
      accessibilityState={{ ...(accessibilityState || {}), disabled: disabled || !!accessibilityState?.disabled }}
      android_disableSound
      style={[style, webStyle, { opacity, transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
});
