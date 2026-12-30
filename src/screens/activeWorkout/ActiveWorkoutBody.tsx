import React from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Disc,
  Minus,
  MoreHorizontal,
  Pin,
  Plus,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react-native';
import { COLORS, HIT_SLOP_SM } from '../../constants/theme';
import { extractDayFocusTitle } from '../workouts/helpers';
import { PerformedExercise, PerformedSet } from '../../types';
import { hapticSelect } from '../../utils/haptics';
import { EXERCISE_SWAPS_CATALOG } from '../../constants/defaultPrograms';
import {
  estimateOneRepMax,
  formatRestTime,
  getExerciseRecentHistory3,
  getHistoricalBest1RM,
  getHistoricalBestWorkingWeight,
  getPreviousExerciseSets,
  getProgressionAdviceForExercise,
  getSmartDoubleProgressionHint,
  detectExercisePlateau,
  inferEquipmentStep,
  inferMuscleGroup,
  playUiFeedbackSound,
} from '../../utils/calculations';
import { getJointRiskForExercise } from '../../utils/jointProtection';
import { MOTIVATIONAL_QUOTES } from '../../constants/motivationalQuotes';
import { AnimatedPressableCard } from '../../components/AnimatedPressableCard';
import { AnimatedProgressBar } from '../../components/ScreenReveal';
import { PlateCalculatorModal } from '../../components/PlateCalculatorModal';
import {
  formatWeightUnitLabel,
  LiveSetTimerText,
  RIR_CYCLE,
  SessionElapsedText,
  getStatusBadge,
} from './RestTimerHost';

