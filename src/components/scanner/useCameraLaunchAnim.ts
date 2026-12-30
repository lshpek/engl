import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

const FLUID_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const FLUID_CLOSE = Easing.bezier(0.32, 0, 0.67, 0);

export function useCameraLaunchAnim(visible: boolean, reduceMotion: boolean) {
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const closingRef = useRef(false);
  const backdropAnim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const frameAnim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const closeMode = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    backdropAnim.stopAnimation();
    frameAnim.stopAnimation();

    if (visible) {
      closingRef.current = false;
      mountedRef.current = true;
      setMounted(true);
      closeMode.setValue(0);

      if (reduceMotion) {
        backdropAnim.setValue(1);
        frameAnim.setValue(1);
        return;
      }

      backdropAnim.setValue(0);
      frameAnim.setValue(0);

      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 240,
          easing: FLUID_OUT,
          useNativeDriver: true,
        }),
        Animated.timing(frameAnim, {
          toValue: 1,
          duration: 300,
          easing: FLUID_OUT,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }

    if (!mountedRef.current || closingRef.current) return;

    if (reduceMotion) {
      backdropAnim.setValue(0);
      frameAnim.setValue(0);
      mountedRef.current = false;
      setMounted(false);
      return;
    }

    closeMode.setValue(1);
    Animated.parallel([
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 265,
        easing: FLUID_CLOSE,
        useNativeDriver: true,
      }),
      Animated.timing(frameAnim, {
        toValue: 0,
        duration: 265,
        easing: FLUID_CLOSE,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        mountedRef.current = false;
        setMounted(false);
      }
    });
  }, [visible, reduceMotion, backdropAnim, frameAnim, closeMode]);

  const animateClose = useCallback(
    (onDone: () => void) => {
      if (closingRef.current) return;
      if (reduceMotion) {
        mountedRef.current = false;
        setMounted(false);
        onDone();
        return;
      }
      closingRef.current = true;
      closeMode.setValue(1);
      backdropAnim.stopAnimation();
      frameAnim.stopAnimation();
      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 265,
          easing: FLUID_CLOSE,
          useNativeDriver: true,
        }),
        Animated.timing(frameAnim, {
          toValue: 0,
          duration: 265,
          easing: FLUID_CLOSE,
          useNativeDriver: true,
        }),
      ]).start(() => {
        closingRef.current = false;
        mountedRef.current = false;
        setMounted(false);
        onDone();
      });
    },
    [reduceMotion, backdropAnim, frameAnim, closeMode]
  );

  const backdropStyle = useMemo(() => ({ opacity: backdropAnim }), [backdropAnim]);

  const frameStyle = useMemo(
    () => ({
      opacity: frameAnim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.9, 1] }),
      transform: [
        { translateY: frameAnim.interpolate({ inputRange: [0, 1], outputRange: [44, 0] }) },
        { scale: frameAnim.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) },
      ],
    }),
    [frameAnim]
  );

  return { mounted, backdropStyle, frameStyle, animateClose };
}
