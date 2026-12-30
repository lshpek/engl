import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { UserPreferences, WallpaperConfig } from '../types';

export type ThemeId =
  | 'pure_black'
  | 'pure_white'
  | 'marble'
  | 'ios_telegram_glass'
  | 'obsidian_volt'
  | 'carbon_amber'
  | 'titanium_mint'
  | 'midnight_sapphire'
  | 'crimson_steel';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  previewAccent: string;
  previewBg: string;
  colors: {
    bgOuterWeb: string;
    bgDeep: string;
    bgRaised: string;
    bgCard: string;
    bgElevated: string;
    bgInput: string;
    bgSheet: string;
    overlay: string;
    glassHighlight: string;
    glassEdgeTop: string;
    glassEdgeBottom: string;
    pressHighlight: string;
    border: string;
    borderSubtle: string;
    borderStrong: string;
    borderFrost: string;
    borderActive: string;
    neon: string;
    neonDim: string;
    neonGlow: string;
    sapphire: string;
    sapphireDeep: string;
    steel: string;
    cyan: string;
    cyanDim: string;
    onAccent: string;
    success: string;
    successDim: string;
    gold: string;
    goldDim: string;
    danger: string;
    dangerDim: string;
    warning: string;
    warningDim: string;
    purple: string;
    purpleDim: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
  };
}