export const ActiveWorkoutBody: React.FC<{ ctx: any }> = React.memo(({ ctx }) => {
  const {
    styles,
    profile,
    program,
    day,
    pastSessions,
    prefs,
    exercises: _exercises,
    elapsedSeconds,
    sessionMountMsRef,
    draftTimerRef,
    restActive,
    busyNotice,
    setBusyNotice,
    collapsedExIds,
    toggleExCollapsed,
    selectedSetByEx,
    setSelectedSetByEx: _setSelectedSetByEx,
    activeSetRunner,
    aiLoadingEx,
    aiTipByEx,
    historyStatsByEx,
    plateCalcTarget,
    setPlateCalcTarget,
    openToolsExIdx,
    setOpenToolsExIdx,
    setToolsSheetStep,
    setPendingConfirm,
    setVictoryQuoteIdx,
    setShowVictoryModal,
    onCancelSession,
    onSaveDraft,
    handleAddSet,
    handleApplyJointSafeSwap,
    handleApplyProgressionWeight,
    handleAskExerciseAi,
    handleCycleStatus,
    handleQuickCompleteNextSet,
    animate,
    showRirHint,
    setShowRirHint: _setShowRirHint,
    handleSetRir,
    handleStepValue,
    handleUndoLastSet,
    handleUpdateField,
    handleStartSetExecution,
    handleEndSetExecution,
    handleToggleSetComplete,
    handleToggleExerciseCompleted,
  } = ctx;
  const exercises = _exercises as PerformedExercise[];
  const setSelectedSetByEx = _setSelectedSetByEx as React.Dispatch<React.SetStateAction<Record<string, number>>>;
  const setShowRirHint = _setShowRirHint as React.Dispatch<React.SetStateAction<boolean>>;

  return (
    <>
      <View style={styles.hudBar}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {(() => {
            const dayIdx = Math.max(1, (program?.days || []).findIndex((d: any) => d.id === day.id) + 1);
            const cleanFocus = extractDayFocusTitle(day.title || '');
            return (
              <>
                <Text style={styles.hudDayEyebrow} numberOfLines={1}>ДЕНЬ {dayIdx}</Text>
                <Text style={styles.hudTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
                  {cleanFocus}
                </Text>
              </>
            );
          })()}
          <View style={styles.hudSubRow}>
            <Clock size={12} color={COLORS.neon} />
            <SessionElapsedText initialSeconds={elapsedSeconds} mountMs={sessionMountMsRef.current} style={styles.hudTimer} />
          </View>
        </View>

        <View style={styles.hudActions}>
          <View style={styles.hudProgressPill}>
            <Text style={styles.hudProgressText}>
              {exercises.reduce((s, e) => s + e.sets.filter((st) => st.completed).length, 0)}/
              {exercises.reduce((s, e) => s + e.sets.length, 0)}
            </Text>
          </View>
          {(() => {
            const allSetsDone = exercises.length > 0 && exercises.every((e) => e.sets.every((st) => st.completed || st.status === 'W'));
            return (
              <TouchableOpacity
                style={[styles.hudFinishBtn, allSetsDone && styles.hudFinishBtnReady]}
                activeOpacity={0.82}
                accessibilityLabel="Завершить тренировку"
                onPress={() => {
                  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                  setVictoryQuoteIdx(Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length));
                  setShowVictoryModal(true);
                }}
              >
                <CheckCircle2 size={14} color={allSetsDone ? COLORS.onAccent : COLORS.neon} />
                <Text style={[styles.hudFinishText, allSetsDone && styles.hudFinishTextReady]} numberOfLines={1}>
                  Завершить
                </Text>
              </TouchableOpacity>
            );
          })()}
          <TouchableOpacity
            style={styles.cancelBtn}
            hitSlop={8}
            activeOpacity={0.75}
            accessibilityLabel="Выйти из тренировки"
            onPress={() => setPendingConfirm({
              title: 'Выйти из тренировки?',
              message: 'Текущая сессия и её незавершённый прогресс будут сброшены.',
              confirmLabel: 'Выйти',
              onConfirm: () => { if (draftTimerRef.current) clearTimeout(draftTimerRef.current); onSaveDraft(null); onCancelSession(); setPendingConfirm(null); },
            })}
          >
            <X size={16} color={COLORS.textSecondary} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="always" removeClippedSubviews={Platform.OS === 'android'} showsVerticalScrollIndicator={false}>
        {busyNotice && (
          <View style={styles.busyToast}>
            <Shuffle size={14} color={COLORS.gold} />
            <View style={{ flex: 1 }}>
              <Text style={styles.busyToastTitle} numberOfLines={1}>{busyNotice.title}</Text>
              <Text style={styles.busyToastSub} numberOfLines={2}>{busyNotice.sub}</Text>
            </View>
            <TouchableOpacity onPress={() => setBusyNotice(null)} hitSlop={8}>
              <X size={14} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        )}
        {exercises.map((ex, exIdx) => {
          const exHist = historyStatsByEx[ex.exerciseId || ex.name];
          const smartAdvice = exHist?.advice ?? null;
          const plateauMsg = exHist?.plateau ?? null;
          const histBestWorkWeight = exHist?.bestWeight ?? 0;
          const histBest1RM = exHist?.best1RM ?? 0;
          const equipStep = inferEquipmentStep(ex.name, ex.weightLabel);
          const muscle = inferMuscleGroup(ex.name, ex.muscleGroup);
          const swapCandidates = EXERCISE_SWAPS_CATALOG[muscle] || [];
          const pinnedNote = profile.pinnedExerciseNotes?.[ex.name] || ex.note || '';
          const toolsOpen = openToolsExIdx === exIdx;

          return (
            <View
              key={ex.exerciseId}
              style={[
                styles.exCard,
                ex.isCardio && styles.exCardCardio,
              ]}
            >
              <View style={styles.exHeader}>
                <TouchableOpacity
                  style={{ flex: 1, paddingRight: 6 }}
                  onPress={() => toggleExCollapsed(ex.exerciseId)}
                  activeOpacity={0.78}
                >
                  <View style={styles.exTitleRow}>
                    <Text style={[styles.exTitle, ex.exerciseCompleted && styles.exTitleCompleted]}>
                      {exIdx + 1}. {ex.name}
                    </Text>
                    {ex.supersetGroup && (
                      <View style={styles.supersetPill}>
                        <Text style={styles.supersetText}>
                          Суперсет {ex.supersetGroup}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.exMetaRow}>
                    <Text style={styles.exMeta}>
                      {ex.isCardio ? (
                        <Text style={{ color: COLORS.success }}>
                          Режим: наклон 10–12%, скорость 4.8–5.5 км/ч, 20 мин
                        </Text>
                      ) : (
                        <>
                          Цель:{' '}
                          <Text style={styles.exMetaNeon}>{ex.targetReps}</Text>{' '}
                          {' · Отдых '}
                          {ex.restSeconds === 0
                            ? '0с'
                            : formatRestTime(ex.restSeconds)}
                        </>
                      )}
                    </Text>

                    {smartAdvice && (
                      <View style={styles.inlineAdvice}>
                        <TrendingUp
                          size={10}
                          color={smartAdvice.isWeightUp ? COLORS.gold : COLORS.neon}
                        />
                        <Text
                          style={[
                            styles.inlineAdviceText,
                            smartAdvice.isWeightUp && { color: COLORS.gold },
                          ]}
                        >
                          {smartAdvice.badge}
                        </Text>
                      </View>
                    )}
                  </View>
                  {!ex.isCardio && (() => {
                    const usualSets = exHist?.prevSets || [];
                    if (!usualSets.length) return null;
                    const repLine = usualSets.map((set: PerformedSet) => set.reps).filter(Boolean).join(' / ');
                    const weightLine = usualSets[0]?.weight ? `${usualSets[0].weight} кг` : '';
                    return <Text style={styles.usualPerformance} numberOfLines={1}>Обычно: {weightLine ? `${weightLine}, ` : ''}{repLine} повт.</Text>;
                  })()}
                </TouchableOpacity>

                <View style={styles.exHeaderRightBtns}>
                  <TouchableOpacity
                    style={[
                      styles.toolsTriggerBtn,
                      toolsOpen && styles.toolsTriggerBtnActive,
                    ]}
                    onPress={() => {
                      if (prefs.soundEnabled) playUiFeedbackSound('tap');
                      animate();
                      setToolsSheetStep('menu'); setOpenToolsExIdx(toolsOpen ? null : exIdx);
                    }}
                    accessibilityLabel="Меню упражнения"
                  >
                    <MoreHorizontal size={16} color={toolsOpen ? COLORS.onAccent : COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.exCollapseBtn}
                    onPress={() => toggleExCollapsed(ex.exerciseId)}
                    activeOpacity={0.75}
                    accessibilityLabel="Свернуть или развернуть упражнение"
                  >
                    {collapsedExIds[ex.exerciseId] ? (
                      <ChevronDown size={15} color={COLORS.textSecondary} />
                    ) : (
                      <ChevronUp size={15} color={COLORS.textSecondary} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {pinnedNote && !collapsedExIds[ex.exerciseId] ? (
                <View style={styles.pinnedNoteBar}>
                  <Pin size={10} color={COLORS.cyan} />
                  <Text style={styles.pinnedNoteText}>{pinnedNote}</Text>
                </View>
              ) : null}

              {(() => {
                const doneSets = ex.sets.filter((s) => s.completed).length;
                const totalSets = ex.sets.length;
                if (collapsedExIds[ex.exerciseId]) {
                  const pct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
                  const firstWork = ex.sets.find((s) => s.status !== 'W') || ex.sets[0];
                  return (
                    <View style={styles.collapsedWrap}>
                      <View style={styles.collapsedStrip}>
                        <View style={styles.collapsedInfoRow}>
                          <View style={[styles.collapsedCountPill, doneSets === totalSets && styles.collapsedCountPillDone]}>
                            <Text style={[styles.collapsedCountText, doneSets === totalSets && styles.collapsedCountTextDone]}>
                              {doneSets}/{totalSets}
                            </Text>
                          </View>
                          <Text style={styles.collapsedMeta} numberOfLines={1}>
                            {firstWork?.weight ? `${firstWork.weight} кг × ${firstWork.reps}` : `${ex.targetReps} повт.`}
                          </Text>
                        </View>
                        {doneSets < totalSets ? (
                          <View style={styles.collapsedActionsGroup}>

                            <AnimatedPressableCard
                              style={styles.collapsedQuickBtn}
                              onPress={() => handleQuickCompleteNextSet(exIdx)}
                              scaleTo={0.97}
                            >
                              <Check size={13} color={COLORS.onAccent} />
                              <Text style={styles.collapsedQuickBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>+1 подход</Text>
                            </AnimatedPressableCard>
                          </View>
                        ) : (
                          <View style={styles.collapsedDonePill}>
                            <Check size={12} color={COLORS.success} />
                            <Text style={styles.collapsedDoneTag}>Готово</Text>
                          </View>
                        )}
                      </View>
                      <AnimatedProgressBar
                        progress={pct / 100}
                        color={doneSets === totalSets ? COLORS.success : COLORS.neon}
                        trackStyle={styles.collapsedProgTrack}
                        fillStyle={styles.collapsedProgFill}
                      />
                    </View>
                  );
                }

                if (ex.isCardio) return null;
                const recent3 = getExerciseRecentHistory3(pastSessions, profile.id, ex.name, ex.exerciseId);
                const stepKg = inferEquipmentStep(ex.name, ex.weightLabel);
                const workSetsPlanned = ex.sets.filter((s) => s.status !== 'W' && s.status !== 'drop').length || 3;
                const hint = getSmartDoubleProgressionHint(recent3, ex.targetReps, stepKg, workSetsPlanned);
                const aiTip = aiTipByEx[ex.exerciseId];
                const isAiBusy = aiLoadingEx === ex.exerciseId;

                return (
                  <View style={styles.progStripWrap}>
                    <View style={styles.progStripRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        {recent3.length > 0 ? (
                          <Text style={styles.progHistoryText} numberOfLines={1}>
                            Последние 3: <Text style={styles.progHistoryVals}>{recent3.map((p) => p.label).join(' → ')}</Text>
                          </Text>
                        ) : (
                          <Text style={styles.progHistoryText} numberOfLines={1}>Прогрессия откроется после 1-й тренировки</Text>
                        )}
                        {hint && !(hint.kind === 'weight_up' && getJointRiskForExercise(ex.name, profile.jointFlags)) && (
                          <TouchableOpacity
                            style={[
                              styles.progHintPill,
                              hint.kind === 'weight_up' && styles.progHintPillWeightUp,
                              hint.kind === 'reps_up' && styles.progHintPillAction,
                              hint.kind === 'deload' && styles.progHintPillDeload,
                            ]}
                            onPress={() => {
                              setPendingConfirm({
                                title: 'Применить шаг веса?',
                                message: `Установить ${hint.nextWeight} кг × ${hint.nextReps} повт. для незавершённых подходов «${ex.name}»?`,
                                confirmLabel: 'Применить',
                                onConfirm: () => {
                                  handleApplyProgressionWeight(exIdx, hint.nextWeight, hint.nextReps);
                                  setPendingConfirm(null);
                                },
                              });
                            }}
                            activeOpacity={0.8}
                          >
                            <Text
                              style={[
                                styles.progHintText,
                                hint.kind === 'weight_up' && styles.progHintTextWeightUp,
                                hint.kind === 'reps_up' && styles.progHintTextAction,
                                hint.kind === 'deload' && styles.progHintTextDeload,
                              ]}
                            >
                              Применить: {hint.badgeText}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <TouchableOpacity
                        style={styles.progAiBtn}
                        onPress={() => handleAskExerciseAi(exIdx, recent3.map((p) => p.label))}
                        disabled={isAiBusy}
                        activeOpacity={0.8}
                      >
                        {isAiBusy ? (
                          <ActivityIndicator size="small" color={COLORS.neon} />
                        ) : (
                          <>
                            
                            <Text style={styles.progAiBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>AI</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                    {aiTip ? <Text style={styles.progAiTipText}>{aiTip}</Text> : null}
                  </View>
                );
              })()}

              {(() => {
                const jointRisk = !ex.isCardio ? getJointRiskForExercise(ex.name, profile.jointFlags) : null;
                if (!jointRisk) return null;
                return (
                  <View style={styles.jointWarnBar}>
                    <ShieldAlert size={14} color="#F59E0B" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.jointWarnTitle}>
                        Защита ({jointRisk.jointLabel}): {jointRisk.reason}
                      </Text>
                      <Text style={styles.jointWarnSub} numberOfLines={2}>
                        Безопаснее: {jointRisk.safeAlternative}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.jointSwapBtn}
                      onPress={() => handleApplyJointSafeSwap(exIdx, jointRisk.safeAlternative)}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.jointSwapBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Заменить</Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}

              {plateauMsg ? (
                <View style={styles.plateauBar}>
                  <AlertTriangle size={11} color={COLORS.gold} />
                  <Text style={styles.plateauText}>{plateauMsg}</Text>
                </View>
              ) : null}

              {!collapsedExIds[ex.exerciseId] && (() => {
                const firstPendingIdx = ex.sets.findIndex((s) => !s.completed);
                const manualIdx = selectedSetByEx[ex.exerciseId];
                const activeSetIdx =
                  manualIdx !== undefined && manualIdx >= 0 && manualIdx < ex.sets.length
                    ? manualIdx
                    : firstPendingIdx >= 0
                    ? firstPendingIdx
                    : ex.sets.length - 1;

                return ex.sets.map((st, setIdx) => {
                  const badge = getStatusBadge(st.status);
                  const isCurrentSet = setIdx === activeSetIdx;
                  const wNum = parseFloat(st.weight.replace(',', '.')) || 0;
                  const rNum = parseFloat(st.reps.replace(',', '.')) || 0;
                  const effectiveWeight = wNum + (ex.usesBodyweight ? (ex.bodyWeightAtSession || profile.weight) : 0);
                  const live1RM = !ex.isCardio && st.status !== 'W' ? estimateOneRepMax(effectiveWeight, rNum) : 0;
                  const isLivePR =
                    !ex.isCardio &&
                    st.status !== 'W' &&
                    st.status !== 'drop' &&
                    ((histBestWorkWeight > 0 && effectiveWeight > histBestWorkWeight + 0.05) || (histBest1RM > 0 && live1RM > histBest1RM + 0.5));
                  const isSetRunning =
                    activeSetRunner &&
                    activeSetRunner.exIdx === exIdx &&
                    activeSetRunner.setIdx === setIdx;

                  // Compact 1-line row for non-current sets
                  if (!isCurrentSet) {
                    return (
                      <TouchableOpacity
                        key={st.id}
                        style={[styles.compactSetRow, st.completed && styles.compactSetRowDone]}
                        onPress={() => setSelectedSetByEx((p) => ({ ...p, [ex.exerciseId]: setIdx }))}
                        activeOpacity={0.78}
                      >
                        <Text style={[styles.compactSetNum, st.completed && { color: COLORS.success }]}>
                          #{st.setNumber}
                        </Text>
                        <Text style={styles.compactSetVal} numberOfLines={1}>
                          {st.weight || '0'} кг × {st.reps || '0'}
                          {!ex.isCardio && prefs.showRirSelector ? `  RIR ${(st.rir ?? 1) >= 3 ? '3+' : (st.rir ?? 1)}` : ''}
                        </Text>
                        {st.completed ? (
                          <Check size={14} color={COLORS.success} />
                        ) : (
                          <Text style={styles.compactSetPending}>В очереди</Text>
                        )}
                      </TouchableOpacity>
                    );
                  }

                  return (
                    <View
                      key={st.id}
                      style={[
                        styles.setCard,
                        isSetRunning && styles.setCardRunning,
                        st.completed && styles.setCardCompleted,
                      ]}
                    >
                      <View style={styles.setTopMeta}>
                        <TouchableOpacity
                          style={[styles.statusBadge, { backgroundColor: badge.bg }]}
                          onPress={() => handleCycleStatus(exIdx, setIdx)}
                          activeOpacity={0.78}
                        >
                          <Text style={[styles.statusBadgeText, { color: badge.color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                            #{st.setNumber} {ex.isCardio ? 'Кардио' : badge.label}
                          </Text>
                        </TouchableOpacity>

                        <View style={styles.setMetaInlineGroup}>
                          {!ex.isCardio && !!(st.prevWeight && st.prevReps) && (
                            <TouchableOpacity
                              style={styles.prevTouch}
                              onPress={() => {
                                handleUpdateField(exIdx, setIdx, 'weight', st.prevWeight!);
                                handleUpdateField(exIdx, setIdx, 'reps', st.prevReps!);
                              }}
                            >
                              <Text style={styles.prevLabel} numberOfLines={1}>
                                Прошл <Text style={styles.prevValBold}>{st.prevWeight}×{st.prevReps}</Text>
                              </Text>
                            </TouchableOpacity>
                          )}
                          {isSetRunning && (
                            <LiveSetTimerText
                              startedAtMs={activeSetRunner.startedAtMs}
                              style={styles.setInlineStatAccent}
                            />
                          )}
                          {isLivePR && (
                            <View style={styles.prBadge}>
                              <Trophy size={9} color="#050A14" />
                              <Text style={styles.prBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>PR</Text>
                            </View>
                          )}
                        </View>

                        {!ex.isCardio && (
                          <TouchableOpacity
                            style={styles.plateBtn}
                            activeOpacity={0.78}
                            onPress={() =>
                              setPlateCalcTarget({
                                exIdx,
                                setIdx,
                                weight: wNum || 60,
                              })
                            }
                          >
                            <Disc size={14} color={COLORS.neon} />
                          </TouchableOpacity>
                        )}
                      </View>

                      <View style={styles.setControlsRow}>
                        <View style={styles.stepperBox}>
                          <TouchableOpacity
                            style={styles.stepButton}
                            onPress={() => handleStepValue(exIdx, setIdx, 'weight', ex.isCardio ? -1 : -equipStep)}
                          >
                            <Minus size={14} color={COLORS.textSecondary} />
                          </TouchableOpacity>
                          <View style={styles.inputWrap}>
                            <TextInput
                              style={styles.numInput}
                              value={st.weight}
                              onChangeText={(v) => handleUpdateField(exIdx, setIdx, 'weight', v)}
                              keyboardType="numeric"
                              placeholder="0"
                              placeholderTextColor={COLORS.textMuted}
                            />
                            <Text style={styles.unitSub}>
                              {ex.isCardio ? 'Наклон %' : formatWeightUnitLabel(ex.weightLabel)}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.stepButton}
                            onPress={() => handleStepValue(exIdx, setIdx, 'weight', ex.isCardio ? 1 : equipStep)}
                          >
                            <Plus size={14} color={COLORS.neon} />
                          </TouchableOpacity>
                        </View>

                        <View style={styles.stepperBox}>
                          <TouchableOpacity
                            style={styles.stepButton}
                            onPress={() => handleStepValue(exIdx, setIdx, 'reps', -1)}
                          >
                            <Minus size={14} color={COLORS.textSecondary} />
                          </TouchableOpacity>
                          <View style={styles.inputWrap}>
                            <TextInput
                              style={styles.numInput}
                              value={st.reps}
                              onChangeText={(v) => handleUpdateField(exIdx, setIdx, 'reps', v)}
                              keyboardType="numeric"
                              placeholder="0"
                              placeholderTextColor={COLORS.textMuted}
                            />
                            <Text style={styles.unitSub}>
                              {ex.isCardio ? 'Минут' : 'Повт'}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.stepButton}
                            onPress={() => handleStepValue(exIdx, setIdx, 'reps', 1)}
                          >
                            <Plus size={14} color={COLORS.neon} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Visible RIR 0 / 1 / 2 / 3+ buttons */}
                      {prefs.showRirSelector && !ex.isCardio && (
                        <>
                          <View style={styles.rirRowBar}>
                            <View style={styles.rirLabelWrap}>
                              <Text style={styles.rirRowLabel}>Запас (RIR)</Text>
                              <TouchableOpacity
                                style={[styles.rirHelpBtn, showRirHint && styles.rirHelpBtnActive]}
                                onPress={() => { hapticSelect(); setShowRirHint((v) => !v); }}
                                hitSlop={HIT_SLOP_SM}
                                activeOpacity={0.75}
                                accessibilityRole="button"
                                accessibilityLabel="Что такое RIR"
                              >
                                <Text style={[styles.rirHelpBtnText, showRirHint && styles.rirHelpBtnTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>?</Text>
                              </TouchableOpacity>
                            </View>
                            <View style={styles.rirBtnsGroup}>
                              {([0, 1, 2, 3] as number[]).map((val) => {
                                const curRir = st.rir ?? 1;
                                const active = val === 3 ? curRir >= 3 : curRir === val;
                                return (
                                  <TouchableOpacity
                                    key={val}
                                    style={[styles.rirPillBtn, active && styles.rirPillBtnActive]}
                                    onPress={() => handleSetRir(exIdx, setIdx, val)}
                                    activeOpacity={0.8}
                                  >
                                    <Text style={[styles.rirPillText, active && styles.rirPillTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                                      {val === 3 ? '3+' : String(val)}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          </View>
                          {showRirHint && (
                            <Text style={styles.rirHintLine}>
                              Сколько повторов в запасе: 0 — до отказа · 1–2 — рабочий · 3+ — легко
                            </Text>
                          )}
                        </>
                      )}
                    </View>
                  );
                });
              })()}

              {!collapsedExIds[ex.exerciseId] && !ex.isCardio && (() => {
                const doneCnt = ex.sets.filter((s) => s.completed).length;
                const hasPending = ex.sets.some((s) => !s.completed);
                return (
                  <View style={styles.cardBottomActionGroup}>
                    <View style={styles.setPrimaryRow}>
                      {hasPending && (
                        <AnimatedPressableCard
                          scaleTo={0.95}
                          style={styles.setDoneBigBtn}
                          onPress={() => handleQuickCompleteNextSet(exIdx)}
                        >
                          <Check size={16} color={COLORS.onAccent} />
                          <Text style={styles.setDoneBigBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Подход готов</Text>
                        </AnimatedPressableCard>
                      )}
                      {doneCnt > 0 && (
                        <TouchableOpacity
                          style={styles.undoSetBtn}
              hitSlop={HIT_SLOP_SM}
                          onPress={() => handleUndoLastSet(exIdx)}
                          activeOpacity={0.8}
                        >
                          <RotateCcw size={14} color={COLORS.textSecondary} />
                          <Text style={styles.undoSetBtnText} numberOfLines={1}>Отменить</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.addSetBtn}
                      onPress={() => handleAddSet(exIdx)}
                    >
                      <Plus size={13} color={COLORS.textSecondary} />
                      <Text style={styles.addSetText}>Добавить подход</Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}
            </View>
          );
        })}
      </ScrollView>

      {plateCalcTarget && (
        <PlateCalculatorModal
          visible={true}
          targetWeight={plateCalcTarget.weight}
          exerciseName={exercises[plateCalcTarget.exIdx]?.name || 'Штанга'}
          onApplyWeight={(w) =>
            handleUpdateField(
              plateCalcTarget.exIdx,
              plateCalcTarget.setIdx,
              'weight',
              String(w)
            )
          }
          onClose={() => setPlateCalcTarget(null)}
        />
      )}



    </>
  );
});
