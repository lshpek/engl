import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../../constants/theme';
import { AiOrbBadge } from '../AiOrbBadge';

interface ThinkingStatusPillProps {
  statusLabel: string;
}

function parseStatus(raw: string): { action: string; model: string | null } {
  const clean = (raw || 'Думаю…').trim();
  const match = clean.match(/^Запрос к\s+([^\s…]+(?:\s*\([^)]+\))?)\s*…*$/i);
  if (match) {
    return { action: 'Думаю', model: match[1].replace(/…+$/, '') };
  }
  return { action: clean.replace(/…+$/, ''), model: null };
}

export const ThinkingStatusPill: React.FC<ThinkingStatusPillProps> = React.memo(({ statusLabel }) => {
  const enterAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 320,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, 360 - delay)),
        ])
      );

    const l1 = makeDotLoop(dot1, 0);
    const l2 = makeDotLoop(dot2, 130);
    const l3 = makeDotLoop(dot3, 260);
    pulseLoop.start();
    l1.start();
    l2.start();
    l3.start();

    return () => {
      pulseLoop.stop();
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [enterAnim, pulseAnim, dot1, dot2, dot3]);

  const { action, model } = useMemo(() => parseStatus(statusLabel), [statusLabel]);

  const renderDot = (val: Animated.Value, key: string) => (
    <Animated.View
      key={key}
      style={[
        localStyles.dot,
        {
          backgroundColor: COLORS.neon,
          opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.32, 1] }),
          transform: [
            { translateY: val.interpolate({ inputRange: [0, 1], outputRange: [0, -3.5] }) },
            { scale: val.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.15] }) },
          ],
        },
      ]}
    />
  );

  return (
    <Animated.View
      style={[
        localStyles.card,
        {
          backgroundColor: COLORS.bgCard,
          opacity: enterAnim,
          transform: [
            { translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
          ],
        },
      ]}
    >
      <Animated.View
        style={{
          transform: [
            { scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.06] }) },
          ],
          opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }),
        }}
      >
        <AiOrbBadge size={24} />
      </Animated.View>

      <View style={localStyles.centerCol}>
        <View style={localStyles.topRow}>
          <Text style={[localStyles.actionText, { color: COLORS.textPrimary }]} numberOfLines={1}>
            {action}
          </Text>
          <View style={localStyles.dotsRow}>
            {renderDot(dot1, 'd1')}
            {renderDot(dot2, 'd2')}
            {renderDot(dot3, 'd3')}
          </View>
        </View>
        {!!model && (
          <View style={[localStyles.modelBadge, { backgroundColor: COLORS.bgDeep }]}>
            <View style={[localStyles.modelDot, { backgroundColor: COLORS.neon }]} />
            <Text style={[localStyles.modelText, { color: COLORS.textSecondary }]} numberOfLines={1}>
              {model}
            </Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
});

const localStyles = StyleSheet.create({
  card: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    marginTop: 8,
    maxWidth: '92%',
  },
  centerCol: {
    gap: 4,
    flexShrink: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingTop: 2,
  },
  dot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
  },
  modelBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  modelDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  modelText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