export const THEME_PRESETS: Record<ThemeId, ThemePreset> = {
  pure_black: {
    id: 'pure_black',
    name: 'Monochrome · Obsidian',
    subtitle: 'Глубокий тёмный контраст 10/10',
    previewAccent: '#EFECE6',
    previewBg: '#07080B',
    colors: {
      bgOuterWeb: '#040507',
      bgDeep: '#07080B',
      bgRaised: '#0D1016',
      bgCard: '#12151C',
      bgElevated: '#181C24',
      bgInput: '#0B0D12',
      bgSheet: '#101319',
      overlay: 'rgba(4, 5, 7, 0.88)',
      glassHighlight: 'rgba(255, 255, 255, 0.06)',
      glassEdgeTop: 'rgba(255, 255, 255, 0.12)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.85)',
      pressHighlight: 'rgba(239, 236, 230, 0.12)',
      border: 'rgba(255, 255, 255, 0.08)',
      borderSubtle: 'rgba(255, 255, 255, 0.05)',
      borderStrong: 'rgba(255, 255, 255, 0.16)',
      borderFrost: 'rgba(255, 255, 255, 0.12)',
      borderActive: '#EFECE6',
      neon: '#EFECE6',
      neonDim: 'rgba(239, 236, 230, 0.11)',
      neonGlow: 'rgba(239, 236, 230, 0.22)',
      sapphire: '#8D95A5',
      sapphireDeep: '#2A303C',
      steel: '#8D95A5',
      cyan: '#EFECE6',
      cyanDim: 'rgba(239, 236, 230, 0.11)',
      onAccent: '#0A0B0D',
      success: '#30D158',
      successDim: 'rgba(48, 209, 88, 0.15)',
      gold: '#D6B882',
      goldDim: 'rgba(214, 184, 130, 0.15)',
      danger: '#FF453A',
      dangerDim: 'rgba(255, 69, 58, 0.15)',
      warning: '#FF9F0A',
      warningDim: 'rgba(255, 159, 10, 0.15)',
      purple: '#A1A1AA',
      purpleDim: 'rgba(161, 161, 170, 0.16)',
      textPrimary: '#EFECE6',
      textSecondary: '#8D95A5',
      textMuted: '#68707D',
    },
  },
  pure_white: {
    id: 'pure_white',
    name: 'Чистый Белый',
    subtitle: 'Светлый чёткий контраст',
    previewAccent: '#111113',
    previewBg: '#FFFFFF',
    colors: {
      bgOuterWeb: '#EAEAEF',
      bgDeep: '#F4F4F6',
      bgRaised: '#FAFAFC',
      bgCard: '#FFFFFF',
      bgElevated: '#EBEBEF',
      bgInput: '#EFEFF3',
      bgSheet: '#FFFFFF',
      overlay: 'rgba(9, 9, 11, 0.42)',
      glassHighlight: 'rgba(0, 0, 0, 0.04)',
      glassEdgeTop: 'rgba(255, 255, 255, 0.96)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.08)',
      pressHighlight: 'rgba(0, 0, 0, 0.07)',
      border: 'rgba(17, 17, 19, 0.12)',
      borderSubtle: 'rgba(17, 17, 19, 0.08)',
      borderStrong: 'rgba(17, 17, 19, 0.22)',
      borderFrost: 'rgba(17, 17, 19, 0.14)',
      borderActive: '#111113',
      neon: '#111113',
      neonDim: 'rgba(17, 17, 19, 0.08)',
      neonGlow: 'rgba(17, 17, 19, 0.16)',
      sapphire: '#2563EB',
      sapphireDeep: '#1D4ED8',
      steel: '#52525B',
      cyan: '#0284C7',
      cyanDim: 'rgba(2, 132, 199, 0.11)',
      onAccent: '#FFFFFF',
      success: '#15803D',
      successDim: 'rgba(21, 128, 61, 0.11)',
      gold: '#B45309',
      goldDim: 'rgba(180, 83, 9, 0.11)',
      danger: '#DC2626',
      dangerDim: 'rgba(220, 38, 38, 0.11)',
      warning: '#D97706',
      warningDim: 'rgba(217, 119, 6, 0.12)',
      purple: '#7C3AED',
      purpleDim: 'rgba(124, 58, 237, 0.11)',
      textPrimary: '#09090B',
      textSecondary: '#52525B',
      textMuted: '#71717A',
    },
  },
  midnight_sapphire: {
    id: 'midnight_sapphire',
    name: 'Эгейская Ночь',
    subtitle: 'Полуночный сапфир и азурит Эллады',
    previewAccent: '#3B82F6',
    previewBg: '#040812',
    colors: {
      bgOuterWeb: '#02040A',
      bgDeep: '#040812',
      bgRaised: '#081020',
      bgCard: '#0B1325',
      bgElevated: '#121E38',
      bgInput: '#060C19',
      bgSheet: '#060C18',
      overlay: 'rgba(2, 6, 15, 0.86)',
      glassHighlight: 'rgba(255, 255, 255, 0.09)',
      glassEdgeTop: 'rgba(96, 165, 250, 0.24)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.62)',
      pressHighlight: 'rgba(59, 130, 246, 0.20)',
      border: 'rgba(148, 178, 224, 0.16)',
      borderSubtle: 'rgba(148, 178, 224, 0.09)',
      borderStrong: 'rgba(148, 178, 224, 0.28)',
      borderFrost: 'rgba(200, 222, 255, 0.15)',
      borderActive: '#60A5FA',
      neon: '#3B82F6',
      neonDim: 'rgba(59, 130, 246, 0.18)',
      neonGlow: 'rgba(59, 130, 246, 0.42)',
      sapphire: '#2563EB',
      sapphireDeep: '#1E40AF',
      steel: '#A8BBD8',
      cyan: '#38BDF8',
      cyanDim: 'rgba(56, 189, 248, 0.18)',
      onAccent: '#FFFFFF',
      success: '#10B981',
      successDim: 'rgba(16, 185, 129, 0.18)',
      gold: '#D8B26E',
      goldDim: 'rgba(216, 178, 110, 0.18)',
      danger: '#EF4444',
      dangerDim: 'rgba(239, 68, 68, 0.18)',
      warning: '#F59E0B',
      warningDim: 'rgba(245, 158, 11, 0.18)',
      purple: '#818CF8',
      purpleDim: 'rgba(129, 140, 248, 0.18)',
      textPrimary: '#F8FAFC',
      textSecondary: '#9FB2CE',
      textMuted: '#687C9E',
    },
  },
  marble: {
    id: 'marble',
    name: 'Золото Парфенона',
    subtitle: 'Тёплый обсидиан и античное золото',
    previewAccent: '#D8B26E',
    previewBg: '#08080A',
    colors: {
      bgOuterWeb: '#040405',
      bgDeep: '#08080A',
      bgRaised: '#100F12',
      bgCard: '#141317',
      bgElevated: '#1E1C22',
      bgInput: '#0B0A0D',
      bgSheet: '#0D0C0F',
      overlay: 'rgba(4, 4, 5, 0.88)',
      glassHighlight: 'rgba(255, 248, 232, 0.08)',
      glassEdgeTop: 'rgba(216, 178, 110, 0.28)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.65)',
      pressHighlight: 'rgba(216, 178, 110, 0.18)',
      border: 'rgba(216, 178, 110, 0.16)',
      borderSubtle: 'rgba(245, 236, 218, 0.08)',
      borderStrong: 'rgba(216, 178, 110, 0.34)',
      borderFrost: 'rgba(245, 236, 218, 0.14)',
      borderActive: '#E8CA8C',
      neon: '#D8B26E',
      neonDim: 'rgba(216, 178, 110, 0.18)',
      neonGlow: 'rgba(216, 178, 110, 0.40)',
      sapphire: '#60A5FA',
      sapphireDeep: '#2A4E85',
      steel: '#BEB8AC',
      cyan: '#7DD3FC',
      cyanDim: 'rgba(125, 211, 252, 0.16)',
      onAccent: '#0A0908',
      success: '#10B981',
      successDim: 'rgba(16, 185, 129, 0.18)',
      gold: '#E5C785',
      goldDim: 'rgba(229, 199, 133, 0.20)',
      danger: '#EF4444',
      dangerDim: 'rgba(239, 68, 68, 0.18)',
      warning: '#F59E0B',
      warningDim: 'rgba(245, 158, 11, 0.18)',
      purple: '#A78BFA',
      purpleDim: 'rgba(167, 139, 250, 0.18)',
      textPrimary: '#F7F4EE',
      textSecondary: '#B5AEA1',
      textMuted: '#7A746A',
    },
  },
  ios_telegram_glass: {
    id: 'ios_telegram_glass',
    name: 'Пентеликон',
    subtitle: 'Вулканический камень и белый мрамор',
    previewAccent: '#E8E3D9',
    previewBg: '#060607',
    colors: {
      bgOuterWeb: '#020203',
      bgDeep: '#060607',
      bgRaised: '#0E0E10',
      bgCard: '#121215',
      bgElevated: '#1C1C20',
      bgInput: '#09090B',
      bgSheet: '#0B0B0D',
      overlay: 'rgba(0, 0, 0, 0.88)',
      glassHighlight: 'rgba(255, 255, 255, 0.08)',
      glassEdgeTop: 'rgba(232, 227, 217, 0.24)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.65)',
      pressHighlight: 'rgba(232, 227, 217, 0.16)',
      border: 'rgba(232, 227, 217, 0.13)',
      borderSubtle: 'rgba(255, 255, 255, 0.07)',
      borderStrong: 'rgba(232, 227, 217, 0.28)',
      borderFrost: 'rgba(255, 255, 255, 0.14)',
      borderActive: '#F5F2EB',
      neon: '#E8E3D9',
      neonDim: 'rgba(232, 227, 217, 0.15)',
      neonGlow: 'rgba(232, 227, 217, 0.34)',
      sapphire: '#93C5FD',
      sapphireDeep: '#3B5998',
      steel: '#B4B0A8',
      cyan: '#A5B4FC',
      cyanDim: 'rgba(165, 180, 252, 0.16)',
      onAccent: '#09090B',
      success: '#34D399',
      successDim: 'rgba(52, 211, 153, 0.18)',
      gold: '#D8B26E',
      goldDim: 'rgba(216, 178, 110, 0.18)',
      danger: '#F87171',
      dangerDim: 'rgba(248, 113, 113, 0.18)',
      warning: '#FBBF24',
      warningDim: 'rgba(251, 191, 36, 0.18)',
      purple: '#C4B5FD',
      purpleDim: 'rgba(196, 181, 253, 0.18)',
      textPrimary: '#F5F2EB',
      textSecondary: '#A8A49C',
      textMuted: '#706D67',
    },
  },
  carbon_amber: {
    id: 'carbon_amber',
    name: 'Терракота Аттики',
    subtitle: 'Тёмная глина и обожжённая бронза',
    previewAccent: '#E2725B',
    previewBg: '#0A0807',
    colors: {
      bgOuterWeb: '#050403',
      bgDeep: '#0A0807',
      bgRaised: '#120E0C',
      bgCard: '#16110F',
      bgElevated: '#221A17',
      bgInput: '#0D0A09',
      bgSheet: '#100C0B',
      overlay: 'rgba(5, 3, 2, 0.88)',
      glassHighlight: 'rgba(255, 240, 234, 0.08)',
      glassEdgeTop: 'rgba(226, 114, 91, 0.28)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.65)',
      pressHighlight: 'rgba(226, 114, 91, 0.20)',
      border: 'rgba(226, 114, 91, 0.18)',
      borderSubtle: 'rgba(248, 222, 217, 0.08)',
      borderStrong: 'rgba(226, 114, 91, 0.36)',
      borderFrost: 'rgba(248, 222, 217, 0.14)',
      borderActive: '#EE9480',
      neon: '#E2725B',
      neonDim: 'rgba(226, 114, 91, 0.18)',
      neonGlow: 'rgba(226, 114, 91, 0.42)',
      sapphire: '#C86450',
      sapphireDeep: '#793A2E',
      steel: '#C4B3AD',
      cyan: '#67E8F9',
      cyanDim: 'rgba(103, 232, 249, 0.16)',
      onAccent: '#0B0706',
      success: '#10B981',
      successDim: 'rgba(16, 185, 129, 0.18)',
      gold: '#E5B869',
      goldDim: 'rgba(229, 184, 105, 0.18)',
      danger: '#EF4444',
      dangerDim: 'rgba(239, 68, 68, 0.18)',
      warning: '#F59E0B',
      warningDim: 'rgba(245, 158, 11, 0.18)',
      purple: '#C084FC',
      purpleDim: 'rgba(192, 132, 252, 0.18)',
      textPrimary: '#FAF4F1',
      textSecondary: '#BDAEA8',
      textMuted: '#83736D',
    },
  },
  titanium_mint: {
    id: 'titanium_mint',
    name: 'Малахит Дельф',
    subtitle: 'Глубокий кипарис и греческий малахит',
    previewAccent: '#34C7A0',
    previewBg: '#050A09',
    colors: {
      bgOuterWeb: '#020504',
      bgDeep: '#050A09',
      bgRaised: '#0A1311',
      bgCard: '#0E1816',
      bgElevated: '#162522',
      bgInput: '#070D0B',
      bgSheet: '#08100E',
      overlay: 'rgba(2, 5, 4, 0.88)',
      glassHighlight: 'rgba(230, 255, 248, 0.08)',
      glassEdgeTop: 'rgba(52, 199, 160, 0.26)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.65)',
      pressHighlight: 'rgba(52, 199, 160, 0.18)',
      border: 'rgba(160, 224, 208, 0.16)',
      borderSubtle: 'rgba(160, 224, 208, 0.08)',
      borderStrong: 'rgba(52, 199, 160, 0.34)',
      borderFrost: 'rgba(200, 245, 234, 0.14)',
      borderActive: '#5EE0BD',
      neon: '#34C7A0',
      neonDim: 'rgba(52, 199, 160, 0.18)',
      neonGlow: 'rgba(52, 199, 160, 0.40)',
      sapphire: '#2DD4BF',
      sapphireDeep: '#115E59',
      steel: '#A2BDB6',
      cyan: '#38BDF8',
      cyanDim: 'rgba(56, 189, 248, 0.16)',
      onAccent: '#03120E',
      success: '#34D399',
      successDim: 'rgba(52, 211, 153, 0.18)',
      gold: '#D8B26E',
      goldDim: 'rgba(216, 178, 110, 0.18)',
      danger: '#F87171',
      dangerDim: 'rgba(248, 113, 113, 0.18)',
      warning: '#FBBF24',
      warningDim: 'rgba(251, 191, 36, 0.18)',
      purple: '#A78BFA',
      purpleDim: 'rgba(167, 139, 250, 0.18)',
      textPrimary: '#F2FAF8',
      textSecondary: '#9DB8B1',
      textMuted: '#658079',
    },
  },
  // Legacy IDs kept for 100% AsyncStorage & backup backward compatibility (hidden from THEME_LIST)
  obsidian_volt: {
    id: 'obsidian_volt',
    name: 'Золото Парфенона',
    subtitle: 'Тёплый обсидиан и античное золото',
    previewAccent: '#D8B26E',
    previewBg: '#08080A',
    colors: {
      bgOuterWeb: '#040405',
      bgDeep: '#08080A',
      bgRaised: '#100F12',
      bgCard: '#141317',
      bgElevated: '#1E1C22',
      bgInput: '#0B0A0D',
      bgSheet: '#0D0C0F',
      overlay: 'rgba(4, 4, 5, 0.88)',
      glassHighlight: 'rgba(255, 248, 232, 0.08)',
      glassEdgeTop: 'rgba(216, 178, 110, 0.28)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.65)',
      pressHighlight: 'rgba(216, 178, 110, 0.18)',
      border: 'rgba(216, 178, 110, 0.16)',
      borderSubtle: 'rgba(245, 236, 218, 0.08)',
      borderStrong: 'rgba(216, 178, 110, 0.34)',
      borderFrost: 'rgba(245, 236, 218, 0.14)',
      borderActive: '#E8CA8C',
      neon: '#D8B26E',
      neonDim: 'rgba(216, 178, 110, 0.18)',
      neonGlow: 'rgba(216, 178, 110, 0.40)',
      sapphire: '#60A5FA',
      sapphireDeep: '#2A4E85',
      steel: '#BEB8AC',
      cyan: '#7DD3FC',
      cyanDim: 'rgba(125, 211, 252, 0.16)',
      onAccent: '#0A0908',
      success: '#10B981',
      successDim: 'rgba(16, 185, 129, 0.18)',
      gold: '#E5C785',
      goldDim: 'rgba(229, 199, 133, 0.20)',
      danger: '#EF4444',
      dangerDim: 'rgba(239, 68, 68, 0.18)',
      warning: '#F59E0B',
      warningDim: 'rgba(245, 158, 11, 0.18)',
      purple: '#A78BFA',
      purpleDim: 'rgba(167, 139, 250, 0.18)',
      textPrimary: '#F7F4EE',
      textSecondary: '#B5AEA1',
      textMuted: '#7A746A',
    },
  },
  crimson_steel: {
    id: 'crimson_steel',
    name: 'Терракота Аттики',
    subtitle: 'Тёмная глина и обожжённая бронза',
    previewAccent: '#E2725B',
    previewBg: '#0A0807',
    colors: {
      bgOuterWeb: '#050403',
      bgDeep: '#0A0807',
      bgRaised: '#120E0C',
      bgCard: '#16110F',
      bgElevated: '#221A17',
      bgInput: '#0D0A09',
      bgSheet: '#100C0B',
      overlay: 'rgba(5, 3, 2, 0.88)',
      glassHighlight: 'rgba(255, 240, 234, 0.08)',
      glassEdgeTop: 'rgba(226, 114, 91, 0.28)',
      glassEdgeBottom: 'rgba(0, 0, 0, 0.65)',
      pressHighlight: 'rgba(226, 114, 91, 0.20)',
      border: 'rgba(226, 114, 91, 0.18)',
      borderSubtle: 'rgba(248, 222, 217, 0.08)',
      borderStrong: 'rgba(226, 114, 91, 0.36)',
      borderFrost: 'rgba(248, 222, 217, 0.14)',
      borderActive: '#EE9480',
      neon: '#E2725B',
      neonDim: 'rgba(226, 114, 91, 0.18)',
      neonGlow: 'rgba(226, 114, 91, 0.42)',
      sapphire: '#C86450',
      sapphireDeep: '#793A2E',
      steel: '#C4B3AD',
      cyan: '#67E8F9',
      cyanDim: 'rgba(103, 232, 249, 0.16)',
      onAccent: '#0B0706',
      success: '#10B981',
      successDim: 'rgba(16, 185, 129, 0.18)',
      gold: '#E5B869',
      goldDim: 'rgba(229, 184, 105, 0.18)',
      danger: '#EF4444',
      dangerDim: 'rgba(239, 68, 68, 0.18)',
      warning: '#F59E0B',
      warningDim: 'rgba(245, 158, 11, 0.18)',
      purple: '#C084FC',
      purpleDim: 'rgba(192, 132, 252, 0.18)',
      textPrimary: '#FAF4F1',
      textSecondary: '#BDAEA8',
      textMuted: '#83736D',
    },
  },
};

