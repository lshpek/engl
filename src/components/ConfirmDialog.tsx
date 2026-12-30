import React, { useMemo } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, useThemeStyles } from '../constants/theme';
import { useSheetAnimation } from './ScreenReveal';
import { hapticLight, hapticSelect } from '../utils/haptics';
import { AlertTriangle, HelpCircle } from 'lucide-react-native';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<Props> = React.memo(({
  visible,
  title,
  message,
  confirmLabel = 'Удалить',
  cancelLabel = 'Отмена',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  const styles = useThemeStyles(createStyles);
  const { mounted, anim } = useSheetAnimation(visible, 210, 135);
  const cardAnimStyle = useMemo(
    () => ({
      opacity: anim.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0.96, 1] }),
      transform: [
        { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
        { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.91, 1] }) },
      ],
    }),
    [anim]
  );

  if (!mounted) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Animated.View style={[styles.overlay, { opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <Animated.View style={[styles.dialog, cardAnimStyle]}>
          <View style={styles.topSpecular} pointerEvents="none" />

          <View style={[styles.iconHalo, danger && styles.iconHaloDanger]}>
            <View style={[styles.iconWrap, danger && styles.iconWrapDanger]}>
              {danger ? (
                <AlertTriangle size={22} color="#F87171" strokeWidth={2.1} />
              ) : (
                <HelpCircle size={22} color={COLORS.neon} strokeWidth={2.1} />
              )}
            </View>
          </View>

          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>

          <Text style={styles.message}>{message}</Text>

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.cancelButton,
                pressed && { opacity: 0.82, transform: [{ scale: 0.965 }] },
              ]}
              onPress={() => {
                hapticSelect();
                onCancel();
              }}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.confirmButton,
                danger && styles.confirmDanger,
                pressed && { opacity: 0.88, transform: [{ scale: 0.965 }] },
              ]}
              onPress={() => {
                hapticLight();
                onConfirm();
              }}
            >
              <Text style={[styles.confirmText, danger && styles.confirmDangerText]}>
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
});

const createStyles = () =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 22,
    },
    dialog: {
      width: '100%',
      maxWidth: 332,
      backgroundColor: COLORS.bgSheet,
      borderRadius: 26,
      borderWidth: 1,
      borderColor: COLORS.borderStrong,
      paddingHorizontal: 22,
      paddingTop: 24,
      paddingBottom: 20,
      alignItems: 'center',
      overflow: 'hidden',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 18 },
      shadowOpacity: 0.56,
      shadowRadius: 28,
      elevation: 16,
    },
    topSpecular: {
      position: 'absolute',
      top: 0,
      left: 28,
      right: 28,
      height: 1,
      backgroundColor: COLORS.bgElevated,
    },
    iconHalo: {
      width: 60,
      height: 60,
      borderRadius: 20,
      backgroundColor: COLORS.neonDim,
      borderWidth: 1,
      borderColor: COLORS.borderActive,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 15,
    },
    iconHaloDanger: {
      backgroundColor: 'rgba(239, 68, 68, 0.10)',
      borderColor: 'rgba(239, 68, 68, 0.28)',
    },
    iconWrap: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: COLORS.neonDim,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapDanger: {
      backgroundColor: 'rgba(239, 68, 68, 0.16)',
    },
    title: {
      color: COLORS.textPrimary,
      fontSize: 18,
      fontWeight: '700',
      lineHeight: 23,
      letterSpacing: -0.25,
      textAlign: 'center',
      marginBottom: 8,
    },
    message: {
      color: COLORS.textSecondary,
      fontSize: 13.5,
      lineHeight: 20,
      textAlign: 'center',
      paddingHorizontal: 4,
    },
    actions: {
      flexDirection: 'row',
      gap: 10,
      width: '100%',
      marginTop: 22,
    },
    cancelButton: {
      flex: 1,
      height: 48,
      borderRadius: 15,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: COLORS.bgElevated,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    cancelText: {
      color: COLORS.textPrimary,
      fontSize: 14.5,
      fontWeight: '600',
    },
    confirmButton: {
      flex: 1,
      height: 48,
      borderRadius: 15,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: COLORS.neon,
      borderTopWidth: 1,
      borderTopColor: COLORS.glassEdgeTop,
    },
    confirmDanger: {
      backgroundColor: '#E53935',
      shadowColor: '#EF4444',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.32,
      shadowRadius: 12,
      elevation: 6,
    },
    confirmText: {
      color: COLORS.onAccent,
      fontSize: 14.5,
      fontWeight: '700',
    },
    confirmDangerText: {
      color: '#FFFFFF',
    },
  });
