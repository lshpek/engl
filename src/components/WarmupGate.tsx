import React, { useMemo, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { Check, Clock3, ShieldCheck, X } from 'lucide-react-native';
import { COLORS } from '../constants/theme';
import { ProgramTemplate, WorkoutDayTemplate } from '../types';

type Props = {
  visible: boolean;
  program: ProgramTemplate | null;
  day: WorkoutDayTemplate | null;
  onCancel: () => void;
  onStart: () => void;
};

const ITEMS = [
  { title: 'Общий разогрев · 3–5 минут', detail: 'Спокойная ходьба или велотренажёр. Повышай темп постепенно, без одышки.' },
  { title: 'Плечи и лопатки · 1–2 минуты', detail: 'Круги плечами вперёд/назад по 10 раз, затем сведение и разведение лопаток без рывков.' },
  { title: 'Подготовка вращателей плеча · 1–2 минуты', detail: 'С лёгкой резинкой: наружное вращение локтями у корпуса, 1–2 подхода по 12 повторений. Без боли.' },
  { title: 'Мягкая растяжка плеч · 10–15 секунд на сторону', detail: 'Перенеси руку поперёк груди и мягко поддержи второй рукой. Только лёгкое натяжение, без боли и рывков.' },
  { title: 'Разминочные подходы первого упражнения', detail: 'Сделай 2–3 лёгких постепенных подхода перед рабочим весом. Не доводи их до усталости.' },
];

export const WarmupGate: React.FC<Props> = ({ visible, program, day, onCancel, onStart }) => {
  const { width, height } = useWindowDimensions();
  const compact = width < 380;
  const [done, setDone] = useState<boolean[]>(ITEMS.map(() => false));
  const allDone = done.every(Boolean);
  const activeCount = useMemo(() => day?.exercises.filter((e) => !e.isCardio).length || 0, [day]);

  const close = () => { setDone(ITEMS.map(() => false)); onCancel(); };
  const start = () => { if (!allDone) return; setDone(ITEMS.map(() => false)); onStart(); };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { width: Math.min(width - 24, 430), maxHeight: Math.min(height - 28, 760), padding: compact ? 14 : 18 }]}>
          <View style={styles.topRow}>
            <View style={styles.iconBox}><ShieldCheck size={20} color={COLORS.neon} /></View>
            <TouchableOpacity onPress={close} style={styles.closeBtn}><X size={18} color={COLORS.textSecondary}/></TouchableOpacity>
          </View>
          <Text style={styles.eyebrow}>ПЕРЕД НАЧАЛОМ ТРЕНИРОВКИ</Text>
          <Text style={styles.title}>Разминка верхней части тела</Text>
          <Text style={styles.subtitle}>{program?.name || ''}</Text>
          <Text style={styles.subtitle}>{day?.title || ''} · {activeCount} упражнений</Text>
          <View style={styles.notice}>
            <Clock3 size={14} color={COLORS.cyan}/>
            <Text style={styles.noticeText}>Ориентир: 7–10 минут. Это подготовка, а не отдельная тренировка.</Text>
          </View>
          <ScrollView style={[styles.list, { maxHeight: Math.min(height * 0.34, 310) }]} contentContainerStyle={{ paddingBottom: 6 }}>
            {ITEMS.map((item, index) => (
              <TouchableOpacity key={item.title} style={[styles.item, done[index] && styles.itemDone]} onPress={() => setDone((old) => old.map((v, i) => i === index ? !v : v))} activeOpacity={0.82}>
                <View style={[styles.checkbox, done[index] && styles.checkboxDone]}>{done[index] ? <Check size={14} color="#04101F"/> : <Text style={styles.number}>{index + 1}</Text>}</View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, done[index] && styles.itemTitleDone]}>{item.title}</Text>
                  <Text style={styles.itemDetail}>{item.detail}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <Text style={styles.footerHint}>Начало тренировки заблокировано, пока не отмечены все пункты. Если чувствуешь боль, остановись и не выполняй болезненное движение.</Text>
          <TouchableOpacity style={[styles.startBtn, !allDone && styles.startBtnDisabled]} onPress={start} disabled={!allDone}>
            <Text style={[styles.startText, !allDone && styles.startTextDisabled]}>{allDone ? 'Разминка выполнена · начать тренировку' : `Отметь разминку · ${done.filter(Boolean).length}/${ITEMS.length}`}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={close} style={styles.cancelBtn}><Text style={styles.cancelText}>Вернуться к программе</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(1,5,13,0.86)', justifyContent: 'center', alignItems: 'center', padding: 12 },
  sheet: { width: '100%', alignSelf: 'center', flexShrink: 1, backgroundColor: '#0A1426', borderColor: '#24446D', borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  iconBox: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(56,189,248,0.12)', alignItems: 'center', justifyContent: 'center' },
  closeBtn: { padding: 7, borderRadius: 10, backgroundColor: 'rgba(148,163,184,0.08)' },
  eyebrow: { color: COLORS.neon, fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: COLORS.textPrimary, fontSize: 21, fontWeight: '900', marginTop: 6 },
  subtitle: { color: COLORS.textSecondary, fontSize: 11, marginTop: 4 },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(56,189,248,0.08)', borderRadius: 10, padding: 10, marginTop: 14, marginBottom: 8 },
  noticeText: { color: '#B8D8F3', fontSize: 10, flex: 1, lineHeight: 15 },
  list: { flexGrow: 0, flexShrink: 1, minHeight: 90 },
  item: { flexDirection: 'row', gap: 11, paddingVertical: 12, borderBottomColor: 'rgba(148,163,184,0.12)', borderBottomWidth: 1 },
  itemDone: { opacity: 0.72 },
  checkbox: { width: 26, height: 26, borderRadius: 8, borderWidth: 1, borderColor: '#3E5A7C', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  checkboxDone: { borderColor: COLORS.neon, backgroundColor: COLORS.neon },
  number: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '800' },
  itemTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '800' },
  itemTitleDone: { textDecorationLine: 'line-through', color: COLORS.textSecondary },
  itemDetail: { color: COLORS.textSecondary, fontSize: 10, lineHeight: 15, marginTop: 4 },
  footerHint: { color: '#8295AE', fontSize: 9, lineHeight: 14, marginTop: 10, marginBottom: 12 },
  startBtn: { minHeight: 46, borderRadius: 13, backgroundColor: COLORS.neon, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  startBtnDisabled: { backgroundColor: '#14243A', borderWidth: 1, borderColor: '#29415F' },
  startText: { color: '#04101F', fontSize: 12, fontWeight: '900', textAlign: 'center' },
  startTextDisabled: { color: '#8DA4C0' },
  cancelBtn: { paddingVertical: 11, alignItems: 'center' },
  cancelText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
});