export const BASIC_THEME_LIST: ThemePreset[] = [
  THEME_PRESETS.pure_black,
  THEME_PRESETS.pure_white,
];

export const THEME_LIST: ThemePreset[] = [
  THEME_PRESETS.midnight_sapphire,
  THEME_PRESETS.marble,
  THEME_PRESETS.ios_telegram_glass,
  THEME_PRESETS.carbon_amber,
  THEME_PRESETS.titanium_mint,
];

export const COLORS: ThemePreset['colors'] = { ...THEME_PRESETS.midnight_sapphire.colors };

export const GLASS_SURFACE: {
  borderWidth: number;
  borderColor: string;
  borderTopColor: string;
} = {
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: COLORS.borderSubtle,
  borderTopColor: COLORS.glassEdgeTop,
};

let currentThemeId: ThemeId = 'midnight_sapphire';
let currentOledBlack = true;
let currentWallpaper: WallpaperConfig | null = null;
let themeRevision = 0;
const themeListeners = new Set<() => void>();

function hexToRgba(color: string, alpha: number): string {
  const a = Math.max(0.15, Math.min(1, Number(alpha) || 1));
  if (color.startsWith('rgba(')) {
    return color.replace(/rgba\(([^,]+,[^,]+,[^,]+),[^)]+\)/, `rgba($1, ${a.toFixed(2)})`);
  }
  const hex = color.replace('#', '');
  if (hex.length !== 6) return color;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

