import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, GestureResponderHandlers, LayoutAnimation, LayoutChangeEvent, PanResponder, Platform, StyleProp, StyleSheet, UIManager, View, ViewStyle } from 'react-native';
import { useReduceMotion } from '../constants/theme';
import { hapticLight } from '../utils/haptics';

/**
 * High-initial-velocity iOS/Apple deceleration curve.
 * Minimizes perceived 16.6ms frame steps on 60Hz displays so motion feels 120Hz-smooth.
 */
export const IOS_DECEL = Easing.bezier(0.2, 0.9, 0.2, 1);
export const IOS_EXIT = Easing.bezier(0.4, 0, 1, 1);

export interface SheetAnimationOptions {
  openMs?: number;
  closeMs?: number;
  slideOffset?: number;
  scaleFrom?: number;
  /** Optional dismiss callback enabled when user drags the top grabber/header down */
  onDismiss?: () => void;
  /** Downward drag distance in px required to dismiss (default 88) */
  dismissThreshold?: number;
}

/**
 * Smooth native-driver open, close & interactive drag-to-dismiss lifecycle for Modal sheets.
 * Attach `dragHandleHandlers` to the top grabber/header bar to allow dragging up (rubber-band)
 * and dragging down to smoothly close.
 */
export type SheetDetent = 'full' | 'default' | 'half';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  } catch {}
}

