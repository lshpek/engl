import { loadRawStorageItem, saveJsonStorage } from '../storage/uiPrefsStorage';
import React, { useRef, useMemo, useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { JointFlagKey, ProgramTemplate, WorkoutDayTemplate, ExerciseTemplate, WorkoutSessionLog } from '../types';
import { COLORS, useThemeStyles } from '../constants/theme';

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { parseXlsxBytesToTsv } from '../utils/xlsxReader';
import { callGeminiWithFallback, askAiSleepCoach, loadGeminiApiKey, loadGeminiModel, saveGeminiApiKey } from '../utils/geminiNutrition';
import { prepareDataUrlForAi } from '../utils/imagePrep';
import { CARDIO_FINISHER_TEMPLATE } from '../constants/defaultPrograms';
import { MOTIVATIONAL_QUOTES } from '../constants/motivationalQuotes';
import { parseSpreadsheetProgram, playUiFeedbackSound } from '../utils/calculations';
import { WarmupGate } from '../components/WarmupGate';
import { RevealBlock } from '../components/ScreenReveal';
import { applyDeloadToDay, assessDeloadNeed, loadActiveDeloadUntil } from '../utils/deloadEngine';
import { PendingAutoSleep, SleepLogEntry, addSleepSession, computeSleepSummary, detectMorningAutoSleep, formatSleepBreakdown, getActiveBedtimeMs, loadSleepLogs, removeSleepSession, saveSleepLog } from '../utils/sleepTracker';
import { getMondayIso, localIsoDate } from '../utils/week';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FolderPlus, FileSpreadsheet } from 'lucide-react-native';

import { createWorkoutsStyles } from './workouts/styles';
import { SleepWidgetCard } from './workouts/SleepWidgetCard';
import { GreekHeroHeader } from './workouts/GreekHeroHeader';
import { ProgramDaysList } from './workouts/ProgramDaysList';
interface Props {
  programs: ProgramTemplate[];
  activeProfileId: string;
  sessions: WorkoutSessionLog[];
  cardioEnabled: boolean;
  jointFlags?: JointFlagKey[];
  onStartWorkout: (program: ProgramTemplate, day: WorkoutDayTemplate) => void;
  onUpdatePrograms: (programs: ProgramTemplate[]) => void;
}

