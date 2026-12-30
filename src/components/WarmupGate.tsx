import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  View,
  Text,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import {
  Check,
  CheckCheck,
  Flame,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react-native';
import {
  COLORS,
  FONTS,
  getIconCircleStyle,
  getSheetContour,
  getSheetGrabberStyle,
  useReduceMotion,
  useThemeStyles,
} from '../constants/theme';
import { ProgramTemplate, WorkoutDayTemplate } from '../types';
import { AnimatedProgressBar, useSheetAnimation } from './ScreenReveal';
import { hapticLight, hapticSelect } from '../utils/haptics';

type Props = {
  visible: boolean;
  program: ProgramTemplate | null;
  day: WorkoutDayTemplate | null;
  onCancel: () => void;
  onStart: () => void;
};

type WarmupItem = {
  id: string;
  tag: string;
  tagColor: string;
  duration: string;
  title: string;
  detail: string;
};

const ITEMS: WarmupItem[] = [
  {
    id: 'shoulders_rot',
    tag: 'Суставы',
    tagColor: 'accent',
    duration: '60 сек',
    title: 'Вращение плеч и лопаток',
    detail: '12 кругов плечами вперёд и назад, затем широкие махи руками и сведение/разведение лопаток. Разогревает суставную капсулу без рывков.',
  },
  {
    id: 'rotator_cuff',
    tag: 'Манжета',
    tagColor: 'gold',
    duration: '2×12',
    title: 'Вращатели плеча + Band Pull-Aparts',
    detail: 'С лёгкой резинкой или на блоке: наружное вращение плеча (локти прижаты к корпусу) и разведение резинки перед собой для стабильности плеча.',
  },
  {
    id: 'stretch',
    tag: 'Растяжка',
    tagColor: '#34D399',
    duration: '20 с/стор',
    title: 'Динамическая растяжка плеч и груди',
    detail: 'Рука поперёк груди + раскрытие грудных у стойки (локоть 90°) + мягкое вытягивание широчайших с опорой. До приятного натяжения, без боли.',
  },
  {
    id: 'elbows_thoracic',
    tag: 'Защита',
    tagColor: '#A78BFA',
    duration: '45 сек',
    title: 'Локти, кисти и грудной отдел',
    detail: 'Вращение предплечий и запястий по 10 раз в каждую сторону + 8–10 раскрытий грудного отдела стоя. Страхует локти на жимах и тягах.',
  },
  {
    id: 'explosive_pushups',
    tag: 'ЦНС',
    tagColor: '#FB923C',
    duration: '1–2×6–8',
    title: 'Взрывные отжимания',
    detail: 'Короткий бодрый подход: подконтрольно вниз и мощный резкий выжим вверх без усталости. Включает быстрые мышечные волокна и ЦНС.',
  },
  {
    id: 'feeder_sets',
    tag: 'Подводка',
    tagColor: 'accent',
    duration: '50% / 75%',
    title: '2 подводящих подхода на 1-м упражнении',
    detail: '8–10 повт. с 50% рабочего веса и 4–5 повт. с 75% в идеальной траектории. Не забивай мышцы до старта рабочих сетов.',
  },
];

export const WarmupGate: React.FC<Props> = ({ visible, program, day, onCancel, onStart }) => {
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const compact = width < 380;
  const [done, setDone] = useState<boolean[]>(ITEMS.map(() => false));
  const itemPopAnims = useRef(ITEMS.map(() => new Animated.Value(1))).current;
  const startBtnScale = useRef(new Animated.Value(1)).current;
  const cascadeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const prevAllDoneRef = useRef(false);

  const clearCascade = useCallback(() => {
    cascadeTimersRef.current.forEach((t) => clearTimeout(t));
    cascadeTimersRef.current = [];
  }, []);

  useEffect(() => clearCascade, [clearCascade]);

  const warmupSheet = useSheetAnimation(visible, {
    slideOffset: 36,
    onDismiss: () => {
      clearCascade();
      prevAllDoneRef.current = false;
      setDone(ITEMS.map(() => false));
      onCancel();
    },
  });
  const mounted = warmupSheet.mounted;
  const doneCount = done.filter(Boolean).length;
  const allDone = doneCount === ITEMS.length;
  const activeCount = useMemo(() => day?.exercises.filter((e) => !e.isCardio).length || 0, [day]);

  const runSmoothLayout = useCallback((duration = 230) => {
    if (reduceMotion || Platform.OS === 'web') return;
    LayoutAnimation.configureNext({
      duration,
      create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      update: { type: LayoutAnimation.Types.easeInEaseOut },
      delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    });
  }, [reduceMotion]);

  const popItem = useCallback((index: number, strong = false) => {
    if (reduceMotion) return;
    const animVal = itemPopAnims[index];
    if (!animVal) return;
    animVal.stopAnimation();
    animVal.setValue(strong ? 0.72 : 0.8);
    Animated.spring(animVal, {
      toValue: 1,
      stiffness: strong ? 500 : 540,
      damping: strong ? 15 : 18,
      mass: 0.45,
      useNativeDriver: true,
    }).start();
  }, [itemPopAnims, reduceMotion]);

  useEffect(() => {
    if (allDone && !prevAllDoneRef.current && !reduceMotion) {
      hapticLight();
      startBtnScale.stopAnimation();
      startBtnScale.setValue(0.93);
      Animated.spring(startBtnScale, {
        toValue: 1,
        stiffness: 380,
        damping: 16,
        mass: 0.55,
        useNativeDriver: true,
      }).start();
    }
    prevAllDoneRef.current = allDone;
  }, [allDone, reduceMotion, startBtnScale]);

  const handleToggleItem = useCallback((index: number) => {
    clearCascade();
    runSmoothLayout();
    setDone((old) => {
      const nextVal = !old[index];
      if (nextVal) hapticLight(); else hapticSelect();
      popItem(index, nextVal);
      return old.map((v, i) => (i === index ? nextVal : v));
    });
  }, [clearCascade, popItem, runSmoothLayout]);

  const handleCheckAll = useCallback(() => {
    clearCascade();
    const pendingIndices = done.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (!pendingIndices.length) return;
    if (reduceMotion) {
      setDone(ITEMS.map(() => true));
      return;
    }
    hapticSelect();
    runSmoothLayout(280);
    setDone(ITEMS.map(() => true));
    pendingIndices.forEach((itemIdx) => {
      const a = itemPopAnims[itemIdx];
      if (a) {
        a.stopAnimation();
        a.setValue(0.74);
      }
    });
    Animated.stagger(
      52,
      pendingIndices
        .map((itemIdx) => itemPopAnims[itemIdx])
        .filter(Boolean)
        .map((a) =>
          Animated.spring(a, {
            toValue: 1,
            stiffness: 440,
            damping: 18,
            mass: 0.48,
            useNativeDriver: true,
          })
        )
    ).start();
  }, [clearCascade, done, itemPopAnims, reduceMotion, runSmoothLayout]);

  const close = () => {
    clearCascade();
    prevAllDoneRef.current = false;
    setDone(ITEMS.map(() => false));
    onCancel();
  };
  const start = () => {
    if (!allDone) return;
    clearCascade();
    prevAllDoneRef.current = false;
    setDone(ITEMS.map(() => false));
    onStart();
  };

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Animated.View style={[styles.backdrop, warmupSheet.backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        <Animated.View
          style={[
            styles.sheet,
            {
              width: Math.min(width - 12, 430),
              maxHeight: Math.min(height - 24, 800),
              paddingHorizontal: compact ? 14 : 18,
            },
            warmupSheet.sheetStyle,
          ]}
        >
          <View {...warmupSheet.dragHandleHandlers}>
            <View style={styles.grabber} />

            <View style={styles.topRow}>
              <View style={styles.metaPill}>
                <Flame size={13} color="#EFECE6" />
                <Text style={styles.metaPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Разминка · 6–8 мин</Text>
              </View>
              <TouchableOpacity onPress={close} style={styles.closeBtn} activeOpacity={0.75}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.title}>Подготовка к тренировке</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {day?.title || program?.name || ''} · {activeCount} упр.
          </Text>

          <View style={styles.progressCard}>
            <View style={styles.progressTopRow}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={styles.progressLabel}>Разминка</Text>
                <Text style={[styles.progressCount, allDone && { color: COLORS.success }]}>
                  {doneCount}/{ITEMS.length}
                </Text>
              </View>
              {!allDone ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.checkAllBtn}
                    onPress={handleCheckAll}
                    activeOpacity={0.8}
                  >
                    <CheckCheck size={12} color={COLORS.textPrimary} />
                    <Text style={styles.checkAllText}>Отметить всё</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.checkAllBtn, { backgroundColor: COLORS.neonDim, borderColor: COLORS.borderStrong }]}
                    onPress={start}
                    activeOpacity={0.8}
                    accessibilityLabel="Пропустить разминку и начать тренировку"
                  >
                    <Text style={[styles.checkAllText, { color: COLORS.neon }]}>Пропустить</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.readyBadge}>
                  <Check size={11} color={COLORS.success} />
                  <Text style={styles.readyBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Готово</Text>
                </View>
              )}
            </View>
            <AnimatedProgressBar
              progress={doneCount / ITEMS.length}
              color={allDone ? COLORS.success : COLORS.neon}
              trackStyle={styles.progressTrack}
              fillStyle={styles.progressFill}
              duration={320}
            />
          </View>

          <ScrollView
            style={[styles.list, { maxHeight: Math.min(height * 0.48, 430) }]}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {ITEMS.map((item, index) => {
              const checked = done[index];
              const resolvedTagColor = item.tagColor === 'accent' ? COLORS.neon : item.tagColor === 'gold' ? COLORS.gold : item.tagColor;
              const accentColor = checked ? COLORS.success : resolvedTagColor;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.itemCard, checked && styles.itemCardDone]}
                  onPress={() => handleToggleItem(index)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.itemAccentBar, { backgroundColor: accentColor }]} />
                  <Animated.View
                    style={[
                      styles.checkbox,
                      checked && styles.checkboxDone,
                      { transform: [{ scale: itemPopAnims[index] }] },
                    ]}
                  >
                    {checked ? (
                      <Check size={14} color={COLORS.onAccent} strokeWidth={2.6} />
                    ) : (
                      <Text style={styles.number}>{index + 1}</Text>
                    )}
                  </Animated.View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.itemTopLine}>
                      <View style={[styles.tagPill, { backgroundColor: `${accentColor}18` }]}>
                        <Text style={[styles.tagText, { color: accentColor }]}>{item.tag}</Text>
                      </View>
                      <View style={styles.durationPill}>
                        <Text style={styles.durationText}>{item.duration}</Text>
                      </View>
                    </View>
                    <Text style={[styles.itemTitle, checked && styles.itemTitleDone]}>{item.title}</Text>
                    {!checked && <Text style={styles.itemDetail}>{item.detail}</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <Animated.View style={{ transform: [{ scale: startBtnScale }] }}>
              <TouchableOpacity
                style={[styles.startBtn, !allDone && styles.startBtnDisabled]}
                onPress={start}
                disabled={!allDone}
                activeOpacity={0.85}
              >
                {allDone ? (
                  <Zap size={16} color={COLORS.onAccent} fill={COLORS.onAccent} />
                ) : (
                  <ShieldCheck size={15} color={COLORS.textSecondary} />
                )}
                <Text style={[styles.startText, !allDone && styles.startTextDisabled]}>
                  {allDone ? 'Начать тренировку' : `Отметь пункты разминки (${doneCount}/${ITEMS.length})`}
                </Text>
              </TouchableOpacity>
            </Animated.View>

            <TouchableOpacity onPress={close} style={styles.cancelBtn} activeOpacity={0.75}>
              <Text style={styles.cancelText}>Вернуться к программе</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const createStyles = () => {
  const solidSheetBg = COLORS.bgSheet;
  const cardSurface = COLORS.bgCard;

  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    sheet: {
      width: '100%',
      alignSelf: 'center',
      flexShrink: 1,
      backgroundColor: solidSheetBg,
      ...getSheetContour(false),
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingTop: 10,
      paddingBottom: 14,
      overflow: 'hidden',
    },
    grabber: {
      ...getSheetGrabberStyle(),
      marginBottom: 12,
    },
    topRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: COLORS.bgElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
    },
    metaPillText: {
      color: COLORS.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    closeBtn: {
      ...getIconCircleStyle(34),
    },
    title: {
      color: COLORS.textPrimary,
      fontFamily: FONTS.serif,
      fontSize: 26,
      lineHeight: 31,
      fontWeight: '600',
      marginTop: 10,
      letterSpacing: -0.2,
      fontVariant: ['lining-nums'],
    },
    subtitle: {
      color: COLORS.textSecondary,
      fontSize: 12.5,
      fontWeight: '500',
      marginTop: 3,
    },
    progressCard: {
      marginTop: 14,
      marginBottom: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 15,
      backgroundColor: cardSurface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderTopColor: COLORS.borderStrong,
      gap: 9,
    },
    progressTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    progressLabel: {
      color: COLORS.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    progressCount: {
      color: COLORS.neon,
      fontSize: 12.5,
      fontWeight: '700',
      fontFamily: FONTS.mono,
      fontVariant: ['tabular-nums'],
    },
    progressTrack: {
      width: '100%',
      height: 5,
      borderRadius: 999,
      backgroundColor: COLORS.bgElevated,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
    },
    checkAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      height: 26,
      borderRadius: 999,
      backgroundColor: COLORS.bgElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderStrong,
    },
    checkAllText: {
      color: COLORS.textPrimary,
      fontSize: 11,
      fontWeight: '600',
    },
    readyBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      height: 24,
      borderRadius: 999,
      backgroundColor: 'rgba(48, 209, 88, 0.14)',
    },
    readyBadgeText: {
      color: COLORS.success,
      fontSize: 11,
      fontWeight: '600',
    },
    list: {
      flexGrow: 0,
      flexShrink: 1,
    },
    listContent: {
      gap: 8,
      paddingBottom: 10,
    },
    itemCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 11,
      paddingVertical: 12,
      paddingRight: 12,
      paddingLeft: 14,
      borderRadius: 16,
      backgroundColor: cardSurface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderTopColor: COLORS.borderStrong,
      overflow: 'hidden',
    },
    itemCardDone: {
      backgroundColor: 'rgba(48, 209, 88, 0.07)',
      borderColor: 'rgba(48, 209, 88, 0.28)',
      borderTopColor: 'rgba(48, 209, 88, 0.36)',
      paddingVertical: 10,
    },
    itemAccentBar: {
      position: 'absolute',
      left: 0,
      top: 10,
      bottom: 10,
      width: 3,
      borderTopRightRadius: 3,
      borderBottomRightRadius: 3,
      opacity: 0.85,
    },
    checkbox: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 1.5,
      borderColor: COLORS.borderStrong,
      backgroundColor: COLORS.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
      flexShrink: 0,
    },
    checkboxDone: {
      borderColor: COLORS.success,
      backgroundColor: COLORS.success,
    },
    number: {
      color: COLORS.textSecondary,
      fontSize: 12,
      fontWeight: '600',
      fontFamily: FONTS.mono,
      fontVariant: ['tabular-nums'],
    },
    itemTopLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 5,
    },
    tagPill: {
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 999,
    },
    tagText: {
      fontSize: 10.5,
      fontWeight: '600',
      letterSpacing: 0.2,
    },
    durationPill: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
      backgroundColor: COLORS.bgElevated,
    },
    durationText: {
      color: COLORS.textSecondary,
      fontSize: 10.5,
      fontWeight: '600',
      fontFamily: FONTS.mono,
      fontVariant: ['tabular-nums'],
    },
    itemTitle: {
      color: COLORS.textPrimary,
      fontSize: 14,
      fontWeight: '700',
      letterSpacing: -0.15,
    },
    itemTitleDone: {
      color: COLORS.textSecondary,
      fontWeight: '600',
    },
    itemDetail: {
      color: COLORS.textSecondary,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 4,
    },
    footer: {
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderSubtle,
      gap: 4,
    },
    startBtn: {
      minHeight: 50,
      borderRadius: 15,
      backgroundColor: COLORS.neon,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 16,
    },
    startBtnDisabled: {
      backgroundColor: COLORS.bgElevated,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    startText: {
      color: COLORS.onAccent,
      fontSize: 14,
      fontWeight: '700',
      textAlign: 'center',
    },
    startTextDisabled: {
      color: COLORS.textSecondary,
      fontWeight: '600',
    },
    cancelBtn: {
      paddingTop: 10,
      paddingBottom: 4,
      alignItems: 'center',
    },
    cancelText: {
      color: COLORS.textMuted,
      fontSize: 12.5,
      fontWeight: '600',
    },
  });
};
