import { useEffect } from 'react';
import { Platform, StyleSheet, Text, TextInput } from 'react-native';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { FONTS, setCustomFontsLoaded } from '../constants/theme';

export const INTER_FONT_ASSETS = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} as const;

let globalInterPatched = false;

function mapWeightToInterFamily(weight?: string | number): string {
  const w = String(weight ?? '400').toLowerCase();
  if (w === '700' || w === '800' || w === '900' || w === 'bold') return 'Inter_700Bold';
  if (w === '600' || w === 'semibold') return 'Inter_600SemiBold';
  if (w === '500' || w === 'medium') return 'Inter_500Medium';
  return 'Inter_400Regular';
}

function resolveInterStyle(style: any): any {
  const flat = StyleSheet.flatten(style) as Record<string, any> | undefined;
  const existingFamily = flat?.fontFamily;
  // Preserve intentional monospace or serif display typography
  if (
    existingFamily &&
    existingFamily !== 'System' &&
    existingFamily !== FONTS.sans &&
    !String(existingFamily).startsWith('Inter_')
  ) {
    return style;
  }
  const resolvedFamily = existingFamily && String(existingFamily).startsWith('Inter_')
    ? existingFamily
    : mapWeightToInterFamily(flat?.fontWeight);

  // On Android, passing fontWeight alongside a weight-specific Inter family can trigger
  // faux-bolding or system Roboto fallback on some OEMs (including MagicOS).
  if (Platform.OS === 'android') {
    return [style, { fontFamily: resolvedFamily, fontWeight: undefined }];
  }
  return [style, { fontFamily: resolvedFamily }];
}

/**
 * Patches React Native Text and TextInput once so every screen automatically
 * renders with true Inter font weights instead of default Android Roboto.
 */
export function applyGlobalInterTypography(): void {
  if (globalInterPatched || Platform.OS === 'web') return;
  globalInterPatched = true;

  const patchComponent = (Comp: any) => {
    if (!Comp || typeof Comp.render !== 'function') return;
    const origRender = Comp.render;
    Comp.render = function patchedInterRender(props: any, ref: any) {
      const nextProps = props
        ? { ...props, style: resolveInterStyle(props.style) }
        : props;
      return origRender.call(this, nextProps, ref);
    };
  };

  patchComponent(Text);
  patchComponent(TextInput);
}

/**
 * Non-blocking static Inter font loader for Expo / Metro.
 * App renders immediately with system fallback and smoothly switches to Inter
 * across all screens via theme revision notification as soon as fonts resolve.
 */
export function useInterFonts(): boolean {
  const [loaded] = useFonts(INTER_FONT_ASSETS);

  useEffect(() => {
    if (!loaded) return;
    applyGlobalInterTypography();
    setCustomFontsLoaded(true);
  }, [loaded]);

  return loaded;
}