export function useSheetAnimation(
  visible: boolean,
  optionsOrOpenMs?: number | SheetAnimationOptions,
  legacyCloseMs?: number
): {
  mounted: boolean;
  detent: SheetDetent;
  anim: Animated.Value;
  dragY: Animated.Value;
  dragHandleHandlers: GestureResponderHandlers;
  backdropStyle: { opacity: Animated.AnimatedMultiplication<number> | Animated.Value };
  sheetStyle: any;
} {
  const opts: SheetAnimationOptions =
    typeof optionsOrOpenMs === 'number'
      ? { openMs: optionsOrOpenMs, closeMs: legacyCloseMs }
      : (optionsOrOpenMs || {});

  const openMs = opts.openMs ?? 220;
  const closeMs = opts.closeMs ?? 135;
  const slideOffset = opts.slideOffset ?? 32;
  const scaleFrom = opts.scaleFrom ?? 0.975;

  const reduceMotion = useReduceMotion();
  const [mounted, setMounted] = useState(visible);
  const [detent, setDetent] = useState<SheetDetent>('default');
  const detentRef = useRef<SheetDetent>('default');
  const baseOffsetRef = useRef<number>(0);

  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const onDismissRef = useRef(opts.onDismiss);
  onDismissRef.current = opts.onDismiss;
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const draggingDismissRef = useRef(false);

  const getHalfOffset = () => {
    const winH = Dimensions.get('window').height || 780;
    return Math.max(220, Math.min(360, Math.round(winH * 0.38)));
  };

  const snapToDetent = (next: SheetDetent) => {
    const prev = detentRef.current;
    detentRef.current = next;
    const targetY = next === 'half' ? getHalfOffset() : 0;
    baseOffsetRef.current = targetY;

    if (prev !== next) {
      hapticLight();
      if (!reduceMotionRef.current && (prev === 'full' || next === 'full')) {
        try {
          LayoutAnimation.configureNext({
            duration: 220,
            create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
            update: { type: LayoutAnimation.Types.spring, springDamping: 0.82 },
          });
        } catch {}
      }
      setDetent(next);
    }

    if (reduceMotionRef.current) {
      dragY.setValue(targetY);
      return;
    }
    Animated.spring(dragY, {
      toValue: targetY,
      stiffness: 390,
      damping: 31,
      mass: 0.68,
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    if (visible) {
      draggingDismissRef.current = false;
      detentRef.current = 'default';
      baseOffsetRef.current = 0;
      setDetent('default');
      setMounted(true);
      anim.stopAnimation();
      dragY.stopAnimation();
      dragY.setValue(0);
      if (reduceMotion) {
        anim.setValue(1);
        return;
      }
      anim.setValue(0);
      const openAnim = Animated.spring(anim, {
        toValue: 1,
        stiffness: 340,
        damping: 30,
        mass: 0.74,
        useNativeDriver: true,
      });
      openAnim.start();
      return () => openAnim.stop();
    }

    if (!mounted) return;
    anim.stopAnimation();
    if (reduceMotion || draggingDismissRef.current) {
      anim.setValue(0);
      dragY.setValue(0);
      draggingDismissRef.current = false;
      detentRef.current = 'default';
      baseOffsetRef.current = 0;
      setDetent('default');
      setMounted(false);
      return;
    }
    const closeAnim = Animated.timing(anim, {
      toValue: 0,
      duration: closeMs,
      easing: IOS_EXIT,
      useNativeDriver: true,
    });
    closeAnim.start(({ finished }) => {
      if (finished) {
        dragY.setValue(0);
        detentRef.current = 'default';
        baseOffsetRef.current = 0;
        setDetent('default');
        setMounted(false);
      }
    });
    return () => closeAnim.stop();
  }, [visible, reduceMotion, openMs, closeMs, anim, dragY, mounted]);

  useEffect(
    () => () => {
      anim.stopAnimation();
      dragY.stopAnimation();
    },
    [anim, dragY]
  );

  const dismissAnimated = () => {
    draggingDismissRef.current = true;
    hapticLight();
    const exitY = Math.max(460, Math.round((Dimensions.get('window').height || 780) * 0.72));
    if (reduceMotionRef.current) {
      dragY.setValue(0);
      anim.setValue(0);
      onDismissRef.current?.();
      return;
    }
    Animated.parallel([
      Animated.timing(dragY, {
        toValue: exitY,
        duration: 185,
        easing: IOS_EXIT,
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 0,
        duration: 180,
        easing: IOS_EXIT,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismissRef.current?.();
    });
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx) * 1.1,
        onPanResponderGrant: () => {
          dragY.stopAnimation();
        },
        onPanResponderMove: (_, g) => {
          const rawY = baseOffsetRef.current + g.dy;
          if (rawY >= 0) {
            dragY.setValue(rawY);
          } else {
            // Smooth iOS elastic rubber-band resistance when pulling upward
            dragY.setValue(-Math.min(54, Math.sqrt(-rawY) * 4.6));
          }
        },
        onPanResponderRelease: (_, g) => {
          const cur = detentRef.current;
          const halfY = getHalfOffset();
          const canDismiss = Boolean(onDismissRef.current);

          // Dragging UP
          if (g.dy < -42 || g.vy < -0.48) {
            if (cur === 'half') {
              snapToDetent('default');
              return;
            }
            if (cur === 'default') {
              snapToDetent('full');
              return;
            }
            snapToDetent('full');
            return;
          }

          // Dragging DOWN from FULL screen
          if (cur === 'full') {
            if (canDismiss && (g.dy > halfY * 1.45 || (g.dy > 90 && g.vy > 1.25))) {
              dismissAnimated();
              return;
            }
            if (g.dy > halfY * 0.85) {
              snapToDetent('half');
              return;
            }
            if (g.dy > 48 || g.vy > 0.52) {
              snapToDetent('default');
              return;
            }
            snapToDetent('full');
            return;
          }

          // Dragging DOWN from HALF screen -> below middle closes immediately
          if (cur === 'half') {
            if (canDismiss && (g.dy > 38 || g.vy > 0.42)) {
              dismissAnimated();
              return;
            }
            snapToDetent('half');
            return;
          }

          // Dragging DOWN from DEFAULT:
          // - Pull past middle (or fast downward flick) -> close
          // - Pull moderately to middle -> snap & hold at half-screen
          if (canDismiss && (g.dy > halfY * 1.05 || (g.dy > 60 && g.vy > 0.92))) {
            dismissAnimated();
            return;
          }
          if (g.dy > 64) {
            snapToDetent('half');
            return;
          }
          snapToDetent('default');
        },
        onPanResponderTerminate: () => {
          snapToDetent(detentRef.current);
        },
      }),
    [anim, dragY]
  );

  const backdropStyle = useMemo(
    () => ({
      opacity: Animated.multiply(
        anim,
        dragY.interpolate({
          inputRange: [-40, 0, 260, 480],
          outputRange: [1, 1, 0.58, 0.08],
          extrapolate: 'clamp',
        })
      ),
    }),
    [anim, dragY]
  );

  const sheetStyle = useMemo(
    () => ({
      opacity: anim.interpolate({
        inputRange: [0, 0.35, 1],
        outputRange: [0, 0.92, 1],
      }),
      ...(detent === 'full'
        ? {
            height: '100%' as const,
            maxHeight: '100%' as const,
            marginTop: 0,
            marginBottom: 0,
            borderRadius: 0,
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
          }
        : {}),
      transform: [
        {
          translateY: Animated.add(
            anim.interpolate({
              inputRange: [0, 1],
              outputRange: [reduceMotion ? 0 : slideOffset, 0],
            }),
            dragY
          ),
        },
        {
          scale: anim.interpolate({
            inputRange: [0, 1],
            outputRange: [reduceMotion ? 1 : scaleFrom, 1],
          }),
        },
      ],
    }),
    [anim, dragY, detent, reduceMotion, slideOffset, scaleFrom]
  );

  return {
    mounted,
    detent,
    anim,
    dragY,
    dragHandleHandlers: panResponder.panHandlers,
    backdropStyle,
    sheetStyle,
  };
}

