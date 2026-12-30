import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { COLORS, SHADOW, useReduceMotion, useThemeStyles, isLightTheme } from '../constants/theme';
import { formatRestTime, playUiFeedbackSound } from '../utils/calculations';
import { Bell, Maximize2, Minimize2, X, Flag } from 'lucide-react-native';
import { AnimatedPressableCard } from './AnimatedPressableCard';
import { AnimatedProgressBar, IOS_DECEL } from './ScreenReveal';
import {
  VB, C, RING_R, RING_CIRC, INNER_HAIRLINE_R, DIAL_TICKS,
  MINI_VB, MINI_C, MINI_R, MINI_CIRC,
  parseNextSetLabel, formatFinishClock,
} from './restTimer/helpers';
import { createRestTimerStyles } from './restTimer/styles';

export interface OtherProgramTimer {
  key: string;
  programId: string;
  dayId: string;
  programName: string;
  dayTitle: string;
  totalSeconds: number;
  targetEndMs: number;
  startedAtMs: number;
}

interface Props {
  remainingSeconds: number;
  totalSeconds: number;
  elapsedRestSeconds: number;
  targetEndMs?: number;
  isActive: boolean;
  nextSetLabel?: string;
  onFinishWorkout?: () => void;
  onAddSeconds: (sec: number) => void;
  onReset: () => void;
  onDismiss: () => void;
  onOpenProgramSwitcher?: () => void;
  activeProgramCount?: number;
  otherRestTimers?: OtherProgramTimer[];
  onSwitchToProgram?: (programId: string, dayId: string) => void;
}