export const WorkoutsScreen: React.FC<Props> = React.memo(({
  programs,
  activeProfileId,
  sessions,
  cardioEnabled,
  jointFlags,
  onStartWorkout,
  onUpdatePrograms,
}) => {
  const styles = useThemeStyles(createWorkoutsStyles);
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    programs[0]?.id || ''
  );
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [pendingWarmup, setPendingWarmup] = useState<{ program: ProgramTemplate; day: WorkoutDayTemplate } | null>(null);
  const [showExplicitQuote, setShowExplicitQuote] = useState(true);
  const [customWeekdaysByProgram, setCustomWeekdaysByProgram] = useState<Record<string, number[]>>({});
  const [editingWeekSchedule, setEditingWeekSchedule] = useState(false);
  const [deloadUntilIso, setDeloadUntilIso] = useState<string | null>(null);

  const [sleepLogs, setSleepLogs] = useState<SleepLogEntry[]>([]);
  const [pendingAutoSleep, setPendingAutoSleep] = useState<PendingAutoSleep | null>(null);
  const [bedtimeActive, setBedtimeActive] = useState(false);
  const [customSleepInput, setCustomSleepInput] = useState('');
  const [sleepAiBusy, setSleepAiBusy] = useState(false);
  const sleepAbortRef = useRef<AbortController | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const [sleepAiAdvice, setSleepAiAdvice] = useState<string | null>(null);
  const [sleepEditorOpen, setSleepEditorOpen] = useState(false);

  const parsedSleepDraft = parseFloat(String(customSleepInput || '').replace(',', '.'));

  const handleSaveCustomSleep = (rawVal?: number) => {
    const parsed = typeof rawVal === 'number'
      ? rawVal
      : parseFloat(String(customSleepInput || '').replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 16) return;
    playUiFeedbackSound('finishSet');
    void saveSleepLog({ hours: parsed, source: 'manual' }).then((next) => {
      setSleepLogs(next);
      setCustomSleepInput('');
    });
  };

  const handleAddSleepSession = (rawVal?: number) => {
    const parsed = typeof rawVal === 'number'
      ? rawVal
      : parseFloat(String(customSleepInput || '').replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0.2 || parsed > 12) return;
    playUiFeedbackSound('finishSet');
    void addSleepSession({ hours: parsed, source: 'manual' }).then((next) => {
      setSleepLogs(next);
      setCustomSleepInput('');
    });
  };

  const handleCommitSleepDraft = (isNapAuto: boolean) => {
    const valid = Number.isFinite(parsedSleepDraft) && (isNapAuto ? parsedSleepDraft >= 0.2 && parsedSleepDraft <= 12 : parsedSleepDraft >= 0.5 && parsedSleepDraft <= 16);
    if (!valid) return;
    if (isNapAuto) {
      handleAddSleepSession(parsedSleepDraft);
    } else {
      handleSaveCustomSleep(parsedSleepDraft);
    }
  };

  const handleRemoveSleepSession = (date: string, sessionId: string) => {
    playUiFeedbackSound('tap');
    void removeSleepSession(date, sessionId).then((next) => {
      setSleepLogs(next);
    });
  };

  const handleAskSleepAi = async () => {
    if (sleepAiBusy) {
      sleepAbortRef.current?.abort();
      sleepAbortRef.current = null;
      setSleepAiBusy(false);
      return;
    }
    const sleepCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    sleepAbortRef.current = sleepCtrl;
    playUiFeedbackSound('tap');
    setSleepAiBusy(true);
    try {
      const [apiKey, model] = await Promise.all([loadGeminiApiKey(), loadGeminiModel()]);
      if (sleepCtrl?.signal?.aborted) return;
      const now = new Date();
      const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const last7Str = sleepSummary.last7Days
        .map((d) => `${d.shortDate}: ${d.hours !== null ? `${d.hours}ч` : '—'}`)
        .join(', ');
      const todayJs = now.getDay();
      const todayMonIdx = todayJs === 0 ? 6 : todayJs - 1;
      const schedDays = activeProgram ? (customWeekdaysByProgram[activeProgram.id] || []) : [];
      const isWorkoutDay = schedDays.includes(todayMonIdx);
      const reply = await askAiSleepCoach({
        apiKey,
        preferredModel: model,
        todayHours: sleepSummary.todayLog?.hours ?? null,
        todayBreakdown: formatSleepBreakdown(sleepSummary.todayLog),
        avg7dHours: sleepSummary.avg7dHours,
        sleepDebtHours: sleepSummary.sleepDebtHours,
        last7Summary: last7Str,
        hasWorkoutToday: isWorkoutDay,
        workoutTitle: activeProgram?.days[0]?.title,
        fatigueScore: deloadAssessment.fatigueScore,
        currentTimeClock: clock,
        signal: sleepCtrl?.signal,
      });
      if (!sleepCtrl?.signal?.aborted) {
        setSleepAiAdvice(reply);
      }
    } catch (err: any) {
      if (!sleepCtrl?.signal?.aborted) {
        setSleepAiAdvice(String(err?.message || 'Не удалось получить совет AI. Проверь ключ в Профиле.'));
      }
    } finally {
      if (sleepAbortRef.current === sleepCtrl) {
        sleepAbortRef.current = null;
        setSleepAiBusy(false);
      }
    }
  };

  React.useEffect(() => {
    loadActiveDeloadUntil().then(setDeloadUntilIso);
    loadSleepLogs().then((logs) => {
      setSleepLogs(logs);
      const todayIso = localIsoDate(new Date());
      const tLog = logs.find((l) => l.date === todayIso);
      if (tLog) setCustomSleepInput(String(tLog.hours));
    });
    detectMorningAutoSleep().then(setPendingAutoSleep);
    getActiveBedtimeMs().then((ms) => setBedtimeActive(!!ms));
  }, [activeProfileId]);

  const preSleepSummary = React.useMemo(() => computeSleepSummary(sleepLogs, 0), [sleepLogs]);

  const deloadAssessment = React.useMemo(
    () =>
      assessDeloadNeed({
        sessions,
        profileId: activeProfileId,
        jointFlags,
        shortSleepStreak: preSleepSummary.shortSleepStreak,
        activeDeloadUntil: deloadUntilIso,
      }),
    [sessions, activeProfileId, jointFlags, preSleepSummary.shortSleepStreak, deloadUntilIso]
  );

  const sleepSummary = React.useMemo(
    () => computeSleepSummary(sleepLogs, deloadAssessment.fatigueScore),
    [sleepLogs, deloadAssessment.fatigueScore]
  );

  const prepareSessionDay = (rawDay: WorkoutDayTemplate): WorkoutDayTemplate => {
    const filtered = cardioEnabled
      ? rawDay
      : { ...rawDay, exercises: rawDay.exercises.filter((exercise) => !exercise.isCardio) };
    return deloadAssessment.activeDaysLeft > 0 ? applyDeloadToDay(filtered) : filtered;
  };

  React.useEffect(() => {
    loadRawStorageItem('moya_program_weekdays_v1')
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setCustomWeekdaysByProgram(parsed);
      })
      .catch(() => {});
  }, []);

  const toggleProgramWeekday = (progId: string, dayIdx: number, baseDays: number[]) => {
    playUiFeedbackSound('tap');
    setCustomWeekdaysByProgram((prev) => {
      const current = Array.isArray(prev[progId]) ? prev[progId] : baseDays;
      const exists = current.includes(dayIdx);
      const nextDays = exists
        ? current.filter((d) => d !== dayIdx)
        : [...current, dayIdx].sort((a, b) => a - b);
      const nextMap = { ...prev, [progId]: nextDays };
      void saveJsonStorage('moya_program_weekdays_v1', nextMap).catch(() => {});
      return nextMap;
    });
  };
  const [memoExpanded, setMemoExpanded] = useState(true);
  const [memoDayIdx, setMemoDayIdx] = useState(0);
  const [memoChecked, setMemoChecked] = useState<Record<string, boolean>>({});
  const [randomQuoteIndex, setRandomQuoteIndex] = useState(() => Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length));

  const handleNextRandomQuote = () => {
    playUiFeedbackSound('tap');
    setRandomQuoteIndex((prev) => {
      let next = Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length);
      if (next === prev) next = (next + 1) % MOTIVATIONAL_QUOTES.length;
      return next;
    });
  };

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
  const [isImporting, setIsImporting] = useState(false);
  const [visionApiKey, setVisionApiKey] = useState('');

  useEffect(() => {
    void loadGeminiApiKey().then((saved) => {
      if (saved) setVisionApiKey((prev) => prev || saved);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const k = localStorage.getItem('moya_vision_key');
      if (k) setVisionApiKey(k);
    } else if (FileSystem.documentDirectory) {
      FileSystem.readAsStringAsync(`${FileSystem.documentDirectory}moya_vision_key.txt`)
        .then((k) => { if (k) setVisionApiKey(k.trim()); })
        .catch(() => {});
    }
  }, []);

  const saveVisionKey = (val: string) => {
    setVisionApiKey(val);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem('moya_vision_key', val.trim());
    } else if (FileSystem.documentDirectory) {
      FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}moya_vision_key.txt`, val.trim()).catch(() => {});
    }
  };

  const parsedPreview = useMemo(
    () => parseSpreadsheetProgram(importProgName.trim() || 'Черновик', importSheetText),
    [importProgName, importSheetText]
  );
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  const [showNewDayForm, setShowNewDayForm] = useState(false);
  const [newDayTitle, setNewDayTitle] = useState('');

  const activeProgram =
    programs.find((p) => p.id === selectedProgramId) || programs[0];

  const todayIso = localIsoDate(new Date());
  const weekStartIso = getMondayIso();
  const programSessions = sessions.filter((session) =>
    session.profileId === activeProfileId && session.programId === activeProgram?.id
  );
  const currentWeekSessions = programSessions.filter((session) => {
    const date = localIsoDate(new Date(session.finishedAt));
    return date >= weekStartIso && date <= todayIso;
  });
  const completedThisWeek = new Set(currentWeekSessions.map((session) => session.dayId));
  const weeklyCompletion = new Map<string, Set<string>>();
  programSessions.forEach((session) => {
    const date = localIsoDate(new Date(session.finishedAt));
    const monday = getMondayIso(new Date(`${date}T12:00:00`));
    if (!weeklyCompletion.has(monday)) weeklyCompletion.set(monday, new Set<string>());
    weeklyCompletion.get(monday)!.add(session.dayId);
  });
  const weeklyTarget = Math.max(1, activeProgram?.days.length || 1);
  let streakCursor = new Date(`${weekStartIso}T12:00:00`);
  if ((weeklyCompletion.get(weekStartIso)?.size || 0) < weeklyTarget) {
    streakCursor.setDate(streakCursor.getDate() - 7);
  }
  let completedWeekStreak = 0;
  for (let weekIndex = 0; weekIndex < 104; weekIndex += 1) {
    const weekKey = localIsoDate(streakCursor);
    if ((weeklyCompletion.get(weekKey)?.size || 0) < weeklyTarget) break;
    completedWeekStreak += 1;
    streakCursor.setDate(streakCursor.getDate() - 7);
  }

  // Отключен тяжёлый LayoutAnimation для мгновенной реакции интерфейса на слабых устройствах
  const animateLayout = () => {};

  const base64ToUint8Array = (b64: string): Uint8Array => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  };

  const runVisionOcr = async (base64Data: string, mimeType: string, fileName: string) => {
    const key = visionApiKey.trim();
    if (!key) {
      setImportStatus(
        `Фото «${fileName}» выбрано, но для авто-распознавания вставь Gemini API-ключ в поле выше (или впиши строки вручную ниже).`
      );
      return;
    }
    const ocrCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    ocrAbortRef.current = ocrCtrl;
    setIsImporting(true);
    setImportStatus(`Распознаю программу с фото «${fileName}»...`);
    try {
      const prompt =
        'Извлеки программу тренировок с изображения. Ответь ТОЛЬКО чистым текстом без markdown-разметки. ' +
        'Формат: строка с названием дня ("День 1: Название"), затем каждая строка упражнения через TAB: ' +
        '"Название упражнения\tПодходы × Повторы\tОтдых (напр. 2 мин)\tВес (если указан)".';
      await saveGeminiApiKey(key);
      const { text } = await callGeminiWithFallback({
        apiKey: key,
        task: 'food',
        fnName: 'runVisionOcr',
        signal: ocrCtrl?.signal,
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType || 'image/jpeg', data: base64Data } },
        ],
      });
      setImportSheetText(text.replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim());
      setImportStatus(`Фото «${fileName}» распознано. Проверь предпросмотр ниже и нажми «Зарегистрировать».`);
    } catch (err: any) {
      setImportStatus(`Ошибка распознавания фото: ${err?.message || 'проверь ключ и интернет'}`);
    } finally {
      ocrAbortRef.current = null;
      setIsImporting(false);
    }
  };

  const handleImportFile = async (mode: 'table' | 'photo') => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = mode === 'photo' ? 'image/*' : '.xlsx,.csv,.tsv,.txt';
      input.onchange = async (e: any) => {
        const file = e?.target?.files?.[0];
        if (!file) return;
        if (!importProgName.trim()) {
          setImportProgName(file.name.replace(/\.[^.]+$/i, ''));
        }
        try {
          if (mode === 'photo') {
            const reader = new FileReader();
            reader.onload = async () => {
              const dataUrl = String(reader.result || '');
              const prep = await prepareDataUrlForAi(dataUrl);
              await runVisionOcr(prep.base64, prep.mimeType, file.name);
            };
            reader.readAsDataURL(file);
            return;
          }
          if (/\.xlsx$/i.test(file.name)) {
            const buf = await file.arrayBuffer();
            const tsv = await parseXlsxBytesToTsv(new Uint8Array(buf));
            setImportSheetText(tsv);
            setImportStatus(`Excel «${file.name}» разобран. Проверь предпросмотр ниже.`);
            return;
          }
          const buf = await file.arrayBuffer();
          let txt = new TextDecoder('utf-8').decode(buf);
          if (txt.includes('\uFFFD')) {
            try { txt = new TextDecoder('windows-1251').decode(buf); } catch {}
          }
          setImportSheetText(txt);
          setImportStatus(`Таблица «${file.name}» загружена. Проверь предпросмотр ниже.`);
        } catch (err: any) {
          setImportStatus(err?.message || 'Не удалось прочитать файл.');
        }
      };
      input.click();
      return;
    }

    try {
      if (mode === 'photo') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setImportStatus('Нет доступа к галерее. Разреши доступ в настройках телефона.');
          return;
        }
        const mediaTypes = (ImagePicker as any).MediaType?.Images
          ? ['images']
          : (ImagePicker as any).MediaTypeOptions?.Images;
        const pick = await ImagePicker.launchImageLibraryAsync({
          mediaTypes,
          quality: 0.75,
          base64: true,
        });
        if (pick.canceled || !pick.assets?.[0]) return;
        const imgAsset = pick.assets[0];
        const fileName = imgAsset.fileName || 'program-photo.jpg';
        if (!importProgName.trim()) {
          setImportProgName(fileName.replace(/\.[^.]+$/i, ''));
        }
        const b64 =
          imgAsset.base64 ||
          (imgAsset.uri
            ? await FileSystem.readAsStringAsync(imgAsset.uri, { encoding: FileSystem.EncodingType.Base64 })
            : '');
        if (!b64) {
          setImportStatus('Не удалось прочитать изображение.');
          return;
        }
        await runVisionOcr(b64, imgAsset.mimeType || 'image/jpeg', fileName);
        return;
      }

      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/tab-separated-values',
          'text/plain',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const fileName = asset.name || 'table.csv';
      if (!importProgName.trim()) {
        setImportProgName(fileName.replace(/\.[^.]+$/i, ''));
      }

      if (/\.xlsx$/i.test(fileName)) {
        const b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const tsv = await parseXlsxBytesToTsv(base64ToUint8Array(b64));
        setImportSheetText(tsv);
        setImportStatus(`Excel «${fileName}» разобран. Проверь предпросмотр ниже.`);
        return;
      }

      const text = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      setImportSheetText(text);
      setImportStatus(`Таблица «${fileName}» загружена. Проверь предпросмотр ниже.`);
    } catch (err: any) {
      setImportStatus(err?.message || 'Ошибка чтения файла на устройстве.');
    }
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
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {activeProgram && (
        <GreekHeroHeader
          programTitle={activeProgram.name}
          doneCount={completedThisWeek.size}
          totalCount={Math.max(1, activeProgram.days.length)}
        />
      )}
      <View style={styles.homeWorkZone}>
      {/* 1. ТРЕНИРОВКА НА СЕГОДНЯ / ДЕНЬ ОТДЫХА + ЕДИНОЕ РАСПИСАНИЕ НЕДЕЛИ */}
      {activeProgram && (() => {
        const jsDay = new Date().getDay(); // 0=Вс, 1=Пн..6=Сб
        const weekdayIdx = jsDay === 0 ? 6 : jsDay - 1; // 0=Пн..6=Вс
        const weekLabels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
        const dayPatterns: RegExp[] = [
          /понедельник|\bпн\b/i,
          /вторник|\bвт\b/i,
          /среда|\bср\b/i,
          /четверг|\bчт\b/i,
          /пятница|\bпт\b/i,
          /суббота|\bсб\b/i,
          /воскресенье|\bвс\b/i,
        ];
        const days = activeProgram.days || [];

        // Extract explicit weekdays from titles if present
        const titleMatchedWeekdays: number[] = [];
        for (let i = 0; i < 7; i++) {
          if (days.some((d) => dayPatterns[i].test(d.title))) {
            titleMatchedWeekdays.push(i);
          }
        }

        const savedCustom = customWeekdaysByProgram[activeProgram.id];
        const activeWeekdays: number[] = Array.isArray(savedCustom)
          ? savedCustom
          : titleMatchedWeekdays;
        const hasSchedule = activeWeekdays.length > 0;

        // SINGLE SOURCE OF TRUTH: map weekday (0..6) -> WorkoutDayTemplate | null
        const dayByWeekday: Record<number, typeof days[number] | null> = {
          0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null,
        };
        if (hasSchedule && days.length > 0) {
          activeWeekdays.forEach((wd, slotIdx) => {
            const byTitle = days.find((d) => dayPatterns[wd].test(d.title));
            dayByWeekday[wd] = byTitle || days[slotIdx % days.length];
          });
        }

        const todayPlanned = hasSchedule ? dayByWeekday[weekdayIdx] : null;
        const todayAlreadyDone = todayPlanned ? completedThisWeek.has(todayPlanned.id) : false;

        // Next scheduled workout from the EXACT SAME map
        let nextScheduledDay = days.find((d) => !completedThisWeek.has(d.id)) || days[0] || null;
        let nextScheduledWdLabel = '';
        if (hasSchedule) {
          for (let offset = 1; offset <= 7; offset++) {
            const wd = (weekdayIdx + offset) % 7;
            if (dayByWeekday[wd]) {
              nextScheduledDay = dayByWeekday[wd];
              nextScheduledWdLabel = weekLabels[wd];
              break;
            }
          }
        }

        const isRestToday = hasSchedule && (!todayPlanned || todayAlreadyDone);
        const heroDay = hasSchedule ? (isRestToday ? nextScheduledDay : todayPlanned) : nextScheduledDay;
        const heroDayNum = heroDay ? Math.max(1, days.findIndex((d) => d.id === heroDay.id) + 1) : 1;

        return (
          <RevealBlock index={0}>
            {/* НЕДЕЛЯ (ИЗ РАСПИСАНИЯ + ВЫБОР ДНЕЙ) */}
            <View style={styles.weekStripCard}>
              <View style={styles.weekHeaderRow}>
                <Text style={styles.weekStripLabel}>
                  {!hasSchedule || editingWeekSchedule
                    ? 'Выбери дни тренировок'
                    : 'Эта неделя'}
                </Text>
                <TouchableOpacity
                  style={styles.weekEditBtn}
                  onPress={() => {
                    playUiFeedbackSound('tap');
                    setEditingWeekSchedule((v) => !v);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.weekEditBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                    {!hasSchedule || editingWeekSchedule ? 'Готово' : 'Изменить дни'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.weekStripRow}>
                {weekLabels.map((lbl, idx) => {
                  const plannedDay = dayByWeekday[idx];
                  const isDone = plannedDay ? completedThisWeek.has(plannedDay.id) : false;
                  const isTodayCell = idx === weekdayIdx;
                  const isInteractive = !hasSchedule || editingWeekSchedule;
                  const isSelectedDay = activeWeekdays.includes(idx);

                  return (
                    <TouchableOpacity
                      key={lbl}
                      style={[
                        styles.weekDayCell,
                        isTodayCell && styles.weekDayCellToday,
                        isSelectedDay && isInteractive && styles.weekDayCellSelected,
                        isDone && styles.weekDayCellDone,
                      ]}
                      disabled={!isInteractive}
                      onPress={() => toggleProgramWeekday(activeProgram.id, idx, activeWeekdays)}
                      activeOpacity={0.78}
                    >
                      <Text
                        style={[
                          styles.weekDayCellLbl,
                          (isTodayCell || (isSelectedDay && isInteractive)) && { color: COLORS.neon, fontWeight: '700' },
                          isDone && { color: COLORS.success },
                        ]}
                      >
                        {lbl}
                      </Text>
                      <Text
                        style={[
                          styles.weekDayStatusMicro,
                          plannedDay && { color: COLORS.neon },
                          isDone && { color: COLORS.success },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                      >
                        {!hasSchedule
                          ? '—'
                          : isDone
                          ? 'Готово'
                          : plannedDay
                          ? 'Трен'
                          : 'Отд'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.weekLegendRow}>
                <Text style={[styles.weekLegendItem, { color: COLORS.neon }]}>● Тренировка</Text>
                <Text style={[styles.weekLegendItem, { color: COLORS.textMuted }]}>● Отдых</Text>
                <Text style={[styles.weekLegendItem, { color: COLORS.success }]}>● Выполнено</Text>
              </View>
            </View>
          </RevealBlock>
        );
      })()}

      <SleepWidgetCard
        styles={styles}
        sessions={sessions}
        deloadAssessment={deloadAssessment}
        setDeloadUntilIso={setDeloadUntilIso}
        sleepSummary={sleepSummary}
        sleepEditorOpen={sleepEditorOpen}
        setSleepEditorOpen={setSleepEditorOpen}
        handleAskSleepAi={handleAskSleepAi}
        sleepAiBusy={sleepAiBusy}
        sleepAiAdvice={sleepAiAdvice}
        setSleepAiAdvice={setSleepAiAdvice}
        pendingAutoSleep={pendingAutoSleep}
        setPendingAutoSleep={setPendingAutoSleep}
        setSleepLogs={setSleepLogs}
        setBedtimeActive={setBedtimeActive}
        handleRemoveSleepSession={handleRemoveSleepSession}
        customSleepInput={customSleepInput}
        setCustomSleepInput={setCustomSleepInput}
        parsedSleepDraft={parsedSleepDraft}
        handleCommitSleepDraft={handleCommitSleepDraft}
        randomQuoteIndex={randomQuoteIndex}
        showExplicitQuote={showExplicitQuote}
        setShowExplicitQuote={setShowExplicitQuote}
        handleNextRandomQuote={handleNextRandomQuote}
      />

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { flex: 1, minWidth: 0 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>Твои программы</Text>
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
            <Text style={styles.sheetImportBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Из Excel</Text>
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
            <Text style={styles.newProgBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>+ Сплит</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ProgramDaysList
        styles={styles}
        programs={programs}
        activeProgram={activeProgram}
        activeProfileId={activeProfileId}
        sessions={sessions}
        completedThisWeek={completedThisWeek}
        cardioEnabled={cardioEnabled}
        animateLayout={animateLayout}
        showSheetImport={showSheetImport}
        setShowSheetImport={setShowSheetImport}
        importProgName={importProgName}
        setImportProgName={setImportProgName}
        importSheetText={importSheetText}
        setImportSheetText={setImportSheetText}
        importStatus={importStatus}
        isImporting={isImporting}
        parsedPreview={parsedPreview}
        visionApiKey={visionApiKey}
        saveVisionKey={saveVisionKey}
        ocrAbortRef={ocrAbortRef}
        handleImportFile={handleImportFile}
        handleConfirmSheetImport={handleConfirmSheetImport}
        showNewProgramForm={showNewProgramForm}
        setShowNewProgramForm={setShowNewProgramForm}
        newProgName={newProgName}
        setNewProgName={setNewProgName}
        newProgDesc={newProgDesc}
        setNewProgDesc={setNewProgDesc}
        handleCreateProgram={handleCreateProgram}
        setSelectedProgramId={setSelectedProgramId}
        handleDeleteProgram={handleDeleteProgram}
        showNewDayForm={showNewDayForm}
        setShowNewDayForm={setShowNewDayForm}
        newDayTitle={newDayTitle}
        setNewDayTitle={setNewDayTitle}
        handleAddDayToProgram={handleAddDayToProgram}
        editingDayId={editingDayId}
        setEditingDayId={setEditingDayId}
        handleDeleteDay={handleDeleteDay}
        handleMoveExercise={handleMoveExercise}
        handleDeleteExercise={handleDeleteExercise}
        newExName={newExName}
        setNewExName={setNewExName}
        newExSets={newExSets}
        setNewExSets={setNewExSets}
        newExReps={newExReps}
        setNewExReps={setNewExReps}
        newExRest={newExRest}
        setNewExRest={setNewExRest}
        handleAddExercise={handleAddExercise}
        prepareSessionDay={prepareSessionDay}
        setPendingWarmup={setPendingWarmup}
        memoExpanded={memoExpanded}
        setMemoExpanded={setMemoExpanded}
        memoDayIdx={memoDayIdx}
        setMemoDayIdx={setMemoDayIdx}
        memoChecked={memoChecked}
        setMemoChecked={setMemoChecked}
      />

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
      </View>
    </ScrollView>
  );
});

