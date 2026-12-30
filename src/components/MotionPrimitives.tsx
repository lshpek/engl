import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleProp,
  Text,
  TextStyle,
  TouchableOpacity,
  UIManager,
  View,
  ViewStyle,
} from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { useReduceMotion } from '../constants/theme';

export const PILL_EASE = Easing.bezier(0.22, 1, 0.36, 1);

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  } catch {}
}

/** Smooth 220ms accordion height reveal (respects reduceMotion when passed). */
export function configureAccordionLayout(reduceMotion = false) {
  if (reduceMotion) return;
  try {
    LayoutAnimation.configureNext({
      duration: 220,
      create: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
      update: {
        type: LayoutAnimation.Types.easeInEaseOut,
      },
      delete: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
    });
  } catch {}
}

/** Tactile scale(0.97) button wrapper (80ms) for primary CTAs. Do NOT use on -/+ steppers. */
export const ScalePressable: React.FC<{
  onPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children: React.ReactNode;
}> = React.memo(({
  onPress,
  disabled,
  scaleTo = 0.97,
  style,
  contentStyle,
  accessibilityLabel,
  children,
}) => {
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (val: number) => {
    if (reduceMotion || disabled) return;
    Animated.timing(scale, {
      toValue: val,
      duration: 80,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => animateTo(scaleTo)}
        onPressOut={() => animateTo(1)}
        style={contentStyle}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
});

/** Smooth 220ms rotating chevron (0deg -> 180deg) for accordions. */
export const AnimatedChevron: React.FC<{
  expanded: boolean;
  size?: number;
  color?: string;
}> = React.memo(({ expanded, size = 16, color = '#8D95A5' }) => {
  const reduceMotion = useReduceMotion();
  const rot = useRef(new Animated.Value(expanded ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      rot.setValue(expanded ? 1 : 0);
      return;
    }
    Animated.timing(rot, {
      toValue: expanded ? 1 : 0,
      duration: 220,
      easing: PILL_EASE,
      useNativeDriver: true,
    }).start();
  }, [expanded, reduceMotion, rot]);

  const rotate = rot.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <ChevronDown size={size} color={color} />
    </Animated.View>
  );
});

/** Smooth pop-in checkmark (scale 0.7 -> 1) for AI analysis timeline steps. */
export const AnimatedCheckMark: React.FC<{
  size?: number;
  color?: string;
  strokeWidth?: number;
}> = React.memo(({ size = 13, color = '#EFECE6', strokeWidth = 2.5 }) => {
  const reduceMotion = useReduceMotion();
  const anim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      anim.setValue(1);
      return;
    }
    Animated.timing(anim, {
      toValue: 1,
      duration: 160,
      easing: Easing.bezier(0.34, 1.56, 0.64, 1),
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, anim]);

  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [
          {
            scale: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [0.6, 1],
            }),
          },
        ],
      }}
    >
      <Check size={size} color={color} strokeWidth={strokeWidth} />
    </Animated.View>
  );
});

/** Compact touchable wrapper alias exported for convenience. */
export const FastTouch = TouchableOpacity;


export interface SegmentItem<T extends string | number = string> {
  id: T;
  label: string;
  flex?: number;
}

/** Smooth 200ms cubic-bezier(0.22, 1, 0.36, 1) sliding pill segmented control. */
export function SlidingSegmentBar<T extends string | number>({
  items,
  activeId,
  onSelect,
  containerStyle,
  pillStyle,
  btnStyle,
  textStyle,
  activeTextStyle,
}: {
  items: SegmentItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  containerStyle?: StyleProp<ViewStyle>;
  pillStyle?: StyleProp<ViewStyle>;
  btnStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  activeTextStyle?: StyleProp<TextStyle>;
}) {
  const reduceMotion = useReduceMotion();
  const layoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const pillX = useRef(new Animated.Value(0)).current;
  const pillW = useRef(new Animated.Value(0)).current;
  const readyRef = useRef(false);
  const [ready, setReady] = React.useState(false);

  const syncPill = (id: T, animated: boolean) => {
    const m = layoutsRef.current[String(id)];
    if (!m || m.width <= 0) return;
    if (!animated || !readyRef.current || reduceMotion) {
      pillX.setValue(m.x);
      pillW.setValue(m.width);
      if (!readyRef.current) {
        readyRef.current = true;
        setReady(true);
      }
      return;
    }
    Animated.parallel([
      Animated.timing(pillX, {
        toValue: m.x,
        duration: 200,
        easing: PILL_EASE,
        useNativeDriver: false,
      }),
      Animated.timing(pillW, {
        toValue: m.width,
        duration: 200,
        easing: PILL_EASE,
        useNativeDriver: false,
      }),
    ]).start();
  };

  useEffect(() => {
    syncPill(activeId, true);
  }, [activeId]);

  return (
    <View accessibilityRole="tablist" style={[{ position: 'relative', flexDirection: 'row', alignItems: 'center' }, containerStyle]}>
      {ready && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 3,
              bottom: 3,
              left: pillX,
              width: pillW,
              borderRadius: 9,
              backgroundColor: '#EFECE6',
            },
            pillStyle,
          ]}
        />
      )}
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <TouchableOpacity
            key={String(item.id)}
            activeOpacity={0.82}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            aria-selected={active}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              layoutsRef.current[String(item.id)] = { x, width };
              if (item.id === activeId) {
                syncPill(item.id, false);
              }
            }}
            style={[
              { flex: item.flex ?? 1, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
              btnStyle,
              !ready && active && (pillStyle || { backgroundColor: '#EFECE6' }),
            ]}
            onPress={() => onSelect(item.id)}
          >
            <Text
              style={[textStyle, active && activeTextStyle]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
