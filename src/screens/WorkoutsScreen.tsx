import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  LayoutAnimation,
  Platform,
} from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path, Circle } from 'react-native-svg';
import {
  ProgramTemplate,
  WorkoutDayTemplate,
  ExerciseTemplate,
  WorkoutSessionLog,
} from '../types';
import { COLORS, FONTS } from '../constants/theme';
import { CARDIO_FINISHER_TEMPLATE } from '../constants/defaultPrograms';
import {
  formatRestTime,
  getPreviousExerciseSets,
  parseSpreadsheetProgram,
  playUiFeedbackSound,
} from '../utils/calculations';
import { AnimatedPressableCard } from '../components/AnimatedPressableCard';
import { WarmupGate } from '../components/WarmupGate';
import { getMondayIso, localIsoDate } from '../utils/week';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  Play,
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Edit3,
  Clock,
  Layers,
  Check,
  FolderPlus,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react-native';

interface Props {
  programs: ProgramTemplate[];
  activeProfileId: string;
  sessions: WorkoutSessionLog[];
  cardioEnabled: boolean;
  onStartWorkout: (program: ProgramTemplate, day: WorkoutDayTemplate) => void;
  onUpdatePrograms: (programs: ProgramTemplate[]) => void;
}

export const WorkoutsScreen: React.FC<Props> = ({
  programs,
  activeProfileId,
  sessions,
  cardioEnabled,
  onStartWorkout,
  onUpdatePrograms,
}) => {
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    programs[0]?.id || ''
  );
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [pendingWarmup, setPendingWarmup] = useState<{ program: ProgramTemplate; day: WorkoutDayTemplate } | null>(null);

  const [newExName, setNewExName] = useState('');
  const [newExSets, setNewExSets] = useState('3');
  const [newExReps, setNewExReps] = useState('8-12');
  const [newExRest, setNewExRest] = useState('120');

  const [showNewProgramForm, setShowNewProgramForm] = useState(false);
  const [newProgName, setNewProgName] = useState('');
  const [newProgDesc, setNewProgDesc] = useState('');

  // Импорт программы из Google Таблиц / Excel (.csv / .tsv / copy-paste)
  const [showSheetImport, setShowSheetImport] = useState(false);
  const [importProgName, setImportProgName] = useState('');
  const [importSheetText, setImportSheetText] = useState(
    'Понедельник: Верх и Спина\n1\tЖим гантелей на наклонной скамье 30°\t4 × 6-8\t3 мин\n2\tПодтягивания с весом\t4 × 5-7\t3 мин\nСреда: Тяга и Дельты\n1\tТяга штанги в наклоне\t4 × 6-8\t3 мин\n2\tБоковые подъёмы с гантелями стоя\t4 × 12-15\t1.5 мин'
  );
  const [importStatus, setImportStatus] = useState('');
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  const [showNewDayForm, setShowNewDayForm] = useState(false);
  const [newDayTitle, setNewDayTitle] = useState('');

  const activeProgram =
    programs.find((p) => p.id === selectedProgramId) || programs[0];

  const weekStartIso = getMondayIso();
  const currentWeekSessions = sessions.filter((session) =>
    session.profileId === activeProfileId && session.programId === activeProgram?.id && localIsoDate(new Date(session.finishedAt)) >= weekStartIso && localIsoDate(new Date(session.finishedAt)) <= localIsoDate(new Date())
  );
  const completedThisWeek = new Set(currentWeekSessions.map((session) => session.dayId));

  const animateLayout = () => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {}
  };

  const handleWebFileUpload = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.tsv,.txt';
    input.onchange = (e: any) => {
      const file = e?.target?.files?.[0];
      if (!file) return;
      if (!importProgName.trim()) {
        setImportProgName(file.name.replace(/\.(csv|tsv|txt)$/i, ''));
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImportSheetText(reader.result);
          setImportStatus(`Файл "${file.name}" загружен. Нажми кнопку регистрации программы.`);
        }
      };
      reader.readAsText(file, 'utf-8');
    };
    input.click();
  };

  const handleConfirmSheetImport = () => {
    playUiFeedbackSound('finishSet');
    const parsed = parseSpreadsheetProgram(
      importProgName.trim() || 'Моя Табличная Программа',
      importSheetText
    );
    if (!parsed) {
      setImportStatus('Не удалось распознать строки упражнений. Проверь текст.');
      return;
    }
    animateLayout();
    const next = [...programs, parsed];
    onUpdatePrograms(next);
    setSelectedProgramId(parsed.id);
    setShowSheetImport(false);
    setImportStatus('');
  };

  const handleMoveExercise = (
    dayId: string,
    index: number,
    direction: 'up' | 'down'
  ) => {
    if (!activeProgram) return;
    playUiFeedbackSound('tap');
    animateLayout();
    const updatedPrograms = programs.map((prog) => {
      if (prog.id !== activeProgram.id) return prog;
      return {
        ...prog,
        days: prog.days.map((day) => {
          if (day.id !== dayId) return day;
          const list = [...day.exercises];
          const targetIdx = direction === 'up' ? index - 1 : index + 1;
          if (targetIdx < 0 || targetIdx >= list.length) return day;
          const temp = list[index];
          list[index] = list[targetIdx];
          list[targetIdx] = temp;
          return { ...day, exercises: list };
        }),
      };
    });
    onUpdatePrograms(updatedPrograms);
  };

  const handleDeleteExercise = (dayId: string, exId: string, exName: string) => {
    if (!activeProgram) return;
    setConfirmState({
      title: 'Удалить упражнение?',
      message: `«${exName}» будет удалено из этого дня программы. Записи прошлых тренировок останутся в архиве.`,
      onConfirm: () => {
        const updatedPrograms = programs.map((prog) => prog.id !== activeProgram.id ? prog : ({
          ...prog,
          days: prog.days.map((day) => day.id !== dayId ? day : ({
            ...day,
            exercises: day.exercises.filter((exercise) => exercise.id !== exId),
          })),
        }));
        onUpdatePrograms(updatedPrograms);
        setConfirmState(null);
      },
    });
  };

  const handleDeleteDay = (dayId: string, dayTitle: string) => {
    if (!activeProgram || activeProgram.days.length <= 1) return;
    setConfirmState({
      title: 'Удалить тренировочный день?',
      message: `День «${dayTitle}» и его упражнения будут удалены из программы. Архив завершённых тренировок сохранится.`,
      onConfirm: () => {
        onUpdatePrograms(programs.map((program) => program.id !== activeProgram.id ? program : ({
          ...program,
          days: program.days.filter((day) => day.id !== dayId),
        })));
        setConfirmState(null);
      },
    });
  };

  const handleDeleteProgram = (program: ProgramTemplate) => {
    if (programs.length <= 1) return;
    setConfirmState({
      title: 'Удалить программу?',
      message: `Программа «${program.name}» будет удалена. Архив тренировок не затронется.`,
      onConfirm: () => {
        const remaining = programs.filter((item) => item.id !== program.id);
        onUpdatePrograms(remaining);
        if (selectedProgramId === program.id) setSelectedProgramId(remaining[0]?.id || '');
        setConfirmState(null);
      },
    });
  };

  const handleAddExercise = (dayId: string) => {
    if (!newExName.trim() || !activeProgram) return;
    playUiFeedbackSound('finishSet');
    animateLayout();
    const newEx: ExerciseTemplate = {
      id: 'ex_' + Date.now(),
      name: newExName.trim(),
      targetSets: parseInt(newExSets, 10) || 3,
      targetReps: newExReps.trim() || '8-12',
      restSeconds: parseInt(newExRest, 10) || 120,
    };

    const updatedPrograms = programs.map((prog) => {
      if (prog.id !== activeProgram.id) return prog;
      return {
        ...prog,
        days: prog.days.map((day) =>
          day.id === dayId
            ? { ...day, exercises: [...day.exercises, newEx] }
            : day
        ),
      };
    });

    onUpdatePrograms(updatedPrograms);
    setNewExName('');
  };

  const handleCreateProgram = () => {
    if (!newProgName.trim()) return;
    playUiFeedbackSound('finishSet');
    animateLayout();
    const created: ProgramTemplate = {
      id: 'prog_custom_' + Date.now(),
      name: newProgName.trim(),
      description:
        newProgDesc.trim() || 'Персональный сплит + 20 мин кардио под наклоном',
      isDefault: false,
      days: [
        {
          id: 'day_' + Date.now(),
          title: 'День 1: Базовый',
          subtitle: 'Кастомный день + 20 мин кардио на дорожке',
          exercises: [
            {
              id: 'ex_' + Date.now(),
              name: 'Жим гантелей на наклонной скамье 30°',
              targetSets: 4,
              targetReps: '6-8',
              restSeconds: 150,
            },
            {
              id: 'cardio_' + Date.now(),
              ...CARDIO_FINISHER_TEMPLATE,
            },
          ],
        },
      ],
    };

    const next = [...programs, created];
    onUpdatePrograms(next);
    setSelectedProgramId(created.id);
    setNewProgName('');
    setNewProgDesc('');
    setShowNewProgramForm(false);
  };

  const handleAddDayToProgram = () => {
    if (!newDayTitle.trim() || !activeProgram) return;
    playUiFeedbackSound('finishSet');
    animateLayout();
    const newDay: WorkoutDayTemplate = {
      id: 'day_' + Date.now(),
      title: newDayTitle.trim(),
      subtitle: 'Персональный день + 20 мин кардио',
      exercises: [
        {
          id: 'cardio_day_' + Date.now(),
          ...CARDIO_FINISHER_TEMPLATE,
        },
      ],
    };
    const updated = programs.map((p) =>
      p.id === activeProgram.id ? { ...p, days: [...p.days, newDay] } : p
    );
    onUpdatePrograms(updated);
    setNewDayTitle('');
    setShowNewDayForm(false);
    setEditingDayId(newDay.id);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.heroBanner}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 380 110"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="navyGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#0E1D38" />
              <Stop offset="100%" stopColor="#071020" />
            </LinearGradient>
          </Defs>
          <Rect width="380" height="110" rx="16" fill="url(#navyGrad)" />
          <Circle cx="340" cy="20" r="65" fill="rgba(56, 189, 248, 0.06)" />
          <Path
            d="M270 95 L310 45 L340 70 L375 25"
            stroke="rgba(56, 189, 248, 0.22)"
            strokeWidth="2.5"
            fill="none"
          />
        </Svg>
        <View style={styles.heroTextContent}>
          <Text style={styles.heroEyebrow}>PROGRESSED OVERLOAD & CARDIO</Text>
          <Text style={styles.heroHeadline}>Протоколы тренировок</Text>
          <Text style={styles.heroSub}>
            Твоя персональная программа. Кардио можно включить или отключить в настройках профиля.
          </Text>
        </View>
      </View>

      <View style={styles.weekSummaryCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.weekSummaryEyebrow}>ТЕКУЩАЯ КАЛЕНДАРНАЯ НЕДЕЛЯ</Text>
          <Text style={styles.weekSummaryTitle}>{completedThisWeek.size} из {activeProgram?.days.length || 3} тренировочных дней</Text>
          <Text style={styles.weekSummarySub}>Неделя с {new Date(`${weekStartIso}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}. В понедельник отметки недели обновятся автоматически, история останется.</Text>
        </View>
        <View style={styles.weekCountBadge}><Text style={styles.weekCountValue}>{completedThisWeek.size}</Text><Text style={styles.weekCountLabel}>ДНЕЙ</Text></View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>ПРОГРАММЫ</Text>
        <View style={styles.topBtnsGroup}>
          <TouchableOpacity
            style={styles.sheetImportBtn}
            onPress={() => {
              playUiFeedbackSound('tap');
              animateLayout();
              setShowSheetImport(!showSheetImport);
              setShowNewProgramForm(false);
            }}
          >
            <FileSpreadsheet size={12} color={COLORS.cyan} />
            <Text style={styles.sheetImportBtnText}>Из Excel / Таблиц</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.newProgBtn}
            onPress={() => {
              playUiFeedbackSound('tap');
              animateLayout();
              setShowNewProgramForm(!showNewProgramForm);
              setShowSheetImport(false);
            }}
          >
            <FolderPlus size={12} color={COLORS.neon} />
            <Text style={styles.newProgBtnText}>+ Сплит</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Модуль импорта из Excel / Google Таблиц */}
      {showSheetImport && (
        <View style={styles.createBox}>
          <Text style={styles.createBoxTitle}>
            ЗАГРУЗКА ПРОГРАММЫ ИЗ EXCEL / GOOGLE ТАБЛИЦ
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
          {Platform.OS === 'web' && (
            <TouchableOpacity
              style={styles.fileUploadBtn}
              onPress={handleWebFileUpload}
            >
              <Upload size={14} color={COLORS.cyan} />
              <Text style={styles.fileUploadBtnText}>
                Выбрать файл таблицы с диска (.CSV / .TSV / .TXT)
              </Text>
            </TouchableOpacity>
          )}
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
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleConfirmSheetImport}
          >
            <Check size={15} color="#050A14" />
            <Text style={styles.saveBtnText}>
              Зарегистрировать программу и рассчитать КБЖУ
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {showNewProgramForm && (
        <View style={styles.createBox}>
          <Text style={styles.createBoxTitle}>СОЗДАТЬ ПРОГРАММУ ВРУЧНУЮ</Text>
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
            <Check size={15} color="#050A14" />
            <Text style={styles.saveBtnText}>Создать программу</Text>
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
                <Text
                  style={[
                    styles.progTabTitle,
                    isSelected && { color: COLORS.neon },
                  ]}
                >
                  {prog.name}
                </Text>
                {programs.length > 1 && (
                  <TouchableOpacity style={styles.deleteProgramBtn} onPress={() => handleDeleteProgram(prog)}>
                    <Trash2 size={13} color={COLORS.danger} />
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.progTabSub} numberOfLines={2}>
                {prog.description}
              </Text>
              <View style={styles.progMetaRow}>
                <Layers size={11} color={COLORS.cyan} />
                <Text style={styles.progMetaText}>
                  Дней: {prog.days.length} • Кардио: {cardioEnabled ? 'включено' : 'выключено'}
                </Text>
              </View>
            </AnimatedPressableCard>
          );
        })}
      </View>

      {activeProgram && (
        <>
          <View style={styles.daysHeaderRow}>
            <Text style={styles.sectionTitle}>РАСПИСАНИЕ ДНЕЙ</Text>
            <TouchableOpacity
              style={styles.addDayBtn}
              onPress={() => {
                playUiFeedbackSound('tap');
                animateLayout();
                setShowNewDayForm(!showNewDayForm);
              }}
            >
              <Plus size={13} color={COLORS.cyan} />
              <Text style={styles.addDayBtnText}>Добавить день</Text>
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
                <Check size={15} color="#050A14" />
                <Text style={styles.saveBtnText}>Добавить день</Text>
              </TouchableOpacity>
            </View>
          )}

          {activeProgram.days.map((day) => {
            const isEditing = editingDayId === day.id;
            return (
              <View key={day.id} style={styles.dayCard}>
                <View style={styles.dayTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dayTitle}>{day.title}</Text>
                    {day.subtitle ? (
                      <Text style={styles.daySubtitle}>{day.subtitle}</Text>
                    ) : null}
                    <Text style={[styles.weekStatusText, completedThisWeek.has(day.id) && styles.weekStatusDone]}>{completedThisWeek.has(day.id) ? '✓ Выполнено на этой неделе' : '○ Ещё не выполнено на этой неделе'}</Text>
                  </View>

                  {isEditing && activeProgram.days.length > 1 && (
                    <TouchableOpacity style={styles.deleteDayBtn} onPress={() => handleDeleteDay(day.id, day.title)}>
                      <Trash2 size={13} color={COLORS.danger} />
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
                  >
                    <Edit3
                      size={12}
                      color={isEditing ? '#050A14' : COLORS.textSecondary}
                    />
                    <Text
                      style={[
                        styles.editToggleText,
                        isEditing && { color: '#050A14' },
                      ]}
                    >
                      {isEditing ? 'Готово' : 'Ред.'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.exerciseList}>
                  {(cardioEnabled ? day.exercises : day.exercises.filter((exercise) => !exercise.isCardio)).map((ex, idx) => {
                    const prevSets = getPreviousExerciseSets(
                      sessions,
                      activeProfileId,
                      ex.name,
                      ex.id
                    );
                    const bestPrev = prevSets[0];

                    return (
                      <View
                        key={ex.id}
                        style={[
                          styles.exerciseRow,
                          ex.isCardio && styles.exerciseRowCardio,
                        ]}
                      >
                        <View
                          style={[
                            styles.exIndexBadge,
                            ex.isCardio && { backgroundColor: COLORS.successDim },
                          ]}
                        >
                          <Text
                            style={[
                              styles.exIndexText,
                              ex.isCardio && { color: COLORS.success },
                            ]}
                          >
                            {ex.isCardio ? '♥' : idx + 1}
                          </Text>
                        </View>

                        <View style={{ flex: 1 }}>
                          <View style={styles.exTitleLine}>
                            <Text style={styles.exName}>{ex.name}</Text>
                            {ex.supersetGroup && (
                              <View style={styles.supersetBadge}>
                                <Text style={styles.supersetBadgeText}>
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
                            </Text>
                            {!ex.isCardio && (
                              <View style={styles.restPill}>
                                <Clock size={10} color={COLORS.textSecondary} />
                                <Text style={styles.restPillText}>
                                  {ex.restSeconds === 0
                                    ? 'без отдыха'
                                    : formatRestTime(ex.restSeconds)}
                                </Text>
                              </View>
                            )}
                            {ex.defaultWeight !== undefined && !ex.isCardio && (
                              <Text style={styles.prevHint}>
                                Старт: {ex.defaultWeight} {ex.weightLabel || 'кг'}{ex.defaultReps ? ` × ${ex.defaultReps}` : ''}
                              </Text>
                            )}
                            {bestPrev && !ex.isCardio && (
                              <Text style={styles.prevHint}>
                                Прошл.: {bestPrev.weight} кг × {bestPrev.reps}
                              </Text>
                            )}
                          </View>
                        </View>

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
                              onPress={() =>
                                handleDeleteExercise(day.id, ex.id, ex.name)
                              }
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
                    <Text style={styles.addExTitle}>+ ДОБАВИТЬ УПРАЖНЕНИЕ</Text>
                    <TextInput
                      style={styles.input}
                      value={newExName}
                      onChangeText={setNewExName}
                      placeholder="Название упражнения"
                      placeholderTextColor={COLORS.textMuted}
                    />
                    <View style={styles.addExParamsRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniLabel}>Сеты</Text>
                        <TextInput
                          style={styles.inputSmall}
                          value={newExSets}
                          onChangeText={setNewExSets}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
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
                      <Plus size={14} color="#050A14" />
                      <Text style={styles.addExConfirmText}>Добавить</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <AnimatedPressableCard
                  style={styles.startWorkoutBtn}
                  onPress={() => {
                    playUiFeedbackSound('tap');
                    const sessionDay = cardioEnabled ? day : { ...day, exercises: day.exercises.filter((exercise) => !exercise.isCardio) };
                    setPendingWarmup({ program: activeProgram, day: sessionDay });
                  }}
                  scaleTo={0.98}
                >
                  <Play size={15} color="#050A14" fill="#050A14" />
                  <Text style={styles.startWorkoutText}>
                    НАЧАТЬ СЕССИЮ ({(cardioEnabled ? day.exercises : day.exercises.filter((exercise) => !exercise.isCardio)).length} ЭТАПОВ)
                  </Text>
                </AnimatedPressableCard>
              </View>
            );
          })}
        </>
      )}
      <WarmupGate
        visible={!!pendingWarmup}
        program={pendingWarmup?.program || null}
        day={pendingWarmup?.day || null}
        onCancel={() => setPendingWarmup(null)}
        onStart={() => {
          if (pendingWarmup) onStartWorkout(pendingWarmup.program, pendingWarmup.day);
          setPendingWarmup(null);
        }}
      />
      <ConfirmDialog
        visible={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState?.onConfirm()}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  content: {
    padding: 12,
    paddingBottom: 40,
  },
  heroBanner: {
    height: 98,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 14,
    justifyContent: 'center',
  },
  weekSummaryCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(12,28,51,0.92)', borderWidth: 1, borderColor: '#1B3B61', borderRadius: 14, padding: 12, marginBottom: 13 },
  weekSummaryEyebrow: { color: COLORS.cyan, fontSize: 8, fontWeight: '900', letterSpacing: 1.0 },
  weekSummaryTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '900', marginTop: 5 },
  weekSummarySub: { color: COLORS.textSecondary, fontSize: 9, lineHeight: 13, marginTop: 4, maxWidth: 270 },
  weekCountBadge: { minWidth: 52, height: 52, borderRadius: 14, backgroundColor: 'rgba(56,189,248,0.12)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.3)', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  weekCountValue: { color: COLORS.neon, fontSize: 21, fontWeight: '900' },
  weekCountLabel: { color: COLORS.textSecondary, fontSize: 7, fontWeight: '900' },
  weekStatusText: { color: COLORS.textMuted, fontSize: 9, fontWeight: '700', marginTop: 5 },
  weekStatusDone: { color: COLORS.success },
  heroTextContent: {
    paddingHorizontal: 14,
  },
  heroEyebrow: {
    color: COLORS.neon,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 3,
  },
  heroHeadline: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: '900',
    fontFamily: FONTS.display,
  },
  heroSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  topBtnsGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  sheetImportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cyanDim,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  sheetImportBtnText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
  },
  newProgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.neonDim,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  newProgBtnText: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '800',
  },
  createBox: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.neon,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    gap: 8,
  },
  createBoxTitle: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '900',
  },
  helperSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
  fileUploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.cyan,
    borderRadius: 9,
    height: 38,
    gap: 6,
  },
  fileUploadBtnText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
  },
  sheetArea: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    color: COLORS.textPrimary,
    padding: 9,
    minHeight: 84,
    fontSize: 11,
    fontFamily: FONTS.mono,
  },
  importStatusText: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '700',
  },
  input: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    color: COLORS.textPrimary,
    paddingHorizontal: 11,
    height: 38,
    fontSize: 12,
    fontWeight: '700',
  },
  saveBtn: {
    backgroundColor: COLORS.neon,
    height: 40,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: {
    color: '#050A14',
    fontWeight: '900',
    fontSize: 11,
  },
  programTabs: {
    gap: 8,
    marginBottom: 16,
  },
  progTab: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 13,
  },
  progTabActive: {
    borderColor: COLORS.neon,
    backgroundColor: '#0D182C',
  },
  deleteProgramBtn: {
    width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.dangerDim, marginLeft: 8,
  },
  deleteDayBtn: {
    width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.dangerDim, marginRight: 6,
  },
  progTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  progTabTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  progTabSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 7,
  },
  progMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  progMetaText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
  },
  daysHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  addDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cyanDim,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  addDayBtnText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
  },
  dayCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 13,
    marginBottom: 13,
  },
  dayTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  dayTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  daySubtitle: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  editToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  editToggleBtnActive: {
    backgroundColor: COLORS.neon,
    borderColor: COLORS.neon,
  },
  editToggleText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  exerciseList: {
    gap: 6,
    marginBottom: 12,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: 8,
  },
  exerciseRowCardio: {
    borderColor: 'rgba(16, 185, 129, 0.35)',
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
  },
  exIndexBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: COLORS.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exIndexText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  exTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 2,
  },
  exName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  supersetBadge: {
    backgroundColor: COLORS.purpleDim,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  supersetBadgeText: {
    color: COLORS.purple,
    fontSize: 8,
    fontWeight: '900',
  },
  exSpecsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  exSpecHighlight: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  restPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  restPillText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    fontFamily: FONTS.mono,
  },
  prevHint: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  reorderGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  smallIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: COLORS.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExerciseForm: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    gap: 7,
  },
  addExTitle: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '900',
  },
  addExParamsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  miniLabel: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 3,
  },
  inputSmall: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    height: 34,
    color: COLORS.textPrimary,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 12,
    fontFamily: FONTS.mono,
  },
  addExConfirmBtn: {
    backgroundColor: COLORS.cyan,
    height: 34,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  addExConfirmText: {
    color: '#050A14',
    fontSize: 11,
    fontWeight: '900',
  },
  startWorkoutBtn: {
    backgroundColor: COLORS.neon,
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  startWorkoutText: {
    color: '#050A14',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