interface RevealBlockProps {
  children: React.ReactNode;
  /** Stagger index (0, 1, 2, 3...) for smooth top-to-bottom cascade */
  index?: number;
  /** Delay step in ms per index (default 24ms for crisp 120Hz-feel wave) */
  stepMs?: number;
  /** Optional progressive mount delay in ms so heavy below-the-fold blocks never block Frame 0 */
  deferMs?: number;
  /** Initial vertical offset in px (positive = glides up smoothly, default 6) */
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Top-to-bottom progressive reveal block (100% useNativeDriver: true).
 * Tight stagger + short travel + IOS_DECEL gives a single liquid wave without 60Hz judder.
 */
export const RevealBlock: React.FC<RevealBlockProps> = React.memo(({
  children,
  index = 0,
  stepMs = 26,
  deferMs = 0,
  offsetY = 10,
  style,
}) => {
  const reduceMotion = useReduceMotion();
  const [ready, setReady] = useState(deferMs <= 0 || reduceMotion);
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (ready) return;
    let rafId: number | null = null;
    const t = setTimeout(() => {
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => setReady(true));
      } else {
        setReady(true);
      }
    }, deferMs);
    return () => {
      clearTimeout(t);
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [deferMs, ready]);

  useEffect(() => {
    if (!ready) return;
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const cappedIdx = Math.min(index, 4);
    const delay = Math.max(0, cappedIdx * stepMs - deferMs);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 230,
      delay,
      easing: IOS_DECEL,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [ready, reduceMotion, index, stepMs, deferMs, progress]);

  const animatedStyle = useMemo(
    () => ({
      opacity: progress,
      transform: [
        {
          translateY: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [reduceMotion ? 0 : offsetY, 0],
          }),
        },
        {
          scale: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [reduceMotion ? 1 : 0.988, 1],
          }),
        },
      ],
    }),
    [progress, reduceMotion, offsetY]
  );

  if (!ready) return null;

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
});

interface ScreenEntranceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  offsetY?: number;
}

/**
 * Full-screen entrance transition (e.g. launching ActiveWorkoutScreen).
 * Runs 100% on the native UI thread with zero layout recalculation.
 */
export const ScreenEntrance: React.FC<ScreenEntranceProps> = React.memo(({
  children,
  style,
  offsetY = 18,
}) => {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 210,
      easing: IOS_DECEL,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, reduceMotion]);

  const animStyle = useMemo(
    () => ({
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion ? 0 : offsetY, 0] }) },
        { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion ? 1 : 0.985, 1] }) },
      ],
    }),
    [progress, reduceMotion, offsetY]
  );

  return <Animated.View style={[styles.flex1, style, animStyle]}>{children}</Animated.View>;
});

interface AnimatedProgressBarProps {
  /** Normalized progress value between 0 and 1 */
  progress: number;
  color: string;
  trackStyle?: StyleProp<ViewStyle>;
  fillStyle?: StyleProp<ViewStyle>;
  duration?: number;
  animateOnMount?: boolean;
}

/**
 * 100% GPU-driven progress bar using translateX inside an overflow:hidden track.
 * Preserves crisp borderRadius and never triggers Android layout passes.
 */
export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = React.memo(({
  progress,
  color,
  trackStyle,
  fillStyle,
  duration = 380,
  animateOnMount = true,
}) => {
  const reduceMotion = useReduceMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const [trackWidth, setTrackWidth] = useState(0);
  const anim = useRef(new Animated.Value(reduceMotion || !animateOnMount ? clamped : 0)).current;

  useEffect(() => {
    anim.stopAnimation();
    if (reduceMotion) {
      anim.setValue(clamped);
      return;
    }
    if (animateOnMount && trackWidth <= 0) {
      return;
    }
    const t = Animated.timing(anim, {
      toValue: clamped,
      duration,
      easing: IOS_DECEL,
      useNativeDriver: true,
    });
    t.start();
    return () => {
      t.stop();
      anim.stopAnimation();
    };
  }, [clamped, duration, reduceMotion, anim, trackWidth, animateOnMount]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
    }
  };

  const fillTransform = useMemo(() => {
    if (trackWidth <= 0) {
      return { width: animateOnMount && !reduceMotion ? 0 : (`${Math.round(clamped * 100)}%` as const) };
    }
    return {
      width: trackWidth,
      transform: [
        {
          translateX: anim.interpolate({
            inputRange: [0, 1],
            outputRange: [-trackWidth, 0],
          }),
        },
      ],
    };
  }, [trackWidth, anim, clamped, animateOnMount, reduceMotion]);

  return (
    <View style={[styles.trackBase, trackStyle]} onLayout={handleLayout}>
      <Animated.View
        style={[
          styles.fillBase,
          fillStyle,
          { backgroundColor: color },
          fillTransform,
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  trackBase: { overflow: 'hidden' },
  fillBase: { height: '100%', borderRadius: 999 },
});
