import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MoreHorizontal,
  FileSpreadsheet,
  Heart,
  Layers,
  Play,
  Plus,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react-native';
import { COLORS, getSelectedContour } from '../../constants/theme';
import { hapticSelect } from '../../utils/haptics';
import { POST_WORKOUT_MEMO_DAYS, POST_WORKOUT_MEMO_REST } from '../../constants/defaultPrograms';
import {
  formatRestTime,
  getPreviousExerciseSets,
  playUiFeedbackSound,
} from '../../utils/calculations';
import { AnimatedPressableCard } from '../../components/AnimatedPressableCard';
import { AnimatedChevron, configureAccordionLayout, SlidingSegmentBar } from '../../components/MotionPrimitives';
import {
  ProgramTemplate,
  WorkoutDayTemplate,
  WorkoutSessionLog,
} from '../../types';
import { extractDayFocusTitle, formatExerciseLoad } from './helpers';

export interface ProgramDaysListProps {
  styles: any;
  programs: ProgramTemplate[];
  activeProgram: ProgramTemplate | undefined;
  activeProfileId: string;
  sessions: WorkoutSessionLog[];
  completedThisWeek: Set<string>;
  cardioEnabled: boolean;
  animateLayout: () => void;
  showSheetImport: boolean;
  setShowSheetImport: (v: boolean) => void;
  importProgName: string;
  setImportProgName: (s: string) => void;
  importSheetText: string;
  setImportSheetText: (s: string) => void;
  importStatus: string | null;
  isImporting: boolean;
  parsedPreview: any;
  visionApiKey: string;
  saveVisionKey: (k: string) => void;
  ocrAbortRef: React.MutableRefObject<AbortController | null>;
  handleImportFile: (mode: 'table' | 'photo') => void | Promise<void>;
  handleConfirmSheetImport: () => void;
  showNewProgramForm: boolean;
  setShowNewProgramForm: (v: boolean) => void;
  newProgName: string;
  setNewProgName: (s: string) => void;
  newProgDesc: string;
  setNewProgDesc: (s: string) => void;
  handleCreateProgram: () => void;
  setSelectedProgramId: (id: string) => void;
  handleDeleteProgram: (program: ProgramTemplate) => void;
  showNewDayForm: boolean;
  setShowNewDayForm: (v: boolean) => void;
  newDayTitle: string;
  setNewDayTitle: (s: string) => void;
  handleAddDayToProgram: () => void;
  editingDayId: string | null;
  setEditingDayId: (id: string | null) => void;
  handleDeleteDay: (dayId: string, dayTitle: string) => void;
  handleMoveExercise: (dayId: string, index: number, direction: 'up' | 'down') => void;
  handleDeleteExercise: (dayId: string, exId: string, exName: string) => void;
  newExName: string;
  setNewExName: (s: string) => void;
  newExSets: string;
  setNewExSets: (s: string) => void;
  newExReps: string;
  setNewExReps: (s: string) => void;
  newExRest: string;
  setNewExRest: (s: string) => void;
  handleAddExercise: (dayId: string) => void;
  prepareSessionDay: (day: WorkoutDayTemplate) => WorkoutDayTemplate;
  setPendingWarmup: (val: { program: ProgramTemplate; day: WorkoutDayTemplate } | null) => void;
  memoExpanded: boolean;
  setMemoExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  memoDayIdx: number;
  setMemoDayIdx: (i: number) => void;
  memoChecked: Record<string, boolean>;
  setMemoChecked: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

export const ProgramDaysList: React.FC<ProgramDaysListProps> = React.memo(({
  styles,
  programs,
  activeProgram,
  activeProfileId,
  sessions,
  completedThisWeek,
  cardioEnabled,
  animateLayout,
  showSheetImport,
  setShowSheetImport,
  importProgName,
  setImportProgName,
  importSheetText,
  setImportSheetText,
  importStatus,
  isImporting,
  parsedPreview,
  visionApiKey,
  saveVisionKey,
  ocrAbortRef,
  handleImportFile,
  handleConfirmSheetImport,
  showNewProgramForm,
  setShowNewProgramForm,
  newProgName,
  setNewProgName,
  newProgDesc,
  setNewProgDesc,
  handleCreateProgram,
  setSelectedProgramId,
  handleDeleteProgram,
  showNewDayForm,
  setShowNewDayForm,
  newDayTitle,
  setNewDayTitle,
  handleAddDayToProgram,
  editingDayId,
  setEditingDayId,
  handleDeleteDay,
  handleMoveExercise,
  handleDeleteExercise,
  newExName,
  setNewExName,
  newExSets,
  setNewExSets,
  newExReps,
  setNewExReps,
  newExRest,
  setNewExRest,
  handleAddExercise,
  prepareSessionDay,
  setPendingWarmup,
  memoExpanded,
  setMemoExpanded,
  memoDayIdx,
  setMemoDayIdx,
  memoChecked,
  setMemoChecked,
}) => {
  const [expandedDayId, setExpandedDayId] = React.useState<string | null>(null);
  const [progMenuId, setProgMenuId] = React.useState<string | null>(null);
  const defaultExpandedDayId = React.useMemo(() => {
    if (!activeProgram?.days?.length) return null;
    const nextUncompleted = activeProgram.days.find((d) => !completedThisWeek.has(d.id));
    return (nextUncompleted || activeProgram.days[0]).id;
  }, [activeProgram, completedThisWeek]);
  const activeExpandedDayId =
    expandedDayId && activeProgram?.days?.some((d) => d.id === expandedDayId)
      ? expandedDayId
      : defaultExpandedDayId;
  return (
    <>
      {/* Модуль импорта из Excel / Google Таблиц */}
      {showSheetImport && (
        <View style={styles.createBox}>
          <Text style={styles.createBoxTitle}>
            Загрузка программы из Excel / Google Таблиц
          </Text>
          <Text style={styles.helperSub}>
            Укажи название программы, загрузи файл (.csv/.tsv) или просто скопируй и вставь ячейки прямо из Google Таблиц / Excel:
          </Text>
          <TextInput
            style={styles.input}
            value={importProgName}
            onChangeText={setImportProgName}
            placeholder="Название программы (напр. Весенний Набор 2026)"
            placeholderTextColor={COLORS.textMuted}
          />
          <TextInput
            style={styles.input}
            value={visionApiKey}
            onChangeText={saveVisionKey}
            secureTextEntry
            placeholder="Gemini API-ключ для OCR с фото (опционально, сохраняется локально)"
            placeholderTextColor={COLORS.textMuted}
          />
          <View style={styles.importSourceRow}>
            <TouchableOpacity
              style={[styles.fileUploadBtn, { flex: 1 }]}
              onPress={() => handleImportFile('table')}
              disabled={isImporting}
            >
              <FileSpreadsheet size={14} color={COLORS.cyan} />
              <Text style={styles.fileUploadBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                Файл .xlsx / .csv
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.fileUploadBtn, styles.fileUploadBtnNeon, { flex: 1 }]}
              onPress={() => (isImporting ? ocrAbortRef.current?.abort() : handleImportFile('photo'))}
            >
              <Upload size={14} color={COLORS.onAccent} />
              <Text style={styles.fileUploadBtnNeonText}>
                {isImporting ? 'Отменить' : 'Сканировать фото'}
              </Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.sheetArea}
            value={importSheetText}
            onChangeText={setImportSheetText}
            multiline
            placeholder="Вставь скопированные строки из Google Таблицы или Excel..."
            placeholderTextColor={COLORS.textMuted}
          />
          {importStatus ? (
            <Text style={styles.importStatusText}>{importStatus}</Text>
          ) : null}
          {parsedPreview && (
            <View style={{ backgroundColor: COLORS.bgInput, borderRadius: 12, padding: 12, gap: 6 }}>
              <Text style={{ color: COLORS.neon, fontSize: 11, fontWeight: '600' }}>
                Предпросмотр: {parsedPreview.days.length} дн., {parsedPreview.days.reduce((a: number, d: any) => a + d.exercises.length, 0)} упр.
              </Text>
              {parsedPreview.days.map((d: any) => (
                <View key={d.id} style={{ gap: 2 }}>
                  <Text style={{ color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' }}>{d.title}</Text>
                  <Text style={{ color: COLORS.textSecondary, fontSize: 11 }} numberOfLines={2}>
                    {d.exercises.filter((e: any) => !e.isCardio).map((e: any) => `${e.name} (${e.targetSets}×${e.targetReps})`).join(', ')}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleConfirmSheetImport}
          >
            <Check size={15} color={COLORS.onAccent} />
            <Text style={styles.saveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
              Зарегистрировать программу и рассчитать КБЖУ
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {showNewProgramForm && (
        <View style={styles.createBox}>
          <Text style={styles.createBoxTitle}>Создать программу вручную</Text>
          <TextInput
            style={styles.input}
            value={newProgName}
            onChangeText={setNewProgName}
            placeholder="Название (напр. Силовой Верх/Низ)"
            placeholderTextColor={COLORS.textMuted}
          />
          <TextInput
            style={styles.input}
            value={newProgDesc}
            onChangeText={setNewProgDesc}
            placeholder="Краткое описание цели"
            placeholderTextColor={COLORS.textMuted}
          />
          <TouchableOpacity style={styles.saveBtn} onPress={handleCreateProgram}>
            <Check size={15} color={COLORS.onAccent} />
            <Text style={styles.saveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Создать программу</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.programTabs}>
        {programs.map((prog) => {
          const isSelected = prog.id === activeProgram?.id;
          return (
            <AnimatedPressableCard
              key={prog.id}
              style={[styles.progTab, isSelected && styles.progTabActive]}
              onPress={() => {
                playUiFeedbackSound('tap');
                animateLayout();
                setSelectedProgramId(prog.id);
              }}
            >
              <View style={styles.progTopRow}>
                <Text style={[styles.progTabTitle, isSelected && { color: COLORS.neon }]} numberOfLines={1}>{prog.name.replace(/\s*\([^)]*\)\s*$/, '').split(':')[0].trim()}</Text>
                <View style={styles.progTopActions}>
                  <View style={[styles.progSelectPill, isSelected && styles.progSelectPillActive]}>
                    {isSelected ? <Check size={10} color={COLORS.neon} /> : <Text style={styles.progSelectPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Выбрать</Text>}
                    {isSelected ? <Text style={styles.progSelectPillActiveText}>Выбрана</Text> : null}
                  </View>
                  {programs.length > 1 && (
                    <TouchableOpacity
                      style={styles.progMoreBtn}
                      onPress={(e) => {
                        e.stopPropagation();
                        playUiFeedbackSound('tap');
                        animateLayout();
                        setProgMenuId(progMenuId === prog.id ? null : prog.id);
                      }}
                      activeOpacity={0.75}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Действия с программой ${prog.name}`}
                    >
                      <MoreHorizontal size={15} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <Text style={styles.progTabSub} numberOfLines={2}>{prog.description}</Text>
              <View style={styles.progMetaRow}>
                <View style={styles.progMetaChip}>
                  <Layers size={10} color={isSelected ? COLORS.neon : COLORS.cyan} />
                  <Text style={[styles.progMetaText, isSelected && { color: COLORS.neon }]}>{prog.days.length} {prog.days.length === 1 ? 'день' : prog.days.length < 5 ? 'дня' : 'дней'}</Text>
                </View>
                <View style={styles.progMetaChip}>
                  <View style={[styles.cardioDot, cardioEnabled && styles.cardioDotActive]} />
                  <Text style={styles.progMetaText}>Кардио {cardioEnabled ? 'вкл.' : 'выкл.'}</Text>
                </View>
              </View>
              {progMenuId === prog.id && programs.length > 1 && (
                <View style={styles.progMenuDropdown}>
                  <TouchableOpacity
                    style={styles.progMenuDeleteBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      playUiFeedbackSound('tap');
                      setProgMenuId(null);
                      handleDeleteProgram(prog);
                    }}
                    activeOpacity={0.8}
                  >
                    <Trash2 size={13} color={COLORS.danger} />
                    <Text style={styles.progMenuDeleteText}>Удалить программу</Text>
                  </TouchableOpacity>
                </View>
              )}
            </AnimatedPressableCard>
          );
        })}
      </View>



      {activeProgram && (
        <>
          <View style={styles.daysHeaderRow}>
            <View style={styles.programStepHeaderCompact}>
              <View style={styles.stepNumberBadge}><Text style={styles.stepNumberText}>02</Text></View>
              <View>
                <Text style={styles.programStepTitle}>Выбери день</Text>
                <Text style={styles.programStepSub}>Расписание активной программы</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.addDayBtn}
              onPress={() => {
                playUiFeedbackSound('tap');
                animateLayout();
                setShowNewDayForm(!showNewDayForm);
              }}
            >
              <Plus size={13} color={COLORS.cyan} />
              <Text style={styles.addDayBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Добавить день</Text>
            </TouchableOpacity>
          </View>

          {showNewDayForm && (
            <View style={styles.createBox}>
              <TextInput
                style={styles.input}
                value={newDayTitle}
                onChangeText={setNewDayTitle}
                placeholder="Название дня (напр. Суббота: Дельты и Руки)"
                placeholderTextColor={COLORS.textMuted}
              />
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleAddDayToProgram}
              >
                <Check size={15} color={COLORS.onAccent} />
                <Text style={styles.saveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Добавить день</Text>
              </TouchableOpacity>
            </View>
          )}

          {activeProgram.days.map((day, dayIdx) => {
            const isEditing = editingDayId === day.id;
            const isExpanded = isEditing || day.id === activeExpandedDayId;
            const visibleExercises = cardioEnabled
              ? day.exercises
              : day.exercises.filter((exercise) => !exercise.isCardio);
            const isDoneThisWeek = completedThisWeek.has(day.id);

            if (!isExpanded) {
              return (
                <TouchableOpacity
                  key={day.id}
                  style={styles.collapsedDayTile}
                  activeOpacity={0.82}
                  onPress={() => {
                    playUiFeedbackSound('tap');
                    configureAccordionLayout();
                    setExpandedDayId(day.id);
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.dayEyebrow, isDoneThisWeek && styles.weekStatusDone]} numberOfLines={1}>
                      {`ТРЕНИРОВКА ${String(dayIdx + 1).padStart(2, '0')} • ${visibleExercises.length} УПР.${isDoneThisWeek ? ' • ВЫПОЛНЕНО' : ''}`}
                    </Text>
                    <Text style={styles.collapsedDayTitle} numberOfLines={2}>
                      {extractDayFocusTitle(day.title)}
                    </Text>
                  </View>
                  <View style={styles.collapsedChevronBox}>
                    <ChevronDown size={18} color={COLORS.textSecondary} />
                  </View>
                </TouchableOpacity>
              );
            }

            return (
              <View key={day.id} style={styles.dayCard}>
                <View style={styles.dayTopRow}>
                  <TouchableOpacity
                    style={{ flex: 1, minWidth: 0 }}
                    activeOpacity={0.85}
                    onPress={() => {
                      if (!isEditing && activeProgram.days.length > 1) {
                        playUiFeedbackSound('tap');
                        animateLayout();
                        const other = activeProgram.days.find((d) => d.id !== day.id);
                        if (other) setExpandedDayId(other.id);
                      }
                    }}
                  >
                    <Text style={[styles.dayEyebrow, isDoneThisWeek && styles.weekStatusDone]} numberOfLines={1}>
                      {`ТРЕНИРОВКА ${String(dayIdx + 1).padStart(2, '0')} • ${visibleExercises.length} УПР. • ${isDoneThisWeek ? 'ВЫПОЛНЕНО' : 'СЛЕДУЮЩАЯ'}`}
                    </Text>
                    <Text style={styles.dayTitle} numberOfLines={2}>
                      {extractDayFocusTitle(day.title)}
                    </Text>
                  </TouchableOpacity>

                  {isEditing && activeProgram.days.length > 1 && (
                    <TouchableOpacity style={styles.deleteDayBtn} onPress={() => handleDeleteDay(day.id, day.title)}>
                      <Trash2 size={14} color={COLORS.danger} />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[
                      styles.editToggleBtn,
                      isEditing && styles.editToggleBtnActive,
                    ]}
                    onPress={() => {
                      playUiFeedbackSound('tap');
                      animateLayout();
                      setEditingDayId(isEditing ? null : day.id);
                    }}
                    accessibilityLabel={isEditing ? 'Завершить редактирование' : 'Редактировать день'}
                  >
                    {isEditing ? (
                      <Check size={16} color={COLORS.onAccent} strokeWidth={2.4} />
                    ) : (
                      <MoreHorizontal size={18} color={COLORS.textSecondary} strokeWidth={2.1} />
                    )}
                  </TouchableOpacity>
                </View>

                <View style={styles.exerciseList}>
                  {visibleExercises.map((ex, idx, arr) => {
                    const prevSets = getPreviousExerciseSets(
                      sessions,
                      activeProfileId,
                      ex.name,
                      ex.id
                    );
                    const bestPrev = prevSets[0];
                    const isLast = idx === arr.length - 1;
                    const rawLoad = bestPrev
                      ? formatExerciseLoad(bestPrev.weight, ex)
                      : ex.defaultWeight !== undefined && String(ex.defaultWeight).trim() !== '' && String(ex.defaultWeight).trim() !== '0'
                      ? formatExerciseLoad(ex.defaultWeight, ex)
                      : '';
                    const weightLabel = rawLoad && !/^0(\s*кг)?$/i.test(rawLoad.trim()) ? rawLoad : 'Свой вес';

                    return (
                      <View
                        key={ex.id}
                        style={[
                          styles.exerciseRow,
                          !isLast && styles.exerciseRowBorder,
                          ex.isCardio && styles.exerciseRowCardio,
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.exTitleLine}>
                            {ex.isCardio && <Heart size={13} color={COLORS.success} strokeWidth={2.2} />}
                            <Text style={styles.exName} numberOfLines={2}>{ex.name}</Text>
                            {ex.supersetGroup && (
                              <View style={styles.supersetBadge}>
                                <Text style={styles.supersetBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                                  {ex.supersetGroup}
                                </Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.exSpecsRow}>
                            <Text
                              style={[
                                styles.exSpecHighlight,
                                ex.isCardio && { color: COLORS.success },
                              ]}
                            >
                              {ex.targetSets} × {ex.targetReps}
                              {!ex.isCardio
                                ? `  •  ${ex.restSeconds === 0 ? 'без отдыха' : formatRestTime(ex.restSeconds)}`
                                : ''}
                            </Text>
                          </View>
                        </View>

                        {!isEditing && !ex.isCardio && (
                          <View style={styles.previousLoadPill}>
                            <Text
                              style={[
                                styles.previousLoadValue,
                                weightLabel === 'Свой вес' && styles.bodyweightValue,
                              ]}
                              numberOfLines={1}
                            >
                              {weightLabel}
                            </Text>
                          </View>
                        )}

                        {isEditing && (
                          <View style={styles.reorderGroup}>
                            <TouchableOpacity
                              style={styles.smallIconBtn}
                              onPress={() =>
                                handleMoveExercise(day.id, idx, 'up')
                              }
                            >
                              <ArrowUp size={13} color={COLORS.textPrimary} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.smallIconBtn}
                              onPress={() =>
                                handleMoveExercise(day.id, idx, 'down')
                              }
                            >
                              <ArrowDown size={13} color={COLORS.textPrimary} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.smallIconBtn,
                                { backgroundColor: COLORS.dangerDim },
                              ]}
                              onPress={() => handleDeleteExercise(day.id, ex.id, ex.name)}
                            >
                              <Trash2 size={13} color={COLORS.danger} />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>

                {isEditing && (
                  <View style={styles.addExerciseForm}>
                    <Text style={styles.addExTitle}>+ Добавить упражнение</Text>
                    <TextInput
                      style={styles.input}
                      value={newExName}
                      onChangeText={setNewExName}
                      placeholder="Название (напр. Разводка гантелей)"
                      placeholderTextColor={COLORS.textMuted}
                    />
                    <View style={styles.addExParamsRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniLabel}>Подх.</Text>
                        <TextInput
                          style={styles.inputSmall}
                          value={newExSets}
                          onChangeText={setNewExSets}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={{ flex: 1.2 }}>
                        <Text style={styles.miniLabel}>Повторы</Text>
                        <TextInput
                          style={styles.inputSmall}
                          value={newExReps}
                          onChangeText={setNewExReps}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniLabel}>Отдых (с)</Text>
                        <TextInput
                          style={styles.inputSmall}
                          value={newExRest}
                          onChangeText={setNewExRest}
                          keyboardType="numeric"
                        />
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.addExConfirmBtn}
                      onPress={() => handleAddExercise(day.id)}
                    >
                      <Plus size={14} color={COLORS.onAccent} />
                      <Text style={styles.addExConfirmText}>Добавить</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <AnimatedPressableCard
                  style={styles.startWorkoutBtn}
                  onPress={() => {
                    playUiFeedbackSound('tap');
                    setPendingWarmup({ program: activeProgram, day: prepareSessionDay(day) });
                  }}
                  scaleTo={0.97}
                >
                  <Play size={16} color={COLORS.onAccent} fill={COLORS.onAccent} />
                  <Text style={styles.startWorkoutText}>
                    Начать тренировку ({visibleExercises.length} упр.)
                  </Text>
                </AnimatedPressableCard>
              </View>
            );
          })}
        </>
      )}
      {/* Доп. раздел-памятка после тренировки (не логируется в статистику) */}
      <View style={styles.memoCard}>
        <TouchableOpacity
          style={styles.memoHeader}
          onPress={() => {
            configureAccordionLayout();
            setMemoExpanded((v) => !v);
          }}
          activeOpacity={0.8}
        >
          <View style={styles.memoIconBox}>
            <Zap size={14} color={COLORS.textPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.memoTitle}>Заминка и добивка</Text>
            <Text style={styles.memoSub}>Для себя</Text>
          </View>
          <View style={styles.collapsedChevronBox}>
            <AnimatedChevron expanded={memoExpanded} size={18} color={COLORS.textSecondary} />
          </View>
        </TouchableOpacity>

        {memoExpanded && (() => {
          const activeMemoDay = POST_WORKOUT_MEMO_DAYS[memoDayIdx] || POST_WORKOUT_MEMO_DAYS[0];
          return (
            <View style={styles.memoBody}>
              <SlidingSegmentBar
                items={POST_WORKOUT_MEMO_DAYS.map((d, idx) => ({ id: idx, label: d.label }))}
                activeId={memoDayIdx}
                onSelect={(idx) => setMemoDayIdx(idx)}
                containerStyle={styles.memoDayTabs}
                pillStyle={styles.memoDayTabActive}
                btnStyle={styles.memoDayTab}
                textStyle={styles.memoDayTabText}
                activeTextStyle={styles.memoDayTabTextActive}
              />

              <View style={styles.memoItemsList}>
                {activeMemoDay.items.map((item, idx, arr) => {
                  const checkKey = `${activeMemoDay.id}_${idx}`;
                  const done = !!memoChecked[checkKey];
                  const isLast = idx === arr.length - 1;
                  return (
                    <TouchableOpacity
                      key={checkKey}
                      style={[styles.memoRow, !isLast && styles.memoRowBorder, done && styles.memoRowDone]}
                      onPress={() => setMemoChecked((prev) => ({ ...prev, [checkKey]: !prev[checkKey] }))}
                      activeOpacity={0.78}
                    >
                      <View style={[styles.memoDot, done && styles.memoDotDone]}>
                        {done && <Check size={11} color={COLORS.onAccent} />}
                      </View>
                      <Text style={[styles.memoItemName, done && styles.memoItemNameDone]}>{item.name}</Text>
                      <Text style={styles.memoItemVol}>{item.volume}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.memoRestBox}>
                <Text style={styles.memoRestTitle}>Отдых:</Text>
                {POST_WORKOUT_MEMO_REST.map((line, i) => (
                  <Text key={i} style={styles.memoRestLine}>• {line}</Text>
                ))}
              </View>
            </View>
          );
        })()}
      </View>
    </>
  );
});
