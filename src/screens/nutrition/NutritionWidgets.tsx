import React, { useEffect, useRef, useState } from 'react';
import { Animated, Text, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { COLORS, useReduceMotion, useThemeStyles } from '../../constants/theme';
import { AnimatedProgressBar, IOS_DECEL } from '../../components/ScreenReveal';
import { createNutritionStyles } from './styles';

export const AnimatedKcalRing: React.FC<{ ratio: number; pct: number; color: string }> = React.memo(({ ratio, pct, color }) => {
  const styles = useThemeStyles(createNutritionStyles);
  const reduceMotion = useReduceMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const anim = useRef(new Animated.Value(reduceMotion ? clamped : 0)).current;
  const [dashOffset, setDashOffset] = useState<number>(reduceMotion ? ringC * (1 - clamped) : ringC);

  useEffect(() => {
    const lid = anim.addListener(({ value }) => {
      setDashOffset(ringC * (1 - Math.max(0, Math.min(1, value))));
    });
    return () => {
      anim.removeListener(lid);
    };
  }, [anim, ringC]);

  useEffect(() => {
    anim.stopAnimation();
    if (reduceMotion) {
      anim.setValue(clamped);
      setDashOffset(ringC * (1 - clamped));
      return;
    }
    const t = Animated.timing(anim, {
      toValue: clamped,
      duration: 420,
      easing: IOS_DECEL,
      useNativeDriver: false,
    });
    t.start();
    return () => {
      t.stop();
      anim.stopAnimation();
    };
  }, [clamped, reduceMotion, anim, ringC]);

  return (
    <View style={styles.kcalRingBox}>
      <Svg width={64} height={64} viewBox="0 0 64 64">
        <Circle cx="32" cy="32" r={ringR} stroke={COLORS.bgElevated} strokeWidth="5.5" fill="none" />
        <Circle
          cx="32"
          cy="32"
          r={ringR}
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={`${ringC} ${ringC}`}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 32 32)"
          fill="none"
        />
      </Svg>
      <View pointerEvents="none" style={styles.kcalRingCenter}>
        <Text style={[styles.kcalRingPct, { color }]}>{pct}%</Text>
      </View>
    </View>
  );
});

export const MacroSummary: React.FC<{ label: string; value: number; target: number; tint: string }> = ({ label, value, target, tint }) => {
  const styles = useThemeStyles(createNutritionStyles);
  const rem = Math.round(target - value);
  return (
    <View style={styles.macroSummaryItem}>
      <Text style={styles.macroLabel} numberOfLines={1}>{label}</Text>
      <Text style={[styles.macroValue, { color: tint }]} numberOfLines={1}>
        {Math.round(value)}<Text style={styles.macroUnit}> / {target} г</Text>
      </Text>
      <AnimatedProgressBar
        progress={value / Math.max(target, 1)}
        color={tint}
        trackStyle={styles.macroTrack}
        fillStyle={styles.macroTrackFill}
      />
      <Text style={[styles.macroRemBottom, rem <= 0 && { color: COLORS.success }]} numberOfLines={1}>
        {rem > 0 ? `Ещё ${rem} г` : 'Норма закрыта'}
      </Text>
    </View>
  );
};

export const FormNumberField: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({ label, value, onChange }) => {
  const styles = useThemeStyles(createNutritionStyles);
  return (
    <View style={styles.formField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" style={styles.formNumberInput} placeholder="0" placeholderTextColor={COLORS.textMuted} />
    </View>
  );
};

