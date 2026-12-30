import { SkeletonBlock, SkeletonLines } from './SkeletonBlock';
import React, { useRef, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  TrendingUp,
  X,
} from 'lucide-react-native';
import {COLORS, FONTS, getIconCircleStyle, getSheetContour, getSheetGrabberStyle, useThemeStyles, getSelectedContour } from '../constants/theme';
import { useSheetAnimation } from './ScreenReveal';
import { UserProfile } from '../types';
import {
  AiFormForecastResult,
  askAiFormForecastWithGemini,
  humanizeAiError,
  loadGeminiApiKey,
  loadGeminiModel,
} from '../utils/geminiNutrition';

type ExperienceTier = 'novice' | 'intermediate' | 'advanced';

interface Props {
  visible: boolean;
  onClose: () => void;
  profile: UserProfile;
  initialBodyFatPct?: number;
  strengths?: string[];
  focusAreas?: string[];
  strengthSummary?: string;
}

const TARGET_BF_PRESETS = [9, 11, 13, 15, 18];
const MONTHS_PRESETS: Array<{ months: number; label: string }> = [
  { months: 3, label: '+3 мес' },
  { months: 6, label: '+6 мес' },
  { months: 12, label: '+1 год' },
  { months: 24, label: '+2 года' },
  { months: 36, label: '+3 года' },
];
const CURRENT_BF_PRESETS = [12, 15, 18, 21];
const TIER_OPTIONS: Array<{ id: ExperienceTier; label: string; sub: string }> = [
  { id: 'novice', label: 'Новичок', sub: '< 1 года' },
  { id: 'intermediate', label: 'Средний', sub: '1–3 года' },
  { id: 'advanced', label: 'Опытный', sub: '3+ года' },
];

const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;

function estimateNaturalLeanGainKg(
  tier: ExperienceTier,
  months: number,
  heightCm: number,
  currentLbmKg: number
): number {
  const heightM = Math.max(1.5, heightCm / 100);
  const maxNaturalLbm = 24.2 * heightM * heightM;
  const headroom = Math.max(0.8, maxNaturalLbm - currentLbmKg);

  let remainingMonths = months;
  let curTier: ExperienceTier = tier;
  let gained = 0;

  while (remainingMonths > 0) {
    const chunk = Math.min(12, remainingMonths);
    const ratePerMonth =
      curTier === 'novice' ? 0.68 : curTier === 'intermediate' ? 0.36 : 0.17;
    gained += chunk * ratePerMonth;
    remainingMonths -= chunk;
    if (curTier === 'novice') curTier = 'intermediate';
    else if (curTier === 'intermediate') curTier = 'advanced';
  }

  return round1(Math.min(gained, headroom * 0.88));
}

function getVisualZones(targetBf: number, muscleGainKg: number) {
  const shoulderDeltaCm = round1(muscleGainKg * 1.15);
  const chestDeltaCm = round1(muscleGainKg * 0.85);
  const armDeltaCm = round1(muscleGainKg * 0.38);

  const absAndWaist =
    targetBf <= 10
      ? 'Глубокий рельеф 6 кубиков, сепарация косых и вены внизу живота; талия максимально узкая.'
      : targetBf <= 12
      ? 'Чёткие 6 кубиков без напряжения, выраженный V-конус и сухая талия — лучший баланс эстетики.'
      : targetBf <= 14
      ? 'Чёткие верхние 4 кубика, плоский живот, хороший V-конус и наполненные мышцы в одежде.'
      : targetBf <= 16
      ? 'Силуэт плотный и массивный в футболке, пресс заметен при хорошем свете/напряжении.'
      : 'Приоритет на массу и силу: объём в одежде выше, но рельеф скрыт под слоем жира.';

  const faceAndDetail =
    targetBf <= 11
      ? 'Острые скулы, чёткая линия челюсти, венозность на руках и дельтах.'
      : targetBf <= 13
      ? 'Подтянутое лицо и шея, разделение дельт и груди при пампе.'
      : targetBf <= 15
      ? 'Естественные черты лица без осунутости, плотная наполненность верха.'
      : 'Мягкие черты лица, меньше видимой сепарации плеч и рук.';

  const upperBody =
    muscleGainKg >= 6
      ? `Мощный скачок силуэта: плечи +${shoulderDeltaCm} см, грудь +${chestDeltaCm} см, руки +${armDeltaCm} см — визуально другой уровень ширины.`
      : muscleGainKg >= 3
      ? `Заметное расширение верха: плечи +${shoulderDeltaCm} см, грудь +${chestDeltaCm} см, руки +${armDeltaCm} см — выраженный атлетичный V-конус.`
      : `Уплотнение и доработка деталей: плечи +${shoulderDeltaCm} см, грудь +${chestDeltaCm} см, руки +${armDeltaCm} см.`;

  const sustainability =
    targetBf <= 9.5
      ? 'Ниже 10% жира в натураху проседают сон, либидо и силовые — это форма под пик, не на круглый год.'
      : targetBf <= 12.5
      ? 'Держится стабильно при дисциплине в питании и сне 7.5+ ч; лучший диапазон для эстетики.'
      : targetBf <= 15.5
      ? 'Комфортная зона для стабильного роста силовых, хорошего восстановления ЦНС и качественного набора.'
      : 'Легко держать и прогрессировать в весах, но выше 17–18% растёт доля жира в каждом набранном кг.';

  return { absAndWaist, faceAndDetail, upperBody, sustainability };
}