export const RestTimerOverlay: React.FC<Props> = React.memo(({
  remainingSeconds,
  totalSeconds,
  elapsedRestSeconds,
  targetEndMs,
  isActive,
  nextSetLabel,
  onFinishWorkout,
  onAddSeconds,
  onReset,
  onDismiss,
  otherRestTimers = [],
  onSwitchToProgram,
}) => {
  const styles = useThemeStyles(createRestTimerStyles);
  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const [expanded, setExpanded] = useState(true);

  const dialSize = Math.round(Math.min(316, Math.max(246, Math.min(width - 40, height * 0.43))));

  const overlayFade = useRef(new Animated.Value(0)).current;
  const contentEnter = useRef(new Animated.Value(0)).current;
  const dialMorph = useRef(new Animated.Value(0)).current;
  const controlsMorph = useRef(new Animated.Value(0)).current;
  const dockEnter = useRef(new Animated.Value(0)).current;
  const digitScale = useRef(new Animated.Value(1)).current;
  const finishPulse = useRef(new Animated.Value(1)).current;
  const isMorphingRef = useRef(false);
  const prevVisibleRef = useRef(false);

  // Smooth 60fps ring sweep driven directly from exact targetEndMs (zero prop-fighting, zero drift)
  const mainArcRef = useRef<any>(null);
  const targetEndMsRef = useRef(targetEndMs || 0);
  const totalSecondsRef = useRef(totalSeconds);
  const rawFrac = totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;
  const targetFracRef = useRef(rawFrac);
  const currentFracRef = useRef(rawFrac);
  const mountDashOffsetRef = useRef(RING_CIRC * (1 - rawFrac));

  targetEndMsRef.current = targetEndMs || 0;
  totalSecondsRef.current = totalSeconds;
  targetFracRef.current = rawFrac;

  useEffect(() => {
    if (!expanded || !isActive) return;
    const applyOffset = (fracVal: number) => {
      const clamped = Math.max(0, Math.min(1, fracVal));
      const offset = RING_CIRC * (1 - clamped);
      const node = mainArcRef.current;
      if (!node) return;
      if (typeof node.setNativeProps === 'function') {
        node.setNativeProps({ strokeDashoffset: offset });
      } else if (typeof node.setAttribute === 'function') {
        node.setAttribute('stroke-dashoffset', String(offset));
      }
    };

    if (reduceMotion) {
      currentFracRef.current = targetFracRef.current;
      applyOffset(currentFracRef.current);
      return;
    }

    let rafId: number | null = null;
    let lastTs = 0;

    const getLiveFrac = () => {
      const tot = totalSecondsRef.current;
      if (tot <= 0) return 0;
      const endMs = targetEndMsRef.current;
      if (endMs > 0) {
        return Math.max(0, Math.min(1, (endMs - Date.now()) / (tot * 1000)));
      }
      return targetFracRef.current;
    };

    currentFracRef.current = getLiveFrac();
    applyOffset(currentFracRef.current);

    const tick = (ts: number) => {
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      const liveTarget = getLiveFrac();
      const diff = liveTarget - currentFracRef.current;
      if (Math.abs(diff) > 0.0003) {
        const speed = Math.abs(diff) > 0.04 ? 16 : 10;
        currentFracRef.current += diff * Math.min(1, dt * speed);
        applyOffset(currentFracRef.current);
      } else if (currentFracRef.current !== liveTarget) {
        currentFracRef.current = liveTarget;
        applyOffset(currentFracRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [expanded, isActive, reduceMotion]);

  const triggerDigitPulse = useCallback(() => {
    if (reduceMotion) return;
    digitScale.stopAnimation();
    digitScale.setValue(0.95);
    Animated.spring(digitScale, {
      toValue: 1,
      stiffness: 540,
      damping: 26,
      mass: 0.45,
      useNativeDriver: true,
    }).start();
  }, [digitScale, reduceMotion]);

  const handleToggleExpand = useCallback((nextExpanded: boolean) => {
    if (nextExpanded === expanded || isMorphingRef.current) return;
    playUiFeedbackSound('tap');
    if (reduceMotion) {
      setExpanded(nextExpanded);
      return;
    }
    isMorphingRef.current = true;
    if (nextExpanded) {
      Animated.timing(dockEnter, {
        toValue: 0,
        duration: 95,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        isMorphingRef.current = false;
        setExpanded(true);
      });
    } else {
      Animated.parallel([
        Animated.timing(contentEnter, {
          toValue: 0,
          duration: 135,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dialMorph, {
          toValue: 0,
          duration: 135,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(controlsMorph, {
          toValue: 0,
          duration: 110,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        isMorphingRef.current = false;
        setExpanded(false);
      });
    }
  }, [expanded, reduceMotion, dockEnter, contentEnter, dialMorph, controlsMorph]);

  const isVisible = isActive || remainingSeconds > 0 || elapsedRestSeconds > 0;

  const handleAnimatedDismiss = useCallback((sound: 'tap' | 'finishSet' = 'tap') => {
    if (isMorphingRef.current) return;
    playUiFeedbackSound(sound);
    if (reduceMotion) {
      onDismiss();
      return;
    }
    isMorphingRef.current = true;
    if (expanded) {
      Animated.parallel([
        Animated.timing(overlayFade, {
          toValue: 0,
          duration: 155,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dialMorph, {
          toValue: 0,
          duration: 155,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(controlsMorph, {
          toValue: 0,
          duration: 120,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        isMorphingRef.current = false;
        onDismiss();
      });
    } else {
      Animated.timing(dockEnter, {
        toValue: 0,
        duration: 130,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        isMorphingRef.current = false;
        onDismiss();
      });
    }
  }, [expanded, reduceMotion, overlayFade, dialMorph, controlsMorph, dockEnter, onDismiss]);

  useEffect(() => {
    const justOpened = isVisible && !prevVisibleRef.current;
    prevVisibleRef.current = isVisible;
    if (!isVisible) return;

    if (justOpened && !expanded) {
      setExpanded(true);
      return;
    }

    overlayFade.stopAnimation();
    contentEnter.stopAnimation();
    dialMorph.stopAnimation();
    controlsMorph.stopAnimation();
    dockEnter.stopAnimation();
    isMorphingRef.current = false;

    if (reduceMotion) {
      overlayFade.setValue(1);
      contentEnter.setValue(1);
      dialMorph.setValue(1);
      controlsMorph.setValue(1);
      dockEnter.setValue(1);
      return;
    }

    if (expanded) {
      overlayFade.setValue(0);
      contentEnter.setValue(0);
      dialMorph.setValue(0);
      controlsMorph.setValue(0);
      const anim = Animated.parallel([
        Animated.timing(overlayFade, {
          toValue: 1,
          duration: 210,
          easing: IOS_DECEL,
          useNativeDriver: true,
        }),
        Animated.timing(contentEnter, {
          toValue: 1,
          duration: 215,
          easing: IOS_DECEL,
          useNativeDriver: true,
        }),
        Animated.spring(dialMorph, {
          toValue: 1,
          stiffness: 285,
          damping: 22,
          mass: 0.7,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(55),
          Animated.spring(controlsMorph, {
            toValue: 1,
            stiffness: 330,
            damping: 26,
            mass: 0.62,
            useNativeDriver: true,
          }),
        ]),
      ]);
      anim.start();
      return () => anim.stop();
    } else {
      dockEnter.setValue(0);
      const anim = Animated.spring(dockEnter, {
        toValue: 1,
        stiffness: 420,
        damping: 26,
        mass: 0.56,
        useNativeDriver: true,
      });
      anim.start(() => triggerDigitPulse());
      return () => anim.stop();
    }
  }, [isVisible, expanded, reduceMotion, overlayFade, contentEnter, dialMorph, controlsMorph, dockEnter, triggerDigitPulse]);

  useEffect(() => {
    if (remainingSeconds === 0 && isActive && !reduceMotion) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(finishPulse, { toValue: 1.03, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(finishPulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => {
        loop.stop();
        finishPulse.setValue(1);
      };
    }
    finishPulse.setValue(1);
  }, [remainingSeconds === 0, isActive, reduceMotion, finishPulse]);

  const autoDismissedRef = useRef(false);
  useEffect(() => {
    if (remainingSeconds > 0) {
      autoDismissedRef.current = false;
      return;
    }
    if (remainingSeconds === 0 && isActive && !autoDismissedRef.current) {
      autoDismissedRef.current = true;
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      const t = setTimeout(() => {
        handleAnimatedDismiss('finishSet');
      }, 900);
      return () => clearTimeout(t);
    }
  }, [remainingSeconds, isActive]);

  const parsedNext = useMemo(() => parseNextSetLabel(nextSetLabel), [nextSetLabel]);
  const finishClockText = useMemo(() => formatFinishClock(remainingSeconds, targetEndMs), [remainingSeconds, targetEndMs]);

  if (!isActive && remainingSeconds <= 0 && elapsedRestSeconds <= 0) return null;

  const isFinished = remainingSeconds === 0;
  const isWarning = !isFinished && remainingSeconds < 15;
  const ringColor = isFinished ? COLORS.success : isWarning ? '#FF9F0A' : COLORS.neon;

  // ═══════════════════════════════════════════════════════════════
  // COLLAPSED VIEW — iOS Live Activity Watch Dock (Pure OLED)
  // ═══════════════════════════════════════════════════════════════
  if (!expanded) {
    const miniDashOffset = MINI_CIRC * (1 - rawFrac);

    return (
      <Animated.View
        style={[
          styles.collapsedShell,
          isFinished && styles.collapsedShellFinished,
          {
            opacity: dockEnter.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.92, 1] }),
            transform: [
              { translateY: dockEnter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
              { scale: dockEnter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
            ],
          },
        ]}
      >
        <AnimatedProgressBar
          progress={rawFrac}
          color={ringColor}
          trackStyle={styles.collapsedProgressTrack}
          fillStyle={styles.collapsedProgressFill}
          duration={210}
        />

        <View style={styles.collapsedMain}>
          <TouchableOpacity
            activeOpacity={0.82}
            style={styles.collapsedLeftTap}
            accessibilityRole="button"
            accessibilityLabel="Развернуть таймер"
            onPress={() => handleToggleExpand(true)}
          >
            <Animated.View
              style={[
                styles.miniWatchWrap,
                { transform: [{ scale: isFinished ? finishPulse : digitScale }] },
              ]}
            >
              <Svg width={46} height={46} viewBox={`0 0 ${MINI_VB} ${MINI_VB}`}>
                <Circle
                  cx={MINI_C}
                  cy={MINI_C}
                  r={MINI_R}
                  stroke={COLORS.border}
                  strokeWidth="2.8"
                  fill={COLORS.bgCard}
                />
                <Circle
                  cx={MINI_C}
                  cy={MINI_C}
                  r={MINI_R}
                  stroke={ringColor}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={`${MINI_CIRC} ${MINI_CIRC}`}
                  strokeDashoffset={miniDashOffset}
                  transform={`rotate(-90 ${MINI_C} ${MINI_C})`}
                />
              </Svg>
              <View pointerEvents="none" style={styles.miniWatchCenter}>
                <Text
                  style={[
                    styles.miniWatchTime,
                    { color: isFinished ? COLORS.success : isWarning ? COLORS.warning : COLORS.textPrimary },
                  ]}
                  numberOfLines={1}
                >
                  {formatRestTime(remainingSeconds)}
                </Text>
              </View>
            </Animated.View>

            <View style={styles.collapsedInfo}>
              <View style={styles.collapsedStatusRow}>
                <Text style={[styles.collapsedEyebrow, isFinished && { color: COLORS.success }]} numberOfLines={1}>
                  {isFinished ? 'К подходу' : 'Отдых'}
                </Text>
                <Text style={styles.collapsedBellMeta} numberOfLines={1}>
                  · до {finishClockText}
                </Text>
              </View>
              <Text style={styles.collapsedElapsed} numberOfLines={1}>
                {parsedNext ? parsedNext.title : `${formatRestTime(elapsedRestSeconds)} / ${formatRestTime(totalSeconds)}`}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.collapsedStepper}>
            <AnimatedPressableCard
              scaleTo={0.9}
              style={styles.adjustBtnSmall}
              hitSlop={8}
              accessibilityLabel="Минус 15 секунд"
              onPress={() => {
                playUiFeedbackSound('tap');
                triggerDigitPulse();
                onAddSeconds(-15);
              }}
            >
              <Text style={styles.adjustBtnSmallText}>−15</Text>
            </AnimatedPressableCard>

            <View style={styles.collapsedStepperDivider} />

            <AnimatedPressableCard
              scaleTo={0.9}
              style={styles.adjustBtnSmall}
              hitSlop={8}
              accessibilityLabel="Плюс 15 секунд"
              onPress={() => {
                playUiFeedbackSound('tap');
                triggerDigitPulse();
                onAddSeconds(15);
              }}
            >
              <Text style={[styles.adjustBtnSmallText, { color: ringColor }]}>+15</Text>
            </AnimatedPressableCard>
          </View>

          <AnimatedPressableCard
            scaleTo={0.88}
            style={styles.expandButton}
            hitSlop={8}
            accessibilityLabel="Развернуть таймер"
            onPress={() => handleToggleExpand(true)}
          >
            <Maximize2 size={14} color={COLORS.textPrimary} />
          </AnimatedPressableCard>

          <AnimatedPressableCard
            scaleTo={0.88}
            style={styles.dismissSmall}
            hitSlop={8}
            accessibilityLabel="Закрыть таймер"
            onPress={() => handleAnimatedDismiss('tap')}
          >
            <X size={14} color={COLORS.danger} />
          </AnimatedPressableCard>
        </View>

        {!!onFinishWorkout && (
          <AnimatedPressableCard
            scaleTo={0.97}
            style={styles.dockFinishSecondary}
            accessibilityRole="button"
            onPress={onFinishWorkout}
          >
            <Flag size={13} color={COLORS.textSecondary} />
            <Text style={styles.dockFinishSecondaryText}>Завершить тренировку</Text>
          </AnimatedPressableCard>
        )}
      </Animated.View>
    );
  }

  // ═══════════════════════════════════════════════════════════════
  // FULLSCREEN VIEW — 10/10 Pro iOS Clock Timer (Pure OLED)
  // ═══════════════════════════════════════════════════════════════
  const staticDashOffset = reduceMotion ? RING_CIRC * (1 - rawFrac) : mountDashOffsetRef.current;

  return (
    <Animated.View style={[styles.fullscreen, { opacity: overlayFade }]}>
      {!isLightTheme() && (
        <Image
          source={require('../../assets/olymp_wallpaper.jpg')}
          style={[StyleSheet.absoluteFillObject, { opacity: 0.13 }]}
          resizeMode="cover"
        />
      )}

      <Animated.View
        style={[
          styles.fullscreenInner,
          {
            opacity: contentEnter,
            transform: [
              { translateY: contentEnter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
              { scale: contentEnter.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) },
            ],
          },
        ]}
      >
        {/* Top bar */}
        <View style={styles.fullscreenHeader}>
          <AnimatedPressableCard
            scaleTo={0.94}
            style={styles.collapseButton}
            accessibilityRole="button"
            accessibilityLabel="Свернуть таймер"
            onPress={() => handleToggleExpand(false)}
          >
            <Minimize2 size={14} color={COLORS.textPrimary} />
            <Text style={styles.collapseText}>Свернуть</Text>
          </AnimatedPressableCard>

          <Text style={styles.headerCenterTitle}>Таймер</Text>

          <View style={[styles.statusPill, { backgroundColor: `${ringColor}1C`, borderColor: `${ringColor}36` }]}>
            <View style={[styles.activeDot, { backgroundColor: ringColor }]} />
            <Text style={[styles.statusPillText, { color: ringColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
              {isFinished ? 'Готово' : 'Отдых'}
            </Text>
          </View>
        </View>

        {otherRestTimers.length > 0 && (
          <View style={styles.multiTimerStrip}>
            {otherRestTimers.map((ot) => {
              const rem = Math.max(0, Math.ceil((ot.targetEndMs - Date.now()) / 1000));
              return (
                <TouchableOpacity
                  key={ot.key}
                  style={[styles.multiTimerPill, rem === 0 && styles.multiTimerPillDone]}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Перейти к таймеру: ${ot.programName}, ${ot.dayTitle}`}
                  onPress={() => onSwitchToProgram?.(ot.programId, ot.dayId)}
                >
                  <Text style={styles.multiTimerName} numberOfLines={1}>
                    {ot.dayTitle}
                  </Text>
                  <Text style={[styles.multiTimerTime, rem === 0 && { color: COLORS.success }]}>
                    {rem > 0 ? formatRestTime(rem) : 'Готово'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Center — Pro iOS Clock Dial + High-Contrast Dual Controls */}
        <View style={styles.fullscreenCenter}>
          <Animated.View
            style={[
              styles.ringContainer,
              { width: dialSize, height: dialSize },
              {
                opacity: dialMorph.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.9, 1] }),
                transform: [
                  { translateY: dialMorph.interpolate({ inputRange: [0, 1], outputRange: [64, 0] }) },
                  { scale: dialMorph.interpolate({ inputRange: [0, 1], outputRange: [0.74, 1] }) },
                  ...(isFinished ? [{ scale: finishPulse }] : []),
                ],
              },
            ]}
          >
            <Svg width={dialSize} height={dialSize} viewBox={`0 0 ${VB} ${VB}`}>
              {/* Subtle recessed obsidian dial face */}
              <Circle
                cx={C}
                cy={C}
                r={RING_R}
                stroke={isLightTheme() ? COLORS.border : 'rgba(255, 255, 255, 0.11)'}
                strokeWidth="7"
                fill={isLightTheme() ? COLORS.bgCard : 'rgba(5, 6, 9, 0.72)'}
              />
              {/* Precision hairline inner ring + 4 cardinal markers */}
              <Circle
                cx={C}
                cy={C}
                r={INNER_HAIRLINE_R}
                stroke={isLightTheme() ? COLORS.borderSubtle : 'rgba(255, 255, 255, 0.055)'}
                strokeWidth="0.9"
                fill="none"
              />
              {DIAL_TICKS.map((t) => (
                <Line
                  key={t.key}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={
                    isLightTheme()
                      ? t.isCardinal
                        ? 'rgba(17, 17, 19, 0.36)'
                        : t.isMajor
                        ? 'rgba(17, 17, 19, 0.16)'
                        : 'rgba(17, 17, 19, 0.07)'
                      : t.isCardinal
                      ? 'rgba(255, 255, 255, 0.42)'
                      : t.isMajor
                      ? 'rgba(255, 255, 255, 0.20)'
                      : 'rgba(255, 255, 255, 0.08)'
                  }
                  strokeWidth={t.isCardinal ? '1.6' : t.isMajor ? '1.15' : '0.85'}
                  strokeLinecap="round"
                />
              ))}
              {/* Liquid 60fps progress arc */}
              <Circle
                ref={mainArcRef}
                cx={C}
                cy={C}
                r={RING_R}
                stroke={ringColor}
                strokeWidth="7.5"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${RING_CIRC} ${RING_CIRC}`}
                strokeDashoffset={staticDashOffset}
                transform={`rotate(-90 ${C} ${C})`}
              />
            </Svg>

            <Animated.View
              pointerEvents="none"
              style={[styles.ringCenterReadout, { transform: [{ scale: digitScale }] }]}
            >
              <Text
                style={[
                  styles.iosTimeDigits,
                  { color: isFinished ? COLORS.success : isWarning ? COLORS.warning : COLORS.textPrimary },
                ]}
              >
                {formatRestTime(remainingSeconds)}
              </Text>

              <View style={styles.iosBellPill}>
                <Bell size={12} color={COLORS.textSecondary} />
                <Text style={styles.iosBellText}>{finishClockText}</Text>
              </View>

              <Text style={styles.iosElapsedText}>
                {formatRestTime(elapsedRestSeconds)} / {formatRestTime(totalSeconds)}
              </Text>
            </Animated.View>
          </Animated.View>

          {/* Iconic iOS Clock dual circular buttons with opaque OLED backing so wallpaper never muddies text */}
        </View>

        {/* Bottom — Pure OLED iOS Grouped Card (Full non-truncated exercise title + stepper) */}
        <Animated.View
          style={[
            styles.iosGroupedCard,
            {
              opacity: controlsMorph,
              transform: [
                { translateY: controlsMorph.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
              ],
            },
          ]}
        >
          {!!parsedNext && (
            <>
              <View style={styles.iosNextBlock}>
                <View style={styles.iosNextTopRow}>
                  <Text style={styles.iosGroupLabel}>Следующий подход</Text>
                  {!!parsedNext.meta && (
                    <View style={[styles.iosMetaChip, { backgroundColor: `${ringColor}20` }]}>
                      <Text style={[styles.iosMetaChipText, { color: ringColor }]} numberOfLines={1}>
                        {parsedNext.meta}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.iosGroupValue} numberOfLines={2}>
                  {parsedNext.title}
                </Text>
              </View>
              <View style={styles.iosGroupDivider} />
            </>
          )}

          <View style={styles.cleanAdjustRow}>
            <AnimatedPressableCard
              scaleTo={0.94}
              style={styles.cleanAdjustBtn}
              accessibilityRole="button"
              accessibilityLabel="Минус 15 секунд"
              onPress={() => {
                playUiFeedbackSound('tap');
                triggerDigitPulse();
                onAddSeconds(-15);
              }}
            >
              <Text style={styles.cleanAdjustBtnText}>−15 с</Text>
            </AnimatedPressableCard>

            <AnimatedPressableCard
              scaleTo={0.94}
              style={styles.cleanAdjustBtn}
              accessibilityRole="button"
              accessibilityLabel="Сбросить таймер"
              onPress={() => {
                playUiFeedbackSound('tap');
                triggerDigitPulse();
                onReset();
              }}
            >
              <Text style={styles.cleanAdjustBtnText}>Сброс</Text>
            </AnimatedPressableCard>

            <AnimatedPressableCard
              scaleTo={0.94}
              style={styles.cleanAdjustBtn}
              accessibilityRole="button"
              accessibilityLabel="Плюс 15 секунд"
              onPress={() => {
                playUiFeedbackSound('tap');
                triggerDigitPulse();
                onAddSeconds(15);
              }}
            >
              <Text style={styles.cleanAdjustBtnText}>+15 с</Text>
            </AnimatedPressableCard>
          </View>

          <AnimatedPressableCard
            scaleTo={0.97}
            style={styles.cleanPrimaryReturnBtn}
            accessibilityRole="button"
            accessibilityLabel="Вернуться к подходу"
            onPress={() => handleAnimatedDismiss('finishSet')}
          >
            <Text style={styles.cleanPrimaryReturnText}>К подходу</Text>
          </AnimatedPressableCard>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
});
