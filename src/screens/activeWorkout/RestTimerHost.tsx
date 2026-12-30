import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../constants/theme';
import { SetStatus } from '../../types';
import { formatRestTime, playUiFeedbackSound } from '../../utils/calculations';
import { RestTimerOverlay, OtherProgramTimer } from '../../components/RestTimerOverlay';

export const formatWeightUnitLabel = (label?: string): string => {
  const normalized = (label || '').toLocaleUpperCase('ru-RU');
  if (normalized.includes('ГАНТЕЛ')) return 'кг × 2';
  if (normalized.includes('РУКА')) return 'кг / рука';
  if (normalized.includes('ДОП')) return 'ДОП. КГ';
  return 'кг';
};

export const STATUS_CYCLE: SetStatus[] = ['normal', 'W', 'F', 'drop'];
export const RIR_CYCLE: number[] = [0, 1, 2, 3];

export const getStatusBadge = (
  status: SetStatus
): { label: string; color: string; bg: string } => {
  switch (status) {
    case 'W':
      return { label: 'Разм', color: COLORS.warning, bg: COLORS.warningDim };
    case 'F':
      return { label: 'Отказ', color: COLORS.danger, bg: COLORS.dangerDim };
    case 'drop':
      return { label: 'Дроп', color: COLORS.purple, bg: COLORS.purpleDim };
    case 'normal':
    default:
      return { label: 'Раб', color: COLORS.textPrimary, bg: COLORS.bgInput };
  }
};


export const SessionElapsedText = React.memo(({ initialSeconds, mountMs, style }: { initialSeconds: number; mountMs: number; style: any }) => {
  const [sec, setSec] = useState(initialSeconds);
  useEffect(() => {
    const t = setInterval(() => {
      setSec(initialSeconds + Math.max(0, Math.floor((Date.now() - mountMs) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [initialSeconds, mountMs]);
  return <Text style={style}>{formatRestTime(sec)}</Text>;
});

export const LiveSetTimerText = React.memo(({ startedAtMs, style }: { startedAtMs: number; style: any }) => {
  const [sec, setSec] = useState(() => Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
  useEffect(() => {
    const t = setInterval(() => {
      setSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [startedAtMs]);
  return <Text style={style}>{sec}с</Text>;
});



export interface RestTimerConfig {
  sessionId: number;
  totalSeconds: number;
  targetEndMs: number;
  startedAtMs: number;
  baseRestSeconds?: number;
  nextLabel?: string;
}

export const RestTimerHost = React.memo(({
  config,
  soundEnabled,
  elapsedRestRef,
  onAddSeconds,
  onReset,
  onDismiss,
  onFinishWorkout,
  onOpenProgramSwitcher,
  activeProgramCount,
  otherRestTimers,
  onSwitchToProgram,
}: {
  config: RestTimerConfig | null;
  soundEnabled: boolean;
  elapsedRestRef: React.MutableRefObject<number>;
  onAddSeconds: (sec: number, currentRem: number, currentElapsed: number) => void;
  onReset: () => void;
  onDismiss: () => void;
  onFinishWorkout?: () => void;
  onOpenProgramSwitcher?: () => void;
  activeProgramCount?: number;
  otherRestTimers?: OtherProgramTimer[];
  onSwitchToProgram?: (programId: string, dayId: string) => void;
}) => {
  const computeRem = (c: RestTimerConfig | null) =>
    c ? Math.max(0, Math.ceil((c.targetEndMs - Date.now()) / 1000)) : 0;
  const computeEl = (c: RestTimerConfig | null) =>
    c ? Math.max(0, Math.floor((Date.now() - c.startedAtMs) / 1000)) : 0;

  const [rem, setRem] = useState<number>(() => computeRem(config));
  const [el, setEl] = useState<number>(() => computeEl(config));
  const firedDoneForSession = useRef<number | null>(null);

  useEffect(() => {
    const nextRem = computeRem(config);
    const nextEl = computeEl(config);
    setRem(nextRem);
    setEl(nextEl);
    elapsedRestRef.current = nextEl;
    if (!config) {
      firedDoneForSession.current = null;
      return;
    }
    if (nextRem > 0 && firedDoneForSession.current === config.sessionId) {
      firedDoneForSession.current = null;
    }
    const triggerDoneAlert = () => {
      if (firedDoneForSession.current === config.sessionId) return;
      firedDoneForSession.current = config.sessionId;
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        try {
          Vibration.vibrate([0, 220, 100, 220]);
        } catch {}
      }
      if (soundEnabled) playUiFeedbackSound('timerDone');
    };
    if (nextRem === 0) {
      triggerDoneAlert();
    }
    const timer = setInterval(() => {
      const r = computeRem(config);
      const e = computeEl(config);
      setRem((prev) => (prev === r ? prev : r));
      setEl((prev) => (prev === e ? prev : e));
      elapsedRestRef.current = e;
      if (r === 0) {
        triggerDoneAlert();
      }
    }, 250);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const rNow = computeRem(config);
        const eNow = computeEl(config);
        setRem(rNow);
        setEl(eNow);
        elapsedRestRef.current = eNow;
        if (rNow === 0) {
          triggerDoneAlert();
        }
      }
    });
    return () => {
      clearInterval(timer);
      appStateSub.remove();
    };
  }, [config, soundEnabled]);

  return (
    <RestTimerOverlay
      remainingSeconds={rem}
      totalSeconds={config?.totalSeconds || 0}
      elapsedRestSeconds={el}
      targetEndMs={config?.targetEndMs || 0}
      isActive={!!config}
      nextSetLabel={config?.nextLabel}
      onFinishWorkout={onFinishWorkout}
      onOpenProgramSwitcher={onOpenProgramSwitcher}
      activeProgramCount={activeProgramCount}
      otherRestTimers={otherRestTimers}
      onSwitchToProgram={onSwitchToProgram}
      onAddSeconds={(sec) => onAddSeconds(sec, rem, el)}
      onReset={onReset}
      onDismiss={onDismiss}
    />
  );
});