export default function FormForecastModal({
  visible,
  onClose,
  profile,
  initialBodyFatPct,
  strengths,
  focusAreas,
  strengthSummary,
}: Props) {
  const styles = useThemeStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width > 500;
  const frameHeight = Math.min(height - 24, 860);
  const frameWidth = Math.max(360, Math.min(420, Math.round((frameHeight * 9) / 16)));

  const [currentBf, setCurrentBf] = useState<number>(initialBodyFatPct || 16);
  const [targetBf, setTargetBf] = useState<number>(12);
  const [customTargetBf, setCustomTargetBf] = useState('');
  const [addMonths, setAddMonths] = useState<number>(12);
  const [tier, setTier] = useState<ExperienceTier>('intermediate');
  const [userNotes, setUserNotes] = useState('');

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiFormForecastResult | null>(null);
  const [showAiDetailed, setShowAiDetailed] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initialBodyFatPct && Number.isFinite(initialBodyFatPct)) {
      setCurrentBf(Math.max(8, Math.min(30, Math.round(initialBodyFatPct))));
    }
    setAiError(null);
  }, [visible, initialBodyFatPct]);

  const calc = useMemo(() => {
    const w = Math.max(40, profile.weight || 72);
    const hCm = Math.max(145, profile.height || 178);
    const hM = hCm / 100;

    const currentFatKg = round1(w * (currentBf / 100));
    const currentLbmKg = round1(w - currentFatKg);
    const currentFfmi = round1(currentLbmKg / (hM * hM));

    const needCut = targetBf < currentBf - 0.8;
    const rawFatToLoseAtCurLbm = needCut
      ? Math.max(0, currentFatKg - (currentLbmKg * targetBf) / (100 - targetBf))
      : 0;
    const cutWeeks = needCut ? Math.max(2, Math.ceil(rawFatToLoseAtCurLbm / 0.45)) : 0;
    const cutMonths = cutWeeks / 4.3;

    const buildMonths = Math.max(0, addMonths - cutMonths * 0.72);
    const muscleGainKg = estimateNaturalLeanGainKg(tier, buildMonths, hCm, currentLbmKg);

    const projectedLbmKg = round1(currentLbmKg + muscleGainKg);
    const projectedWeightKg = round1(projectedLbmKg / (1 - targetBf / 100));
    const projectedFatKg = round1(projectedWeightKg - projectedLbmKg);
    const fatDeltaKg = round1(projectedFatKg - currentFatKg);
    const weightDeltaKg = round1(projectedWeightKg - w);
    const projectedFfmi = round1(projectedLbmKg / (hM * hM));

    const ffmiTierLabel =
      projectedFfmi >= 23
        ? 'Элита натурала'
        : projectedFfmi >= 21.2
        ? 'Мощный атлет'
        : projectedFfmi >= 19.5
        ? 'Чёткая атлетика'
        : 'Спортивная база';

    const age = profile.age || 20;
    const bmr = 10 * w + 6.25 * hCm - 5 * age + 5;
    const maintKcal = Math.round((bmr * 1.55) / 50) * 50;
    const cutKcal = Math.max(1700, maintKcal - 400);
    const bulkKcal = maintKcal + 250;
    const proteinGrams = Math.round(projectedLbmKg * 2.2);

    const strengthGainPct = Math.round(
      Math.min(55, (muscleGainKg / Math.max(45, currentLbmKg)) * 220 + (tier === 'novice' ? 12 : 5))
    );

    const phasesSummary =
      needCut && buildMonths >= 2
        ? `Фаза 1: сушка до ${targetBf}% (~${cutWeeks} нед, ${cutKcal} ккал) → Фаза 2: сухой набор ~${Math.round(buildMonths)} мес (${bulkKcal} ккал, +0.25–0.35 кг/нед).`
        : needCut
        ? `Фокус на сушку/рекомпозицию (~${cutWeeks} нед, ${cutKcal} ккал, белок ${proteinGrams} г/д) — с удержанием рабочих весов.`
        : `Чистый контролируемый набор ${addMonths} мес (${bulkKcal} ккал, белок ${proteinGrams} г/д) с удержанием жира в коридоре ${targetBf}%.`;

    const visuals = getVisualZones(targetBf, muscleGainKg);

    return {
      currentFfmi,
      projectedWeightKg,
      projectedFfmi,
      ffmiTierLabel,
      muscleGainKg,
      fatDeltaKg,
      weightDeltaKg,
      strengthGainPct,
      phasesSummary,
      visuals,
    };
  }, [profile.weight, profile.height, profile.age, currentBf, targetBf, addMonths, tier]);

  const aiAbortRef = useRef<AbortController | null>(null);

  const handleRunAiForecast = async () => {
    if (aiBusy) { aiAbortRef.current?.abort(); return; }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    aiAbortRef.current = ctrl;
    setAiBusy(true);
    setAiError(null);
    setShowAiDetailed(false);
    try {
      const [apiKey, model] = await Promise.all([loadGeminiApiKey(), loadGeminiModel()]);
      const res = await askAiFormForecastWithGemini({
        apiKey,
        preferredModel: model,
        weightKg: profile.weight || 72,
        heightCm: profile.height || 178,
        age: profile.age || 20,
        currentBf,
        targetBf,
        addMonths,
        experienceTier: tier,
        projectedWeightKg: calc.projectedWeightKg,
        muscleGainKg: calc.muscleGainKg,
        fatDeltaKg: calc.fatDeltaKg,
        projectedFfmi: calc.projectedFfmi,
        strengths,
        focusAreas,
        strengthSummary,
        userNotes: userNotes.trim() || undefined,
        signal: ctrl?.signal,
      });
      setAiResult(res);
    } catch (err: any) {
      setAiError(humanizeAiError(err?.message || 'Не удалось рассчитать прогноз'));
    } finally {
      aiAbortRef.current = null;
      setAiBusy(false);
    }
  };

  const applyCustomBf = () => {
    const n = parseFloat(customTargetBf.replace(',', '.'));
    if (Number.isFinite(n) && n >= 7 && n <= 25) {
      setTargetBf(Math.round(n * 10) / 10);
      setCustomTargetBf('');
    }
  };

  const sheetStyle = isDesktopWeb
    ? {
        width: frameWidth,
        height: Math.round(frameHeight * 0.9),
        maxHeight: Math.round(frameHeight * 0.9),
        borderRadius: 24,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.borderStrong,
      }
    : {
        width: '100%' as const,
        flex: 1,
        marginTop: Platform.OS === 'android' ? 40 : 52,
      };

  const sheetAnim = useSheetAnimation(visible, { slideOffset: 28, onDismiss: onClose });
  if (!sheetAnim.mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1 }, sheetAnim.backdropStyle]}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, sheetStyle, sheetAnim.sheetStyle]}>
          <View style={{ paddingTop: 6, paddingBottom: 4 }} {...sheetAnim.dragHandleHandlers}>
            <View style={styles.grabber} />
          </View>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <TrendingUp size={16} color={COLORS.neon} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerTitle}>Прогноз формы</Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {profile.weight} кг, {profile.height} см, % жира и стаж
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
              <X size={17} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Controls Card */}
            <View style={styles.controlCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionLabel}>Текущий % жира</Text>
                <Text style={styles.sectionValue}>{currentBf}%</Text>
              </View>
              <View style={styles.chipRow}>
                {CURRENT_BF_PRESETS.map((bf) => {
                  const active = Math.abs(currentBf - bf) < 0.6;
                  return (
                    <TouchableOpacity
                      key={`cur_${bf}`}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => { setCurrentBf(bf); setAiResult(null); }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{bf}%</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={styles.sectionLabel}>Целевой % жира</Text>
                <Text style={[styles.sectionValue, { color: COLORS.neon }]}>{targetBf}%</Text>
              </View>
              <View style={styles.chipRow}>
                {TARGET_BF_PRESETS.map((bf) => {
                  const active = Math.abs(targetBf - bf) < 0.4;
                  return (
                    <TouchableOpacity
                      key={`tgt_${bf}`}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => { setTargetBf(bf); setAiResult(null); }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{bf}%</Text>
                    </TouchableOpacity>
                  );
                })}
                <View style={styles.customBfWrap}>
                  <TextInput
                    style={styles.customBfInput}
                    value={customTargetBf}
                    onChangeText={setCustomTargetBf}
                    keyboardType="decimal-pad"
                    placeholder="Свой"
                    placeholderTextColor={COLORS.textMuted}
                    onSubmitEditing={applyCustomBf}
                    onBlur={applyCustomBf}
                    maxLength={4}
                  />
                </View>
              </View>

              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={styles.sectionLabel}>Горизонт прогноза</Text>
                <Text style={[styles.sectionValue, { color: COLORS.neon }]}>
                  {addMonths >= 12 ? `+${round1(addMonths / 12)} г.` : `+${addMonths} мес`}
                </Text>
              </View>
              <View style={styles.chipRow}>
                {MONTHS_PRESETS.map((m) => {
                  const active = addMonths === m.months;
                  return (
                    <TouchableOpacity
                      key={`m_${m.months}`}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => { setAddMonths(m.months); setAiResult(null); }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={styles.sectionLabel}>Уровень подготовки</Text>
              </View>
              <View style={styles.chipRow}>
                {TIER_OPTIONS.map((t) => {
                  const active = tier === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.tierChip, active && styles.chipActive]}
                      onPress={() => { setTier(t.id); setAiResult(null); }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{t.label}</Text>
                      <Text style={[styles.tierSub, active && { color: COLORS.neon }]}>{t.sub}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ marginTop: 4, gap: 5 }}>
                <Text style={styles.sectionLabel}>Уточнения (необязательно)</Text>
                <TextInput
                  style={styles.notesInput}
                  value={userNotes}
                  onChangeText={setUserNotes}
                  placeholder="Напр: акцент на верх груди и спину, 3 тренировки в нед..."
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  maxLength={240}
                />
              </View>
            </View>

            {/* Instant Physiological KPIs */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Вес на финише</Text>
                <Text style={styles.kpiVal}>{calc.projectedWeightKg} кг</Text>
                <Text style={styles.kpiDelta}>
                  {calc.weightDeltaKg >= 0 ? `+${calc.weightDeltaKg}` : calc.weightDeltaKg} кг
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Мышцы / жир</Text>
                <Text style={[styles.kpiVal, { color: COLORS.success }]}>+{calc.muscleGainKg} кг</Text>
                <Text style={styles.kpiDelta}>
                  жир {calc.fatDeltaKg >= 0 ? `+${calc.fatDeltaKg}` : calc.fatDeltaKg} кг
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>FFMI</Text>
                <Text style={[styles.kpiVal, { color: COLORS.neon }]}>{calc.projectedFfmi}</Text>
                <Text style={styles.kpiDelta} numberOfLines={1}>{calc.ffmiTierLabel}</Text>
              </View>
            </View>

            {/* What Visually Improves */}
            <View style={styles.infoCard}>
              <Text style={styles.cardTitle}>Что реально улучшится</Text>
              <Text style={styles.bulletBody}>
                <Text style={styles.bulletLead}>Силуэт и объёмы: </Text>
                {calc.visuals.upperBody}
              </Text>
              <Text style={styles.bulletBody}>
                <Text style={styles.bulletLead}>Пресс и талия: </Text>
                {calc.visuals.absAndWaist}
              </Text>
              <Text style={styles.bulletBody}>
                <Text style={styles.bulletLead}>Лицо и детали: </Text>
                {calc.visuals.faceAndDetail}
              </Text>
              <Text style={styles.bulletBody}>
                <Text style={[styles.bulletLead, { color: COLORS.gold }]}>Честно по режиму: </Text>
                {calc.visuals.sustainability}
              </Text>
            </View>

            {/* Exact Requirements */}
            <View style={styles.infoCard}>
              <Text style={styles.cardTitle}>Что конкретно нужно</Text>
              <Text style={styles.bulletBody}>
                <Text style={styles.bulletLead}>План фаз: </Text>
                {calc.phasesSummary}
              </Text>
              <Text style={styles.bulletBody}>
                <Text style={styles.bulletLead}>Силовые: </Text>
                Ориентир прироста рабочих весов в базе ≈ +{calc.strengthGainPct}% при чистой технике и сне 7.5+ ч.
              </Text>
            </View>

            {/* AI Personalized Strategy Button */}
            <TouchableOpacity
              style={[styles.aiForecastBtn, aiBusy && { opacity: 0.7 }]}
              onPress={() => void handleRunAiForecast()}
              
              activeOpacity={0.85}
            >
              {aiBusy ? (
                <SkeletonBlock width={14} height={14} borderRadius={7} style={{ backgroundColor: 'rgba(0,0,0,0.28)' }} />
              ) : (
                <TrendingUp size={15} color={COLORS.onAccent} />
              )}
              <Text style={styles.aiForecastBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                {aiBusy
                  ? 'AI строит персональный прогноз…'
                  : aiResult
                  ? 'Обновить прогноз'
                  : 'Рассчитать прогноз формы'}
              </Text>
            </TouchableOpacity>

            {aiBusy && (
              <View style={{ padding: 14, borderRadius: 14, backgroundColor: COLORS.bgElevated, gap: 8 }}>
                <Text style={{ color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' }}>Считаем прогноз по динамике весов и питания…</Text>
                <SkeletonLines lines={3} />
              </View>
            )}

            {!!aiError && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{aiError}</Text>
              </View>
            )}

            {aiResult && (
              <View style={styles.aiResultCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Flame size={13} color={COLORS.neon} />
                    <Text style={[styles.cardTitle, { color: COLORS.neon, marginBottom: 0 }]}>
                      Прогноз по факту
                    </Text>
                  </View>
                  <Text style={styles.aiModelTag}>{aiResult.modelUsed}</Text>
                </View>

                <Text style={styles.aiHeadline}>{aiResult.headline}</Text>

                {aiResult.visualChanges.map((item, idx) => (
                  <View key={`vc_${idx}`} style={styles.aiDotRow}>
                    <View style={[styles.aiDot, { backgroundColor: COLORS.success }]} />
                    <Text style={[styles.bulletBody, { flex: 1 }]}>{item}</Text>
                  </View>
                ))}

                {aiResult.actionPlan.length > 0 && (
                  <View style={{ gap: 5, marginTop: 4 }}>
                    <Text style={[styles.sectionLabel, { color: COLORS.gold }]}>План действий</Text>
                    {aiResult.actionPlan.map((step, idx) => (
                      <View key={`ap_${idx}`} style={styles.aiDotRow}>
                        <View style={[styles.aiDot, { backgroundColor: COLORS.gold }]} />
                        <Text style={[styles.bulletBody, { flex: 1 }]}>{step}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <TouchableOpacity
                  style={styles.expandBtn}
                  onPress={() => setShowAiDetailed((v) => !v)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.expandBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                    {showAiDetailed ? 'Свернуть расширенный план' : 'Расширенный план (фазы, объём, риски)'}
                  </Text>
                  {showAiDetailed ? (
                    <ChevronUp size={14} color={COLORS.neon} />
                  ) : (
                    <ChevronDown size={14} color={COLORS.neon} />
                  )}
                </TouchableOpacity>

                {showAiDetailed && (
                  <View style={styles.detailedBox}>
                    <Text style={styles.bulletBody}>{aiResult.detailedPlan}</Text>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

const createStyles = () => {
  const isLightTheme =
    String(COLORS.bgDeep || '').toLowerCase().startsWith('#f') ||
    String(COLORS.bgDeep || '').toLowerCase().startsWith('#e');
  const solidSheetBg = COLORS.bgSheet;
  const solidCardBg = COLORS.bgCard;
  const solidInputBg = COLORS.bgInput;

  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    sheet: {
      backgroundColor: solidSheetBg,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      ...getSheetContour(false),
      overflow: 'hidden',
    },
    grabber: {
      ...getSheetGrabberStyle(),
      marginTop: 9,
      marginBottom: 4,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.border,
    },
    headerIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      backgroundColor: COLORS.neonDim,
      borderWidth: 1,
      borderColor: COLORS.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      color: COLORS.textPrimary,
      fontSize: 16,
      fontWeight: '700',
    },
    headerSub: {
      color: COLORS.textSecondary,
      fontSize: 11,
      marginTop: 1,
    },
    closeBtn: {
      ...getIconCircleStyle(36),
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 28,
      gap: 10,
    },
    controlCard: {
      backgroundColor: solidCardBg,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      padding: 12,
      gap: 7,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionLabel: {
      color: COLORS.textMuted,
      fontSize: 10,
      fontWeight: '600',
      letterSpacing: 0.7,
    },
    sectionValue: {
      color: COLORS.textPrimary,
      fontSize: 12,
      fontWeight: '600',
      fontFamily: FONTS.mono,
    },
    chipRow: {
      flexDirection: 'row',
      gap: 5,
    },
    chip: {
      flex: 1,
      height: 32,
      borderRadius: 9,
      backgroundColor: solidInputBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 3,
    },
    tierChip: {
      flex: 1,
      paddingVertical: 6,
      borderRadius: 9,
      backgroundColor: solidInputBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipActive: {
      ...getSelectedContour(),
    },
    chipText: {
      color: COLORS.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    chipTextActive: {
      color: COLORS.neon,
      fontWeight: '700',
    },
    tierSub: {
      color: COLORS.textMuted,
      fontSize: 10.5,
      marginTop: 1,
    },
    customBfWrap: {
      width: 46,
      height: 32,
      borderRadius: 9,
      backgroundColor: solidInputBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    customBfInput: {
      color: COLORS.textPrimary,
      fontSize: 11,
      fontWeight: '600',
      textAlign: 'center',
      paddingVertical: 0,
    },
    notesInput: {
      minHeight: 40,
      maxHeight: 80,
      borderRadius: 10,
      backgroundColor: solidInputBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: COLORS.textPrimary,
      fontSize: 12,
      lineHeight: 16,
    },
    kpiRow: {
      flexDirection: 'row',
      gap: 8,
    },
    kpiBox: {
      flex: 1,
      backgroundColor: solidCardBg,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      paddingVertical: 10,
      paddingHorizontal: 6,
      alignItems: 'center',
    },
    kpiLabel: {
      color: COLORS.textMuted,
      fontSize: 10.5,
      fontWeight: '600',
      letterSpacing: 0.4,
    },
    kpiVal: {
      color: COLORS.textPrimary,
      fontSize: 15.5,
      fontWeight: '700',
      fontFamily: FONTS.mono,
      marginTop: 3,
    },
    kpiDelta: {
      color: COLORS.textSecondary,
      fontSize: 10,
      fontWeight: '600',
      marginTop: 2,
    },
    infoCard: {
      backgroundColor: solidCardBg,
      borderRadius: 15,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      padding: 12,
      gap: 7,
    },
    cardTitle: {
      color: COLORS.textMuted,
      fontSize: 10,
      fontWeight: '600',
      letterSpacing: 0.8,
      marginBottom: 1,
    },
    bulletLead: {
      color: COLORS.textPrimary,
      fontSize: 12,
      fontWeight: '600',
    },
    bulletBody: {
      color: COLORS.textSecondary,
      fontSize: 12,
      lineHeight: 17.5,
    },
    aiForecastBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: COLORS.neon,
      borderRadius: 13,
      paddingVertical: 12,
      paddingHorizontal: 14,
    },
    aiForecastBtnText: {
      color: COLORS.onAccent,
      fontSize: 13,
      fontWeight: '700',
    },
    errBox: {
      backgroundColor: 'rgba(239, 68, 68, 0.12)',
      borderWidth: 1,
      borderColor: 'rgba(239, 68, 68, 0.35)',
      borderRadius: 11,
      padding: 10,
    },
    errText: {
      color: '#FCA5A5',
      fontSize: 12,
      lineHeight: 16,
    },
    aiResultCard: {
      backgroundColor: solidCardBg,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: 12,
      gap: 8,
    },
    aiModelTag: {
      color: COLORS.textMuted,
      fontSize: 10.5,
      fontWeight: '600',
    },
    aiHeadline: {
      color: COLORS.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 18,
    },
    aiDotRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
    },
    aiDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      marginTop: 6,
    },
    expandBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: COLORS.neonDim,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
      marginTop: 2,
    },
    expandBtnText: {
      color: COLORS.neon,
      fontSize: 11.5,
      fontWeight: '600',
    },
    detailedBox: {
      backgroundColor: solidInputBg,
      borderRadius: 11,
      padding: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.border,
    },
  });
};