export function isLightTheme(): boolean {
  return currentThemeId === 'pure_white';
}

export function isPureSolidTheme(): boolean {
  return currentThemeId === 'pure_white' || currentThemeId === 'pure_black';
}

function rebuildColors() {
  const preset = THEME_PRESETS[currentThemeId];
  Object.assign(COLORS, preset.colors);
  if (currentOledBlack && !isLightTheme()) {
    // Preserve each antique theme's own warm/cool tinted OLED surfaces instead of forcing cold navy blue
    COLORS.bgOuterWeb = '#000000';
  }
  if (currentWallpaper?.uri) {
    const light = isLightTheme();
    const baseCard = COLORS.bgCard;
    const baseElevated = COLORS.bgElevated;
    const baseInput = COLORS.bgInput;
    const cardAlpha = light ? 0.93 : 0.90;
    COLORS.bgDeep = 'transparent';
    COLORS.bgCard = hexToRgba(baseCard, cardAlpha);
    COLORS.bgElevated = hexToRgba(baseElevated, light ? 0.95 : 0.93);
    COLORS.bgInput = hexToRgba(baseInput, light ? 0.94 : 0.88);
    COLORS.bgRaised = hexToRgba(baseCard, light ? 0.96 : 0.94);
  }
  GLASS_SURFACE.borderColor = COLORS.borderSubtle;
  GLASS_SURFACE.borderTopColor = COLORS.glassEdgeTop;
  themeRevision += 1;
  themeListeners.forEach((fn) => fn());
}

