import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, ImageProps, StyleProp, ImageStyle } from 'react-native';
import { useReduceMotion } from '../constants/theme';
import { IOS_DECEL } from './ScreenReveal';

interface FadeInImageProps extends Omit<ImageProps, 'style'> {
  style?: StyleProp<ImageStyle>;
  fadeDurationMs?: number;
}

/**
 * Smooth native-driver fade-in image wrapper so progress photos and previews never pop in harshly.
 */
export const FadeInImage: React.FC<FadeInImageProps> = React.memo(({
  style,
  fadeDurationMs = 180,
  onLoadEnd,
  ...rest
}) => {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => () => { opacity.stopAnimation(); }, [opacity]);

  const handleLoadEnd = useCallback(() => {
    if (reduceMotion) {
      opacity.setValue(1);
    } else {
      Animated.timing(opacity, {
        toValue: 1,
        duration: fadeDurationMs,
        easing: IOS_DECEL,
        useNativeDriver: true,
      }).start();
    }
    onLoadEnd?.();
  }, [fadeDurationMs, onLoadEnd, opacity, reduceMotion]);

  return (
    <Animated.Image
      {...rest}
      onLoadEnd={handleLoadEnd}
      style={[style, { opacity }]}
    />
  );
});
