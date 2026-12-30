import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS, FONTS, useReduceMotion, useThemeStyles } from '../constants/theme';

interface Props {
  ready: boolean;
}

/**
 * Seamless cinema-poster launch splash (~620ms total, 100% useNativeDriver: true).
 * Uses a true multi-stop SVG LinearGradient so Poseidon fades into obsidian with ZERO hard bands.
 */
export const OlympicSplashOverlay: React.FC<Props> = ({ ready }) => {
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);

  const bgScale = useRef(new Animated.Value(1.05)).current;
  const topOpacity = useRef(new Animated.Value(0)).current;
  const bottomOpacity = useRef(new Animated.Value(0)).current;
  const bottomY = useRef(new Animated.Value(14)).current;
  const lineScaleX = useRef(new Animated.Value(0)).current;
  const barScaleX = useRef(new Animated.Value(0.06)).current;
  const exitOpacity = useRef(new Animated.Value(1)).current;
  const exitScale = useRef(new Animated.Value(1)).current;
  const startedExitRef = useRef(false);

  useEffect(() => {
    if (reduceMotion) {
      bgScale.setValue(1);
      topOpacity.setValue(1);
      bottomOpacity.setValue(1);
      bottomY.setValue(0);
      lineScaleX.setValue(1);
      barScaleX.setValue(1);
      return;
    }
    const intro = Animated.parallel([
      Animated.timing(bgScale, {
        toValue: 1,
        duration: 580,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(topOpacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(bottomOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(bottomY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(lineScaleX, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(barScaleX, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    intro.start();
    return () => intro.stop();
  }, [reduceMotion]);

  useEffect(() => {
    if (!ready || startedExitRef.current) return;
    startedExitRef.current = true;
    let exitAnim: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      setExiting(true);
      if (reduceMotion) {
        setVisible(false);
        return;
      }
      exitAnim = Animated.parallel([
        Animated.timing(exitOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(exitScale, {
          toValue: 1.03,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      exitAnim.start(() => setVisible(false));
    }, reduceMotion ? 120 : 460);
    return () => {
      clearTimeout(timer);
      exitAnim?.stop();
    };
  }, [ready, reduceMotion]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={exiting ? 'none' : 'auto'}
      style={[
        styles.overlay,
        {
          opacity: exitOpacity,
          transform: [{ scale: exitScale }],
        },
      ]}
    >
      <Animated.Image
        source={require('../../assets/olymp_wallpaper.jpg')}
        style={[
          StyleSheet.absoluteFillObject,
          styles.bgImg,
          { transform: [{ scale: bgScale }] },
        ]}
        resizeMode="cover"
      />

      {/* True smooth multi-stop vignette gradient (ZERO hard horizontal bands!) */}
      <Svg style={StyleSheet.absoluteFillObject} width="100%" height="100%" pointerEvents="none">
        <Defs>
          <LinearGradient id="olympVignette" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#05080E" stopOpacity="0.88" />
            <Stop offset="0.24" stopColor="#05080E" stopOpacity="0.22" />
            <Stop offset="0.48" stopColor="#05080E" stopOpacity="0.06" />
            <Stop offset="0.72" stopColor="#05080E" stopOpacity="0.62" />
            <Stop offset="1" stopColor="#05080E" stopOpacity="0.97" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#olympVignette)" />
      </Svg>

      {/* Top subtle crest */}
      <Animated.View style={[styles.topCrestWrap, { opacity: topOpacity }]}>
        <Text style={styles.topCrestText} numberOfLines={1}>
          Ω · Μ · Ω
        </Text>
      </Animated.View>

      {/* Bottom editorial signature */}
      <Animated.View
        style={[
          styles.bottomSignatureWrap,
          {
            opacity: bottomOpacity,
            transform: [{ translateY: bottomY }],
          },
        ]}
      >
        <Text style={styles.titleText} numberOfLines={1}>
          γυνή
        </Text>
        <Animated.View
          style={[
            styles.accentLine,
            { transform: [{ scaleX: lineScaleX }] },
          ]}
        />
        <Text style={styles.subText} numberOfLines={1}>
          φιλῶ Σόνιαν
        </Text>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              { transform: [{ scaleX: barScaleX }] },
            ]}
          />
        </View>
      </Animated.View>
    </Animated.View>
  );
};

const createStyles = () =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 9999,
      backgroundColor: '#05080E',
      justifyContent: 'space-between',
      alignItems: 'center',
      overflow: 'hidden',
    },
    bgImg: {
      width: '100%',
      height: '100%',
      opacity: 0.62,
    },
    topCrestWrap: {
      marginTop: 58,
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: 'rgba(11, 18, 32, 0.5)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(242, 238, 230, 0.16)',
    },
    topCrestText: {
      color: COLORS.textPrimary,
      fontFamily: FONTS.display,
      fontSize: 13,
      fontWeight: '700',
      letterSpacing: 5,
      opacity: 0.92,
    },
    bottomSignatureWrap: {
      width: '100%',
      alignItems: 'center',
      paddingHorizontal: 28,
      paddingBottom: 56,
      gap: 10,
    },
    titleText: {
      color: COLORS.textPrimary,
      fontFamily: FONTS.display,
      fontSize: 40,
      fontWeight: '700',
      letterSpacing: 4,
    },
    accentLine: {
      width: 52,
      height: 1.5,
      borderRadius: 999,
      backgroundColor: COLORS.neon,
      opacity: 0.9,
    },
    subText: {
      color: COLORS.textSecondary,
      fontSize: 12.5,
      fontWeight: '600',
      letterSpacing: 2.8,
    },
    progressTrack: {
      marginTop: 14,
      width: 128,
      height: 2,
      borderRadius: 999,
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      overflow: 'hidden',
    },
    progressFill: {
      width: '100%',
      height: '100%',
      borderRadius: 999,
      backgroundColor: COLORS.neon,
    },
  });