rebuildColors();

export function getCurrentThemeId(): ThemeId {
  return currentThemeId;
}

/** Signature KALOS luminous sheet contour for bottom sheets & floating modal menus */
export function getSheetContour(floating: boolean = false) {
  const light = isLightTheme();
  const accentRim = light ? 'rgba(17, 17, 19, 0.14)' : hexToRgba(COLORS.borderActive, 0.78);
  const sideRim = light ? 'rgba(17, 17, 19, 0.10)' : 'rgba(255, 255, 255, 0.18)';
  return {
    borderTopWidth: light ? 1 : 1.6,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: floating ? 1 : 0,
    borderTopColor: accentRim,
    borderLeftColor: sideRim,
    borderRightColor: sideRim,
    ...(floating ? { borderBottomColor: light ? 'rgba(17, 17, 19, 0.10)' : 'rgba(255, 255, 255, 0.14)' } : {}),
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: floating ? 6 : -4 },
    shadowOpacity: light ? 0.12 : 0.34,
    shadowRadius: 20,
    elevation: 18,
  } as const;
}

/** Signature luminous grabber pill for draggable bottom sheets */
export function getSheetGrabberStyle() {
  return {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: isLightTheme() ? 'rgba(17, 17, 19, 0.20)' : 'rgba(255, 255, 255, 0.22)',
    alignSelf: 'center' as const,
  };
}

