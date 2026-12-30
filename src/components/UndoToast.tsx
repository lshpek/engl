import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { RotateCcw } from 'lucide-react-native';
import { COLORS, HIT_SLOP_SM, useThemeStyles } from '../constants/theme';
import { hapticLight } from '../utils/haptics';

export interface UndoToastProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  durationMs?: number;
  bottomOffset?: number;
  onUndo?: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({
  visible,
  message,
  actionLabel = 'Отменить',
  durationMs = 4000,
  bottomOffset = 92,
  onUndo,
  onDismiss,
}) => {
  const styles = useThemeStyles(createStyles);
  const [mounted, setMounted] = useState(visible);
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    anim.stopAnimation();
    if (!visible) {
      if (!mounted) return;
      Animated.timing(anim, {
        toValue: 0,
        duration: 145,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
      return;
    }

    setMounted(true);
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      damping: 24,
      stiffness: 350,
      mass: 0.72,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [visible, message, durationMs, onDismiss, anim, mounted]);

  if (!mounted) return null;

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [22, 0],
  });
  const scale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { bottom: bottomOffset, opacity: anim, transform: [{ translateY }, { scale }] },
      ]}
    >
      <View style={styles.pill}>
        <Text style={styles.msg} numberOfLines={2}>
          {message}
        </Text>
        {onUndo ? (
          <TouchableOpacity
            onPress={() => {
              hapticLight();
              onUndo();
              onDismiss();
            }}
            hitSlop={HIT_SLOP_SM}
            activeOpacity={0.78}
            style={styles.undoBtn}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
          >
            <RotateCcw size={13} color={COLORS.neon} />
            <Text style={styles.undoText}>{actionLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Animated.View>
  );
};

const createStyles = () =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 16,
      right: 16,
      zIndex: 1200,
      alignItems: 'center',
    },
    pill: {
      width: '100%',
      maxWidth: 460,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      backgroundColor: COLORS.bgElevated,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.borderStrong,
      paddingHorizontal: 14,
      paddingVertical: 11,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.42,
      shadowRadius: 18,
      elevation: 10,
    },
    msg: {
      flex: 1,
      color: COLORS.textPrimary,
      fontSize: 13,
      fontWeight: '500',
      lineHeight: 18,
    },
    undoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: COLORS.neonDim,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderStrong,
    },
    undoText: {
      color: COLORS.neon,
      fontSize: 12.5,
      fontWeight: '700',
    },
  });
