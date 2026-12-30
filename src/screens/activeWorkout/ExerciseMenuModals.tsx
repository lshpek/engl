import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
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
} from 'react-native';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pin,
  Plus,
  RefreshCw,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, getSheetContour } from '../../constants/theme';
import { PerformedExercise } from '../../types';
import { EXERCISE_SWAPS_CATALOG } from '../../constants/defaultPrograms';
import { MOTIVATIONAL_QUOTES } from '../../constants/motivationalQuotes';
import { inferMuscleGroup, playUiFeedbackSound } from '../../utils/calculations';
import { calculateSessionVolume } from '../../utils/analytics';
import { getExerciseTechniqueGuide } from '../../utils/exerciseTechniqueDb';
import { getRankedExerciseSwaps } from '../../utils/exerciseSwapHierarchy';
import { WorkoutVictoryModal } from '../../components/WorkoutVictoryModal';
import { PILL_EASE, ScalePressable, SlidingSegmentBar } from '../../components/MotionPrimitives';

export const ExerciseMenuModals: React.FC<{ ctx: any }> = React.memo(({ ctx }) => {
  const {
    styles,
    profile,
    program,
    day,
    prefs,
    exercises: _exercises,
    toolsSheetAnim,
    toolsSheetStep,
    setToolsSheetStep,
    openToolsExIdx,
    setOpenToolsExIdx,
    lastToolsExIdxRef,
    editingNoteExIdx,
    setEditingNoteExIdx,
    noteDraftText,
    setNoteDraftText,
    openTechExIds,
    setOpenTechExIds: _setOpenTechExIds,
    swapScopeByEx,
    setSwapScopeByEx: _setSwapScopeByEx,
    swapModeByEx,
    setSwapModeByEx: _setSwapModeByEx,
    customSwapInputByEx,
    setCustomSwapInputByEx: _setCustomSwapInputByEx,
    swapAiBusyKey,
    swapAiEval,
    setSwapAiEval,
    handleSavePinnedNote,
    handleInsertWarmupSets,
    handleAddSet,
    handleDeleteSet,
    handleMarkEquipmentBusy,
    handleSwapExercise,
    handleEvaluateSwapAi,
    victoryAnim,
    victoryQuoteIdx,
    setShowVictoryModal,
    getCurrentElapsedSeconds,
    handleFinish,
  } = ctx;

  const stepAnim = useRef(new Animated.Value(1)).current;
  const stepDirRef = useRef<number>(1);
  const prevStepRef = useRef<string>(toolsSheetStep);
  useEffect(() => {
    if (prevStepRef.current !== toolsSheetStep) {
      stepDirRef.current = toolsSheetStep === 'swap' ? 1 : -1;
      prevStepRef.current = toolsSheetStep;
      stepAnim.setValue(0);
      Animated.timing(stepAnim, {
        toValue: 1,
        duration: 200,
        easing: PILL_EASE,
        useNativeDriver: true,
      }).start();
    }
  }, [toolsSheetStep, stepAnim]);
  const exercises = _exercises as PerformedExercise[];
  const setOpenTechExIds = _setOpenTechExIds as React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  const setSwapScopeByEx = _setSwapScopeByEx as React.Dispatch<React.SetStateAction<Record<string, 'today' | 'program'>>>;
  const setSwapModeByEx = _setSwapModeByEx as React.Dispatch<React.SetStateAction<Record<string, 'remaining' | 'all'>>>;
  const setCustomSwapInputByEx = _setCustomSwapInputByEx as React.Dispatch<React.SetStateAction<Record<string, string>>>;

  return (
    <>
      {toolsSheetAnim.mounted && (
      <Modal
        visible
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => { setOpenToolsExIdx(null); setToolsSheetStep('menu'); }}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Animated.View style={[styles.toolsSheetBackdrop, toolsSheetAnim.backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => { setOpenToolsExIdx(null); setToolsSheetStep('menu'); }}
          />
          {(() => {
            const exIdx = openToolsExIdx ?? lastToolsExIdxRef.current;
            if (exIdx === null || !exercises[exIdx]) return null;
            const ex = exercises[exIdx];
            const pinnedNote = profile.pinnedExerciseNotes?.[ex.name] || '';
            const swapCandidates = EXERCISE_SWAPS_CATALOG[ex.name] || [];
            const doneCnt = ex.sets.filter((s) => s.completed).length;
            const remCnt = ex.sets.filter((s) => !s.completed).length;
            const canSplit = doneCnt > 0 && remCnt > 0;
            const curMode: 'all' | 'remaining' = swapModeByEx[ex.exerciseId] ?? (canSplit ? 'remaining' : 'all');
            const curScope: 'today' | 'program' = swapScopeByEx[ex.exerciseId] || 'today';
            const rankedCands = getRankedExerciseSwaps({
              currentExerciseName: ex.name,
              muscleGroup: ex.muscleGroup,
              workoutExerciseNames: exercises.map((e) => e.name),
              extraCandidates: swapCandidates,
              goal: profile.goal,
              jointFlags: profile.jointFlags,
              limit: 6,
            });
            const guide = getExerciseTechniqueGuide(ex.name, inferMuscleGroup(ex.name, ex.muscleGroup));

            return (
              <Animated.View style={[styles.toolsSheetCard, toolsSheetAnim.sheetStyle]}>
                <View {...toolsSheetAnim.dragHandleHandlers}>
                  <View style={styles.toolsSheetGrabber} />
                </View>
                <View style={styles.toolsSheetHeader} {...toolsSheetAnim.dragHandleHandlers}>
                  {toolsSheetStep === 'swap' ? (
                    <TouchableOpacity
                      style={styles.toolsSheetBackBtn}
                      onPress={() => setToolsSheetStep('menu')}
                      activeOpacity={0.78}
                      accessibilityLabel="Назад"
                    >
                      <ChevronLeft size={19} color={COLORS.textPrimary} />
                    </TouchableOpacity>
                  ) : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.toolsSheetEyebrow}>
                      {toolsSheetStep === 'swap' ? 'Замена упражнения' : 'Меню упражнения'}
                    </Text>
                    <Text style={styles.toolsSheetTitle} numberOfLines={1}>{ex.name}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.toolsSheetCloseBtn}
                    onPress={() => { setOpenToolsExIdx(null); setToolsSheetStep('menu'); }}
                  >
                    <X size={17} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.toolsSheetScroll}
                  contentContainerStyle={styles.toolsSheetContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  <Animated.View
                    style={{
                      opacity: stepAnim,
                      transform: [
                        {
                          translateX: stepAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [stepDirRef.current * 24, 0],
                          }),
                        },
                      ],
                    }}
                  >
                  {toolsSheetStep === 'menu' ? (
                    <>
                      {!ex.isCardio && (
                        <ScalePressable
                          contentStyle={styles.toolsSheetPrimaryRow}
                          onPress={() => setToolsSheetStep('swap')}
                          scaleTo={0.98}
                        >
                          <View style={styles.toolsSheetPrimaryIconWrap}>
                            <RefreshCw size={17} color="#EFECE6" />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.toolsSheetPrimaryRowText}>Заменить упражнение</Text>
                            <Text style={styles.toolsSheetPrimarySub}>Подобрать аналог или спросить AI</Text>
                          </View>
                          <ChevronRight size={18} color="rgba(239, 236, 230, 0.45)" />
                        </ScalePressable>
                      )}

                      <View style={styles.toolsActionsRow}>
                        <ScalePressable
                          style={{ width: '48.5%' }}
                          contentStyle={styles.toolActionChip}
                          scaleTo={0.98}
                          onPress={() => { handleAddSet(exIdx); setOpenToolsExIdx(null); }}
                        >
                          <View style={styles.toolActionIconBadge}>
                            <Plus size={14} color="#EFECE6" />
                          </View>
                          <Text style={styles.toolActionText} numberOfLines={1}>Добавить сет</Text>
                        </ScalePressable>

                        {prefs.showWarmupBuilder && !ex.isCardio && (
                          <ScalePressable
                            style={{ width: '48.5%' }}
                            contentStyle={styles.toolActionChip}
                            scaleTo={0.98}
                            onPress={() => { handleInsertWarmupSets(exIdx); setOpenToolsExIdx(null); }}
                          >
                            <View style={styles.toolActionIconBadge}>
                              <Flame size={14} color="#EFECE6" />
                            </View>
                            <Text style={styles.toolActionText} numberOfLines={1}>+3 разминочных</Text>
                          </ScalePressable>
                        )}

                        {!ex.isCardio && (
                          <ScalePressable
                            style={{ width: '48.5%' }}
                            contentStyle={styles.toolActionChip}
                            scaleTo={0.98}
                            onPress={() => { handleMarkEquipmentBusy(exIdx); setOpenToolsExIdx(null); }}
                          >
                            <View style={styles.toolActionIconBadge}>
                              <Shuffle size={14} color="#EFECE6" />
                            </View>
                            <Text style={styles.toolActionText} numberOfLines={1}>Тренажёр занят</Text>
                          </ScalePressable>
                        )}

                        <ScalePressable
                          style={{ width: '48.5%' }}
                          contentStyle={[styles.toolActionChip, editingNoteExIdx === exIdx && styles.toolActionChipActive]}
                          scaleTo={0.98}
                          onPress={() => {
                            setNoteDraftText(pinnedNote);
                            setEditingNoteExIdx(editingNoteExIdx === exIdx ? null : exIdx);
                          }}
                        >
                          <View style={styles.toolActionIconBadge}>
                            <Pin size={14} color="#EFECE6" />
                          </View>
                          <Text style={styles.toolActionText} numberOfLines={1}>{pinnedNote ? 'Изменить заметку' : 'Заметка'}</Text>
                        </ScalePressable>
                      </View>

                      {!ex.isCardio && (
                        <ScalePressable
                          contentStyle={[styles.toolFullRowBtn, openTechExIds[ex.exerciseId] && styles.toolActionChipActive]}
                          scaleTo={0.98}
                          onPress={() => setOpenTechExIds((prev) => ({ ...prev, [ex.exerciseId]: !prev[ex.exerciseId] }))}
                        >
                          <View style={styles.toolActionIconBadge}>
                            <BookOpen size={14} color="#EFECE6" />
                          </View>
                          <Text style={[styles.toolActionText, { flex: 1 }]} numberOfLines={1}>Техника и ошибки</Text>
                          <ChevronRight size={17} color="rgba(239, 236, 230, 0.45)" />
                        </ScalePressable>
                      )}

                      {openTechExIds[ex.exerciseId] && (
                        <View style={styles.techGuideBox}>
                          <Text style={styles.techGuideTitle}>Техника</Text>
                          {guide.cues.map((c, ci) => (
                            <View key={`c_${ci}`} style={styles.techGuideRow}>
                              <View style={styles.techGuideDot} />
                              <Text style={styles.techGuideText}>{c}</Text>
                            </View>
                          ))}
                          <Text style={[styles.techGuideTitle, { color: COLORS.danger, marginTop: 4 }]}>Частые ошибки</Text>
                          {guide.mistakes.map((m, mi) => (
                            <View key={`m_${mi}`} style={styles.techGuideRow}>
                              <View style={[styles.techGuideDot, { backgroundColor: COLORS.danger }]} />
                              <Text style={styles.techGuideText}>{m}</Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {editingNoteExIdx === exIdx && (
                        <View style={styles.noteEditRow}>
                          <TextInput
                            style={styles.noteInput}
                            value={noteDraftText}
                            onChangeText={setNoteDraftText}
                            placeholder="Напр: скамья 30°, рукоять узкая"
                            placeholderTextColor={COLORS.textMuted}
                          />
                          <TouchableOpacity style={styles.noteSaveBtn} onPress={() => handleSavePinnedNote(ex.name)}>
                            <Text style={styles.noteSaveText}>ОК</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {ex.sets.length > 1 && (
                        <ScalePressable
                          contentStyle={styles.toolDangerFullBtn}
                          scaleTo={0.98}
                          onPress={() => { handleDeleteSet(exIdx, ex.sets.length - 1); setOpenToolsExIdx(null); }}
                        >
                          <Trash2 size={15} color="#F87171" />
                          <Text style={styles.toolDangerFullText}>Удалить сет #{ex.sets.length}</Text>
                        </ScalePressable>
                      )}
                    </>
                  ) : (
                    <>
                      <SlidingSegmentBar
                        items={[
                          { id: 'today' as const, label: 'Только сегодня' },
                          { id: 'program' as const, label: 'В программе' },
                        ]}
                        activeId={curScope}
                        onSelect={(sc) => setSwapScopeByEx((p) => ({ ...p, [ex.exerciseId]: sc }))}
                        containerStyle={styles.swapModeToggle}
                        pillStyle={styles.swapModeBtnActive}
                        btnStyle={styles.swapModeBtn}
                        textStyle={styles.swapModeText}
                        activeTextStyle={styles.swapModeTextActive}
                      />

                      {canSplit && (
                        <SlidingSegmentBar
                          items={[
                            { id: 'remaining' as const, label: `Только остаток (${remCnt} сет.)` },
                            { id: 'all' as const, label: 'Всё упражнение' },
                          ]}
                          activeId={curMode}
                          onSelect={(md) => setSwapModeByEx((p) => ({ ...p, [ex.exerciseId]: md }))}
                          containerStyle={styles.swapModeToggle}
                          pillStyle={styles.swapModeBtnActive}
                          btnStyle={styles.swapModeBtn}
                          textStyle={styles.swapModeText}
                          activeTextStyle={styles.swapModeTextActive}
                        />
                      )}

                      <View style={styles.customSwapBox}>
                        <View style={styles.customSwapIcon}>
                          <Plus size={14} color="#EFECE6" />
                        </View>
                        <TextInput
                          style={styles.customSwapInput}
                          value={customSwapInputByEx[ex.exerciseId] || ''}
                          onChangeText={(txt) => setCustomSwapInputByEx((p) => ({ ...p, [ex.exerciseId]: txt }))}
                          placeholder="Своё упражнение..."
                          placeholderTextColor={COLORS.textMuted}
                          returnKeyType="done"
                          onSubmitEditing={() => {
                            const raw = (customSwapInputByEx[ex.exerciseId] || '').trim();
                            if (raw.length < 2) return;
                            setCustomSwapInputByEx((p) => ({ ...p, [ex.exerciseId]: '' }));
                            setToolsSheetStep('menu');
                            handleSwapExercise(exIdx, raw, curMode, true);
                          }}
                        />
                        <TouchableOpacity
                          style={styles.customSwapSubmitBtn}
                          onPress={() => {
                            const raw = (customSwapInputByEx[ex.exerciseId] || '').trim();
                            if (raw.length >= 2) {
                              setCustomSwapInputByEx((p) => ({ ...p, [ex.exerciseId]: '' }));
                              setToolsSheetStep('menu');
                              handleSwapExercise(exIdx, raw, curMode, true);
                              return;
                            }
                            const topCand = rankedCands[0]?.name;
                            if (topCand) void handleEvaluateSwapAi(exIdx, topCand, curMode);
                          }}
                          activeOpacity={0.82}
                        >
                          {swapAiBusyKey && swapAiBusyKey.startsWith(`${exIdx}::`) ? (
                            <ActivityIndicator size="small" color="#EFECE6" />
                          ) : (
                            <Text style={styles.customSwapSubmitText}>KALOS AI</Text>
                          )}
                        </TouchableOpacity>
                      </View>

                      <View style={styles.swapList}>
                        {rankedCands.map((item) => {
                          const cand = item.name;
                          return (
                            <ScalePressable
                              key={cand}
                              contentStyle={[styles.swapUnifiedCard, item.isTop && styles.swapUnifiedCardTop]}
                              scaleTo={0.98}
                              onPress={() => { setToolsSheetStep('menu'); handleSwapExercise(exIdx, cand, curMode); }}
                            >
                              <View style={[styles.swapRankCircle, item.isTop && styles.swapRankCircleTop]}>
                                <Text style={[styles.swapRankNum, item.isTop && styles.swapRankNumTop]}>{item.rank}</Text>
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <Text style={[styles.swapUnifiedName, { flexShrink: 1 }]} numberOfLines={2}>{cand}</Text>
                                  {item.isTop && (
                                    <View style={styles.swapTopBadge}>
                                      <Text style={styles.swapTopBadgeText}>Топ</Text>
                                    </View>
                                  )}
                                </View>
                              </View>
                              <ChevronRight size={17} color="rgba(239, 236, 230, 0.35)" />
                            </ScalePressable>
                          );
                        })}
                      </View>

                      {swapAiEval && swapAiEval.exIdx === exIdx && (
                        <View style={styles.swapAiVerdictBox}>
                          <View style={styles.swapAiVerdictHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                              
                              <Text style={styles.swapAiVerdictTitle} numberOfLines={1}>Оценка: {swapAiEval.cand}</Text>
                            </View>
                            <TouchableOpacity onPress={() => setSwapAiEval(null)} style={styles.swapAiCloseBtn}>
                              <X size={13} color={COLORS.textSecondary} />
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.swapAiVerdictText}>{swapAiEval.text}</Text>
                          <TouchableOpacity
                            style={styles.swapAiApplyBtn}
                            onPress={() => { setToolsSheetStep('menu'); handleSwapExercise(exIdx, swapAiEval.cand, curMode); }}
                            activeOpacity={0.82}
                          >
                            <RefreshCw size={11} color={COLORS.onAccent} />
                            <Text style={styles.swapAiApplyText}>
                              {curMode === 'remaining' && canSplit ? `Перенести остаток (${remCnt} сет.) сюда` : 'Заменить упражнение'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  )}
                  </Animated.View>
                </ScrollView>
              </Animated.View>
            );
          })()}
        </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
      )}

      <WorkoutVictoryModal
        mounted={victoryAnim.mounted}
        backdropStyle={victoryAnim.backdropStyle}
        sheetStyle={victoryAnim.sheetStyle}
        dayTitle={day.title}
        durationMinutes={Math.max(1, Math.round(getCurrentElapsedSeconds() / 60))}
        totalVolumeKg={Math.round(calculateSessionVolume(exercises, profile.weight))}
        completedSetsCount={exercises.reduce((s, e) => s + e.sets.filter((st) => st.completed).length, 0)}
        quoteText={(MOTIVATIONAL_QUOTES[victoryQuoteIdx] || MOTIVATIONAL_QUOTES[0]).text}
        onCancel={() => setShowVictoryModal(false)}
        onConfirmSave={() => {
          if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setShowVictoryModal(false);
          handleFinish();
        }}
      />
    </>
  );
});