/** Signature KALOS quiet-luxury selected contour for pills, chips, tabs, and active cards */
export function getSelectedContour(accentColor?: string) {
  const light = isLightTheme();
  const accent = accentColor || COLORS.neon;
  const rim = accentColor ? hexToRgba(accentColor, 0.92) : COLORS.borderActive;
  return {
    backgroundColor: accentColor ? hexToRgba(accentColor, light ? 0.10 : 0.18) : COLORS.neonDim,
    borderWidth: light ? 1.2 : 1.35,
    borderColor: rim,
    borderTopColor: light ? rim : 'rgba(255, 255, 255, 0.36)',
    shadowColor: accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: light ? 0.08 : 0.32,
    shadowRadius: 7,
    elevation: 0,
  } as const;
}

/** iOS 26 Liquid Glass circular header/close icon button */
export function getIconCircleStyle(size: number = 36) {
  const light = isLightTheme();
  return {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: light ? 'rgba(17, 17, 19, 0.06)' : 'rgba(255, 255, 255, 0.085)',
    borderWidth: 1,
    borderColor: light ? 'rgba(17, 17, 19, 0.12)' : 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
}

export function getOledBlack(): boolean {
  return currentOledBlack;
}

export function applyOledBlack(enabled: boolean): boolean {
  currentOledBlack = Boolean(enabled);
  rebuildColors();
  return currentOledBlack;
}

export function applyTheme(id?: string | null): ThemeId {
  const validId = (id && id in THEME_PRESETS ? id : 'ios_telegram_glass') as ThemeId;
  currentThemeId = validId;
  rebuildColors();
  return validId;
}

export function applyWallpaperVisuals(wallpaper?: WallpaperConfig | null): void {
  currentWallpaper = wallpaper && wallpaper.uri ? wallpaper : null;
  rebuildColors();
}

export function useThemeId(): ThemeId {
  const [, setRev] = useState<number>(themeRevision);
  useEffect(() => {
    const cb = () => setRev(themeRevision);
    themeListeners.add(cb);
    return () => {
      themeListeners.delete(cb);
    };
  }, []);
  return currentThemeId;
}

export function useThemeStyles<T>(factory: () => T): T {
  const [rev, setRev] = useState<number>(themeRevision);
  useEffect(() => {
    const cb = () => setRev(themeRevision);
    themeListeners.add(cb);
    return () => {
      themeListeners.delete(cb);
    };
  }, []);
  return useMemo(() => factory(), [rev]);
}

export const ANIM_MS = { pressIn: 65, pressOut: 85, tab: 70, fast: 90, sheetOpen: 195, sheetClose: 135, normal: 185, slow: 210 } as const;

let cachedReduceMotion = false;
let reduceMotionInitStarted = false;
const reduceMotionListeners = new Set<() => void>();

function notifyReduceMotion(next: boolean) {
  if (cachedReduceMotion === next) return;
  cachedReduceMotion = next;
  reduceMotionListeners.forEach((cb) => cb());
}

function ensureReduceMotionInit() {
  if (reduceMotionInitStarted) return;
  reduceMotionInitStarted = true;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    notifyReduceMotion(!!mq.matches);
    mq.addEventListener?.('change', (e: MediaQueryListEvent) => notifyReduceMotion(!!e.matches));
    return;
  }
  AccessibilityInfo.isReduceMotionEnabled()
    .then((val) => notifyReduceMotion(!!val))
    .catch(() => {});
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (val) => {
    notifyReduceMotion(!!val);
  });
}

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(cachedReduceMotion);
  useEffect(() => {
    ensureReduceMotionInit();
    if (reduced !== cachedReduceMotion) setReduced(cachedReduceMotion);
    const cb = () => setReduced(cachedReduceMotion);
    reduceMotionListeners.add(cb);
    return () => {
      reduceMotionListeners.delete(cb);
    };
  }, []);
  return reduced;
}

