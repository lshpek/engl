import { Platform } from 'react-native';
import { UserPreferences } from '../types';

export const COLORS = {
  bgOuterWeb: '#010409',
  bgDeep: '#050A14',
  bgCard: 'rgba(10, 20, 38, 0.92)',
  bgElevated: 'rgba(15, 29, 51, 0.88)',
  bgInput: 'rgba(20, 39, 66, 0.76)',
  border: 'rgba(74, 144, 226, 0.22)',
  borderSubtle: 'rgba(74, 144, 226, 0.12)',
  borderActive: '#38BDF8',
  neon: '#38BDF8',
  neonDim: 'rgba(56, 189, 248, 0.12)',
  cyan: '#60A5FA',
  cyanDim: 'rgba(96, 165, 250, 0.12)',
  success: '#10B981',
  successDim: 'rgba(16, 185, 129, 0.12)',
  gold: '#F59E0B',
  goldDim: 'rgba(245, 158, 11, 0.13)',
  danger: '#F43F5E',
  dangerDim: 'rgba(244, 63, 94, 0.13)',
  warning: '#F59E0B',
  warningDim: 'rgba(245, 158, 11, 0.13)',
  purple: '#818CF8',
  purpleDim: 'rgba(129, 140, 248, 0.13)',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#475569',
};

export const FONTS = {
  sans: Platform.select({
    web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    default: 'System',
  }),
  display: Platform.select({
    web: "'Space Grotesk', 'Inter', -apple-system, sans-serif",
    default: 'System',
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
};

export const GOAL_LABELS: Record<string, { title: string; desc: string; tag: string; surplusKcal: number }> = {
  mass: {
    title: 'Чистый набор массы',
    desc: 'Постепенный набор с контролем динамики веса, восстановления и рабочих показателей.',
    tag: 'HYPERTROPHY',
    surplusKcal: 480,
  },
  strength: {
    title: 'Силовые показатели',
    desc: 'Развитие техники и силы с постепенным увеличением рабочих нагрузок.',
    tag: 'STRENGTH 1RM',
    surplusKcal: 320,
  },
  recomp: {
    title: 'Рекомпозиция',
    desc: 'Баланс поддержки с перераспределением массы в пользу мышц',
    tag: 'RECOMP',
    surplusKcal: 50,
  },
  cut: {
    title: 'Сушка / Рельеф',
    desc: 'Для взрослых: контролируемое снижение веса. Не рекомендуется несовершеннолетним без специалиста.',
    tag: 'DEFINITION',
    surplusKcal: -380,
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
  '#38BDF8',
  '#3B82F6',
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EC4899',
];
