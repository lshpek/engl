import React, { useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { COLORS, FONTS } from '../constants/theme';
import { formatRestTime, playUiFeedbackSound } from '../utils/calculations';
import { ChevronDown, Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react-native';

interface Props {
  remainingSeconds: number;
  totalSeconds: number;
  elapsedRestSeconds: number;
  isActive: boolean;
  onAddSeconds: (sec: number) => void;
  onReset: () => void;
  onDismiss: () => void;
}

const Ring: React.FC<{ size: number; remaining: number; total: number; color: string; digits: string; large?: boolean }> = ({ size, remaining, total, color, digits, large }) => {
  const radius = size / 2 - (large ? 8 : 5);
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={COLORS.bgInput} strokeWidth={large ? 7 : 4} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeWidth={large ? 7 : 4} fill="none" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={[styles.ringDigits, large && styles.ringDigitsLarge, { color }]}>{digits}</Text>
    </View>
  );
};

export const RestTimerOverlay: React.FC<Props> = ({
  remainingSeconds,
  totalSeconds,
  elapsedRestSeconds,
  isActive,
  onAddSeconds,
  onReset,
  onDismiss,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { width, height } = useWindowDimensions();
  if (!isActive) return null;

  const overResting = remainingSeconds === 0 && elapsedRestSeconds > totalSeconds + 25;
  const finished = remainingSeconds === 0 && !overResting;
  const ringColor = overResting ? COLORS.gold : finished ? COLORS.success : COLORS.neon;
  const stateLabel = remainingSeconds > 0
    ? 'ОТДЫХ МЕЖДУ ПОДХОДАМИ'
    : overResting ? 'ОТДЫХ ЗАТЯНУЛСЯ' : 'ВРЕМЯ ОТДЫХА ВЫШЛО';

  const adjust = (seconds: number) => {
    playUiFeedbackSound('tap');
    onAddSeconds(seconds);
  };

  return (
    <>
      <View style={styles.compactBar}>
        <TouchableOpacity style={styles.expandButton} onPress={() => { playUiFeedbackSound('tap'); setExpanded(true); }} accessibilityLabel="Развернуть таймер отдыха">
          <Maximize2 size={15} color={COLORS.neon} />
        </TouchableOpacity>
        <Ring size={43} remaining={remainingSeconds} total={totalSeconds} color={ringColor} digits={formatRestTime(remainingSeconds)} />
        <View style={styles.compactInfo}>
          <Text style={styles.compactLabel}>{stateLabel}</Text>
          <Text style={styles.compactMeta}>Прошло {formatRestTime(elapsedRestSeconds)} · план {formatRestTime(totalSeconds)}</Text>
        </View>
        <TouchableOpacity style={styles.compactAdjust} onPress={() => adjust(15)}><Text style={styles.compactAdjustText}>+15</Text></TouchableOpacity>
        <TouchableOpacity style={styles.compactAdjust} onPress={() => adjust(30)}><Text style={styles.compactAdjustText}>+30</Text></TouchableOpacity>
        <TouchableOpacity style={styles.compactClose} onPress={onDismiss}><X size={14} color={COLORS.danger} /></TouchableOpacity>
      </View>

      <Modal visible={expanded} transparent animationType="fade" onRequestClose={() => setExpanded(false)}>
        <View style={[styles.modalBackdrop, Platform.OS !== 'web' && styles.nativeModalBackdrop]}>
          <View style={[
            styles.expandedPanel,
            Platform.OS === 'web'
              ? { width: Math.min(width - 24, 430), height: Math.min(height - 24, 850), borderRadius: 26 }
              : { width: '100%', height: '100%', borderRadius: 0 },
          ]}>
            <View style={styles.expandedTop}>
              <TouchableOpacity style={styles.collapseButton} onPress={() => { playUiFeedbackSound('tap'); setExpanded(false); }}>
                <ChevronDown size={17} color={COLORS.textPrimary} />
                <Text style={styles.collapseText}>Свернуть</Text>
              </TouchableOpacity>
              <View style={styles.livePill}><View style={styles.liveDot} /><Text style={styles.liveText}>ТАЙМЕР АКТИВЕН</Text></View>
            </View>

            <View style={styles.expandedCenter}>
              <Text style={styles.expandedEyebrow}>{stateLabel}</Text>
              <Ring size={220} remaining={remainingSeconds} total={totalSeconds} color={ringColor} digits={formatRestTime(remainingSeconds)} large />
              <Text style={styles.expandedStatus}>{remainingSeconds > 0 ? 'До следующего подхода' : overResting ? 'Ты отдыхаешь дольше плана' : 'Можно начинать следующий подход'}</Text>
              <Text style={styles.expandedSub}>Прошло {formatRestTime(elapsedRestSeconds)} из {formatRestTime(totalSeconds)}</Text>
            </View>

            <View style={styles.expandedControls}>
              <TouchableOpacity style={styles.controlButton} onPress={() => adjust(-15)}><Minus size={16} color={COLORS.textPrimary} /><Text style={styles.controlText}>15 сек</Text></TouchableOpacity>
              <TouchableOpacity style={styles.controlButton} onPress={() => adjust(30)}><Plus size={16} color={COLORS.neon} /><Text style={[styles.controlText, { color: COLORS.neon }]}>30 сек</Text></TouchableOpacity>
              <TouchableOpacity style={styles.controlButton} onPress={() => { playUiFeedbackSound('tap'); onReset(); }}><RotateCcw size={15} color={COLORS.textSecondary} /><Text style={styles.controlText}>Сбросить</Text></TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.finishRestButton} onPress={() => { setExpanded(false); onDismiss(); }}>
              <CheckIcon />
              <Text style={styles.finishRestText}>Завершить отдых</Text>
            </TouchableOpacity>
            <Text style={styles.expandedFootnote}>Таймер продолжает отсчёт, даже когда это окно свёрнуто.</Text>
          </View>
        </View>
      </Modal>
    </>
  );
};

const CheckIcon = () => <View style={styles.checkMark}><Text style={styles.checkMarkText}>✓</Text></View>;

const styles = StyleSheet.create({
  compactBar: { backgroundColor: '#081121', borderTopWidth: 1, borderTopColor: COLORS.borderActive, paddingHorizontal: 7, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 57 },
  expandButton: { width: 29, height: 32, borderRadius: 9, backgroundColor: COLORS.neonDim, alignItems: 'center', justifyContent: 'center' },
  compactInfo: { flex: 1, minWidth: 0 },
  compactLabel: { color: COLORS.textPrimary, fontSize: 8, fontWeight: '900', letterSpacing: 0.3 },
  compactMeta: { color: COLORS.textSecondary, fontSize: 8, marginTop: 3 },
  compactAdjust: { minWidth: 31, height: 29, paddingHorizontal: 5, borderRadius: 8, backgroundColor: COLORS.bgInput, alignItems: 'center', justifyContent: 'center' },
  compactAdjustText: { color: COLORS.neon, fontSize: 9, fontWeight: '900', fontFamily: FONTS.mono },
  compactClose: { width: 26, height: 29, borderRadius: 8, backgroundColor: COLORS.dangerDim, alignItems: 'center', justifyContent: 'center' },
  ringDigits: { position: 'absolute', fontSize: 9, fontWeight: '900', fontFamily: FONTS.mono },
  ringDigitsLarge: { fontSize: 32 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(1,5,13,0.94)', alignItems: 'center', justifyContent: 'center', padding: 10 },
  nativeModalBackdrop: { padding: 0 },
  expandedPanel: { backgroundColor: COLORS.bgDeep, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 20 : 48, paddingBottom: 24, justifyContent: 'space-between', alignSelf: 'center' },
  expandedTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  collapseButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: COLORS.bgElevated },
  collapseText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '800' },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99, backgroundColor: COLORS.successDim },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.success },
  liveText: { color: COLORS.success, fontSize: 7, fontWeight: '900', letterSpacing: 0.5 },
  expandedCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 17 },
  expandedEyebrow: { color: COLORS.neon, fontSize: 10, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center' },
  expandedStatus: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  expandedSub: { color: COLORS.textSecondary, fontSize: 11, fontFamily: FONTS.mono },
  expandedControls: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: 12 },
  controlButton: { flex: 1, minHeight: 54, borderRadius: 13, backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', gap: 5 },
  controlText: { color: COLORS.textSecondary, fontSize: 9, fontWeight: '800' },
  finishRestButton: { minHeight: 48, borderRadius: 13, backgroundColor: COLORS.neon, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  finishRestText: { color: '#04101F', fontSize: 11, fontWeight: '900' },
  checkMark: { width: 17, height: 17, borderRadius: 6, backgroundColor: 'rgba(4,16,31,0.1)', alignItems: 'center', justifyContent: 'center' },
  checkMarkText: { color: '#04101F', fontSize: 13, fontWeight: '900', lineHeight: 16 },
  expandedFootnote: { color: COLORS.textMuted, fontSize: 8, textAlign: 'center', marginTop: 10 },
});