export const RADIUS = { xs: 8, sm: 8, md: 12, lg: 16, xl: 16, pill: 999 };
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const SPACING = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32 } as const;
export const TYPE_SCALE = {
  display: 32,
  h1: 22,
  h2: 16,
  body: 14,
  label: 13,
  caption: 12,
} as const;
export const TYPOGRAPHY = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '700' as const, letterSpacing: -0.6, fontFamily: 'Inter_700Bold' as string },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const, letterSpacing: -0.35, fontFamily: 'Inter_700Bold' as string },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const, letterSpacing: -0.25, fontFamily: 'Inter_600SemiBold' as string },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const, letterSpacing: 0, fontFamily: 'Inter_500Medium' as string },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const, letterSpacing: 0.1, fontFamily: 'Inter_400Regular' as string },
  numeric: { fontVariant: ['tabular-nums'] as const, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' as string },
};
export const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const;
export const TABULAR_NUMS = ['tabular-nums'] as const;

export const SHADOW = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 0,
  },
  floating: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 10,
  },
  glow: {
    shadowColor: '#C8FF00',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 0,
  },
} as const;

export const GLASS = {
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
  },
  inset: {
    backgroundColor: COLORS.bgInput,
    borderRadius: RADIUS.md,
  },
  chip: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.pill,
  },
  primary: {
    backgroundColor: COLORS.neon,
    borderRadius: RADIUS.md,
  },
} as const;

let customInterLoaded = false;

