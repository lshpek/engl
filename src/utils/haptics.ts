import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Lightweight, crash-safe native haptic feedback helpers for Android & iOS.
 * Silently no-ops on web or unsupported/battery-saver devices without unhandled rejections.
 */
export function hapticSelect(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.selectionAsync().catch(() => {});
  } catch {
    // ignore unsupported device
  }
}

export function hapticLight(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } catch {
    // ignore
  }
}

export function hapticMedium(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  } catch {
    // ignore
  }
}

export function hapticSuccess(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } catch {
    // ignore
  }
}