export function getInterFont(weight: '400' | '500' | '600' | '700' | '800' | 'normal' | 'bold' = '400'): string | undefined {
  if (weight === '700' || weight === '800' || weight === 'bold') return FONTS.bold;
  if (weight === '600') return FONTS.semibold;
  if (weight === '500') return FONTS.medium;
  return FONTS.sans;
}

export function setCustomFontsLoaded(loaded: boolean): void {
  const next = Boolean(loaded);
  if (customInterLoaded === next) return;
  customInterLoaded = next;
  if (customInterLoaded && Platform.OS !== 'web') {
    FONTS.sans = 'Inter_400Regular';
    FONTS.medium = 'Inter_500Medium';
    FONTS.semibold = 'Inter_600SemiBold';
    FONTS.bold = 'Inter_700Bold';
  }
  themeRevision += 1;
  themeListeners.forEach((fn) => fn());
}

export const FONTS = {
  sans: Platform.select({
    web: "'Manrope', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'System',
  }),
  medium: Platform.select({
    web: "'Manrope', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'System',
  }),
  semibold: Platform.select({
    web: "'Manrope', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'System',
  }),
  bold: Platform.select({
    web: "'Manrope', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'System',
  }),
  display: Platform.select({
    web: "'Cormorant SC', 'Georgia', serif",
    ios: 'Georgia',
    android: 'serif',
    default: 'serif',
  }),
  serifHeading: Platform.select({
    web: "'Cormorant Garamond', 'Playfair Display', 'Georgia', serif",
    ios: 'Georgia',
    android: 'serif',
    default: 'serif',
  }),
  serif: Platform.select({
    web: "'Cormorant Garamond', 'Playfair Display', 'Georgia', serif",
    ios: 'Georgia',
    android: 'serif',
    default: 'serif',
  }),
  mono: Platform.select({
    web: "'JetBrains Mono', 'Fira Code', monospace",
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
  }),
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  showWarmupBuilder: true,
  showProgressionHints: true,
  showPlateauWarnings: true,
  showRirSelector: true,
  autoStartRestTimer: true,
  soundEnabled: true,
  workoutRemindersEnabled: true,
  sleepCheckinEnabled: true,
  nutritionCheckinEnabled: false,
  weeklyCheckinEnabled: true,
  chuggerEnabled: true,
};

export const GOAL_LABELS: Record<string, { title: string; desc: string; tag: string; surplusKcal: number }> = {
  mass: {
    title: 'Набор массы',
    desc: 'Постепенно увеличивать мышечную массу и рабочие показатели.',
    tag: 'Масса',
    surplusKcal: 150,
  },
  recomp: {
    title: 'Рекомпозиция',
    desc: 'Развивать силу и мышечную массу, отслеживая состав тела.',
    tag: 'Рекомп',
    surplusKcal: 0,
  },
  strength: {
    title: 'Сила и результат',
    desc: 'Улучшать технику и постепенно повышать рабочие веса.',
    tag: 'Сила',
    surplusKcal: 75,
  },
  maintenance: {
    title: 'Поддержание формы',
    desc: 'Сохранять текущую массу и поддерживать стабильный прогресс.',
    tag: 'Баланс',
    surplusKcal: 0,
  },
  cut: {
    title: 'Снижение жира',
    desc: 'Контролируемое снижение жировой прослойки с сохранением мышц.',
    tag: 'Рельеф',
    surplusKcal: -250,
  },
};

export const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Грудь',
  back: 'Спина',
  shoulders: 'Дельты',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  legs: 'Ноги',
  abs: 'Пресс',
  cardio: 'Кардио',
};

export const AVATAR_COLORS = [
  '#C8FF00',
  '#38BDF8',
  '#FF5C39',
  '#34D399',
  '#F2B54A',
  '#A78BFA',
];

export const HIT_SLOP_SM = { top: 10, bottom: 10, left: 10, right: 10 } as const;

export const CONCENTRIC_RADII = {
  card: 22,
  inner: 14,
  innerTight: 12,
  pill: 999,
} as const;



if (Platform.OS === 'web' && typeof document !== 'undefined') {
  try {
    if (!document.getElementById('omo-serif-font-link')) {
      const link = document.createElement('link');
      link.id = 'omo-serif-font-link';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Manrope:wght@500;600;700&display=swap';
      document.head?.appendChild(link);
    }
  } catch {
    // ignore offline/web sandbox font link errors
  }
}
