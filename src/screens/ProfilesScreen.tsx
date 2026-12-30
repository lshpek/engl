import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  DEFAULT_FOOD_PROMPT,
  GeminiCoachTone,
  GeminiModelId,
  loadGeminiApiKey,
  loadGeminiCoachTone,
  loadGeminiFoodPrompt,
  loadGeminiModel,
  saveGeminiApiKey,
  saveGeminiCoachTone,
  saveGeminiFoodPrompt,
  saveGeminiModel,
  BackupApiKeyEntry,
  detectApiKeyProvider,
  loadBackupApiKeys,
  maskApiKey,
  saveBackupApiKeys,
  ModelPingResult,
  testGeminiModels,
  testSingleQuickAi,
  testSingleBackupKeyModels,
  humanizeAiError,
  loadHandMeasurements,
  saveHandMeasurements,
} from '../utils/geminiNutrition';
import {
  UserProfile,
  GoogleAccountSession,
  GoalType,
  JointFlagKey,
  AppDatabase,
  UserPreferences,
  ProgramTemplate,
} from '../types';
import { COLORS, CONCENTRIC_RADII, DEFAULT_PREFERENCES, FONTS, GLASS_SURFACE, GOAL_LABELS, HIT_SLOP_SM, useThemeStyles, useReduceMotion, getSelectedContour } from '../constants/theme';
import {
  calculateNutritionTargets,
  playUiFeedbackSound,
} from '../utils/calculations';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { RevealBlock } from '../components/ScreenReveal';
import { BodyWeightCard } from '../components/BodyWeightCard';
import { UndoToast } from '../components/UndoToast';
import { hapticLight, hapticSelect } from '../utils/haptics';
import { FoodDatabaseManagerModal } from '../components/FoodDatabaseManagerModal';
import { loadCachedBarcodes, loadFoodReferenceDb } from '../utils/foodReferenceDb';
import { JOINT_OPTIONS } from '../utils/jointProtection';
import { loadRawStorageItem, saveJsonStorage } from '../storage/uiPrefsStorage';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { localIsoDate } from '../utils/week';
import {
  CheckCircle2,
  Trash2,
  Plus,
  Download,
  Upload,
  Settings,
  Flame,
  Heart,
  Shield,
  ShieldAlert,
  Database,
  ChevronRight,

  Copy,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  RotateCcw,
  Palette, Sliders,
  X,
} from 'lucide-react-native';

import { createProfilesStyles } from './profiles/styles';
import { AiSettingsTab } from './profiles/AiSettingsTab';
import { WorkoutAndSystemTabs } from './profiles/WorkoutAndSystemTabs';
import { BackupSectionCard } from './profiles/BackupSectionCard';
import { JointProtectionCard } from './profiles/JointProtectionCard';
interface Props {
  db: AppDatabase;
  profiles: UserProfile[];
  activeProfileId: string;
  activeProgram?: ProgramTemplate;
  googleAccount: GoogleAccountSession | null;
  onSelectProfile: (id: string) => void;
  onCreateNewProfile: () => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onDeleteProfile: (id: string) => void;
  onImportDatabase: (newDb: AppDatabase) => void;
  onSignOutGoogle: () => void; onOpenThemeModal?: () => void;
}


export const ProfilesScreen: React.FC<Props> = React.memo(({
  db,
  profiles,
  activeProfileId,
  activeProgram,
  googleAccount,
  onSelectProfile,
  onCreateNewProfile,
  onUpdateProfile,
  onDeleteProfile,
  onImportDatabase,
  onSignOutGoogle, onOpenThemeModal,
}) => {
  const styles = useThemeStyles(createProfilesStyles);
  const reduceMotion = useReduceMotion();
  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const prefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...(activeProfile?.preferences || {}),
  };

  const [newWeightInput, setNewWeightInput] = useState(
    activeProfile ? String(activeProfile.weight) : '70'
  );

  useEffect(() => {
    setNewWeightInput(activeProfile ? String(activeProfile.weight) : '');
  }, [activeProfile?.id]);
  const [localGoal, setLocalGoal] = useState<GoalType>(activeProfile?.goal || 'mass');
  const [localJointFlags, setLocalJointFlags] = useState<JointFlagKey[]>(activeProfile?.jointFlags || []);

  useEffect(() => {
    if (activeProfile?.goal) setLocalGoal(activeProfile.goal);
  }, [activeProfile?.id, activeProfile?.goal]);

  useEffect(() => {
    setLocalJointFlags(activeProfile?.jointFlags || []);
  }, [activeProfile?.id, activeProfile?.jointFlags]);

  const handleToggleJointFlag = (joint: JointFlagKey) => {
    if (!activeProfile) return;
    playUiFeedbackSound('tap');
    const next = localJointFlags.includes(joint)
      ? localJointFlags.filter((j) => j !== joint)
      : [...localJointFlags, joint];
    setLocalJointFlags(next);
    requestAnimationFrame(() => {
      onUpdateProfile({ ...activeProfile, jointFlags: next });
    });
  };

  const [settingsTab, setSettingsTab] = useState<'ai' | 'workout' | 'system'>('ai');
  const settingsTabAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => () => { settingsTabAnim.stopAnimation(); }, [settingsTabAnim]);
  const switchSettingsTab = (tabId: 'ai' | 'workout' | 'system') => {
    if (tabId === settingsTab) return;
    playUiFeedbackSound('tap');
    setSettingsTab(tabId);
    settingsTabAnim.stopAnimation();
    if (reduceMotion) {
      settingsTabAnim.setValue(1);
      return;
    }
    settingsTabAnim.setValue(0);
    Animated.timing(settingsTabAnim, {
      toValue: 1,
      duration: 155,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiKeyVisible, setAiKeyVisible] = useState(false);
  const [aiModel, setAiModel] = useState<GeminiModelId>('auto');
  const [aiTone, setAiTone] = useState<GeminiCoachTone>('strict');
  const [aiPromptInput, setAiPromptInput] = useState(DEFAULT_FOOD_PROMPT);
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [showAdvancedSection, setShowAdvancedSection] = useState(false);
  const [handLengthCm, setHandLengthCm] = useState('17.5');
  const [palmWidthCm, setPalmWidthCm] = useState('8.5');
  const [aiStatusMsg, setAiStatusMsg] = useState('');
  const [aiTesting, setAiTesting] = useState(false);
  const aiTestAbortRef = useRef<AbortController | null>(null);
  const [aiModelChecks, setAiModelChecks] = useState<ModelPingResult[]>([]);
  const [backupApiKeys, setBackupApiKeys] = useState<BackupApiKeyEntry[]>([]);
  const [showBackupKeys, setShowBackupKeys] = useState(false);
  const [newBackupKeyInput, setNewBackupKeyInput] = useState('');
  const [backupKeyTests, setBackupKeyTests] = useState<Record<string, { status: 'testing' | 'ok' | 'err'; msg?: string; models?: ModelPingResult[] }>>({});

  const [showFoodDbModal, setShowFoodDbModal] = useState(false);
  const [foodDbCounts, setFoodDbCounts] = useState<{ refs: number; barcodes: number }>({ refs: 0, barcodes: 0 });
  useEffect(() => {
    Promise.all([loadFoodReferenceDb(), loadCachedBarcodes()]).then(([r, b]) => {
      setFoodDbCounts({ refs: r.length, barcodes: b.length });
    });
  }, [activeProfile?.id]);
  const [showBackupCard, setShowBackupCard] = useState(false);
  const [showBackupBox, setShowBackupBox] = useState(false);
  const [backupJsonText, setBackupJsonText] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      loadGeminiApiKey(),
      loadGeminiModel(),
      loadGeminiCoachTone(),
      loadGeminiFoodPrompt(),
      loadBackupApiKeys(),
      loadHandMeasurements(),
    ]).then(([k, m, t, p, bKeys, hDims]) => {
      if (!mounted) return;
      setAiKeyInput(k);
      setAiModel(m);
      setAiTone(t);
      setAiPromptInput(p || DEFAULT_FOOD_PROMPT);
      setBackupApiKeys(bKeys || []);
      if (hDims) { setHandLengthCm(hDims.handLengthCm); setPalmWidthCm(hDims.palmWidthCm); }
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const handleSaveAiKey = async () => {
    await saveGeminiApiKey(aiKeyInput.trim());
    setAiStatusMsg(aiKeyInput.trim() ? 'API-ключ сохранён.' : 'API-ключ очищен.');
  };

  const handleSelectAiModel = async (m: GeminiModelId) => {
    setAiModel(m);
    await saveGeminiModel(m);
    setAiStatusMsg(`Модель: ${m === 'auto' ? 'Авто-каскад' : m}`);
  };

  const handleSelectAiTone = async (t: GeminiCoachTone) => {
    setAiTone(t);
    await saveGeminiCoachTone(t);
    setAiStatusMsg(
      t === 'strict' ? 'Тон AI: строгий тренер' : t === 'concise' ? 'Тон AI: коротко по цифрам' : 'Тон AI: дружеский напарник'
    );
  };

  const handleAddBackupKey = async () => {
    const clean = newBackupKeyInput.trim();
    if (clean.length < 10) {
      setAiStatusMsg('Вставь корректный ключ Gemini (AIza...) или OpenRouter (sk-or-...).');
      return;
    }
    const provider = detectApiKeyProvider(clean);
    const entry: BackupApiKeyEntry = {
      id: `bk_${Date.now()}`,
      provider,
      key: clean,
    };
    const next = [...backupApiKeys, entry];
    setBackupApiKeys(next);
    setNewBackupKeyInput('');
    await saveBackupApiKeys(next);
    setAiStatusMsg(`Добавлен запасной ключ (${provider === 'openrouter' ? 'OpenRouter' : 'Gemini'}).`);
  };

  const handleDeleteBackupKey = async (id: string) => {
    const next = backupApiKeys.filter((k) => k.id !== id);
    setBackupApiKeys(next);
    setBackupKeyTests((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    await saveBackupApiKeys(next);
  };

  const handleTestBackupKey = async (entry: BackupApiKeyEntry) => {
    setBackupKeyTests((prev) => ({
      ...prev,
      [entry.id]: { status: 'testing', msg: 'Проверяю все модели пула…', models: [] },
    }));
    try {
      const rows = await testSingleBackupKeyModels(entry, (partial) => {
        const okCount = partial.filter((r) => r.status === 'ok').length;
        const doneCount = partial.filter((r) => r.status !== 'testing').length;
        setBackupKeyTests((prev) => ({
          ...prev,
          [entry.id]: {
            status: 'testing',
            msg: `Проверка: ${doneCount}/${partial.length}, ОК: ${okCount}`,
            models: partial,
          },
        }));
      });
      const okCount = rows.filter((r) => r.status === 'ok').length;
      setBackupKeyTests((prev) => ({
        ...prev,
        [entry.id]: {
          status: okCount > 0 ? 'ok' : 'err',
          msg: `Ответили: ${okCount} из ${rows.length}`,
          models: rows,
        },
      }));
    } catch (err: any) {
      setBackupKeyTests((prev) => ({
        ...prev,
        [entry.id]: {
          status: 'err',
          msg: humanizeAiError(err?.message || 'Ошибка проверки ключа'),
          models: [],
        },
      }));
    }
  };

  const handleTestAi = async () => {
    if (aiTesting) {
      aiTestAbortRef.current?.abort();
      setAiTesting(false);
      setAiStatusMsg('Проверка отменена.');
      return;
    }
    const key = aiKeyInput.trim();
    if (!key) {
      setAiModelChecks([]);
      setAiStatusMsg('Сначала вставь API-ключ (Gemini или OpenRouter).');
      return;
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    aiTestAbortRef.current = ctrl;
    setAiTesting(true);
    setAiModelChecks([]);
    setAiStatusMsg('Ждём ответ… (1 запрос)');
    try {
      await saveGeminiApiKey(key);
      const row = await testSingleQuickAi({
        apiKey: key,
        preferredModel: aiModel,
        signal: ctrl?.signal,
      });
      setAiModelChecks([row]);
      setAiStatusMsg(
        row.status === 'ok'
          ? `Связь ОК: ${row.resolvedModel || row.model} (${row.ms} мс)`
          : `Нет ответа (${row.model}): ${row.error || 'ошибка'}`
      );
    } catch (err: any) {
      setAiStatusMsg(`Ошибка: ${err?.message || 'проверь ключ и интернет'}`);
    } finally {
      aiTestAbortRef.current = null;
      setAiTesting(false);
    }
  };

  const handleTestAllModels = async () => {
    if (aiTesting) {
      aiTestAbortRef.current?.abort();
      setAiTesting(false);
      setAiStatusMsg('Проверка отменена.');
      return;
    }
    const key = aiKeyInput.trim();
    if (!key) {
      setAiModelChecks([]);
      setAiStatusMsg('Сначала вставь API-ключ (Gemini или OpenRouter).');
      return;
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    aiTestAbortRef.current = ctrl;
    setAiTesting(true);
    setAiModelChecks([]);
    setAiStatusMsg('Ждём ответ от всех моделей…');
    try {
      await saveGeminiApiKey(key);
      const rows = await testGeminiModels({
        apiKey: key,
        preferredModel: 'auto',
        signal: ctrl?.signal,
        onUpdate: (partial) => {
          setAiModelChecks(partial);
          const okCount = partial.filter((r) => r.status === 'ok').length;
          const doneCount = partial.filter((r) => r.status !== 'testing').length;
          if (doneCount < partial.length) {
            setAiStatusMsg(`Ждём ответ… (${doneCount}/${partial.length}, ОК: ${okCount})`);
          }
        },
      });
      setAiModelChecks(rows);
      const okCount = rows.filter((r) => r.status === 'ok').length;
      setAiStatusMsg(`Ответили: ${okCount} из ${rows.length}`);
    } catch (err: any) {
      setAiStatusMsg(`Ошибка: ${err?.message || 'проверь ключ и интернет'}`);
    } finally {
      aiTestAbortRef.current = null;
      setAiTesting(false);
    }
  };

  const animate = () => {};

  const sortedWeightEntries = useMemo(
    () =>
      activeProfile
        ? activeProfile.weightHistory
            .map((entry, index) => ({ ...entry, sourceIndex: index }))
            .sort((a, b) => a.date.localeCompare(b.date) || String(a.loggedAt || '').localeCompare(String(b.loggedAt || '')))
        : [],
    [activeProfile?.weightHistory]
  );

  const handleLogBodyWeight = () => {
    if (!activeProfile) return;
    const parsed = parseFloat(newWeightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 300) return;
    playUiFeedbackSound('finishSet');
    animate();
    const today = localIsoDate(new Date());
    const history = [...(activeProfile.weightHistory || [])];
    const nextEntry = { date: today, loggedAt: new Date().toISOString(), weight: parsed };
    history.push(nextEntry);
    history.sort((a, b) => a.date.localeCompare(b.date) || String(a.loggedAt || '').localeCompare(String(b.loggedAt || '')));
    onUpdateProfile({ ...activeProfile, weight: parsed, weightHistory: history });
    setNewWeightInput('');
  };

  const [weightUndoToast, setWeightUndoToast] = useState<{ message: string; prevHistory: typeof activeProfile.weightHistory; prevWeight: number } | null>(null);

  const handleDeleteWeightEntry = (sourceIndex: number, date: string) => {
    const prevHistory = activeProfile.weightHistory || [];
    const prevWeight = activeProfile.weight;
    const nextHistory = prevHistory.filter((_, idx) => idx !== sourceIndex);
    const latestWeight = nextHistory.length > 0 ? nextHistory[nextHistory.length - 1].weight : prevWeight;
    hapticLight();
    onUpdateProfile({
      ...activeProfile,
      weight: latestWeight,
      weightHistory: nextHistory,
    });
    setWeightUndoToast({
      message: `Замер веса (${date}) удалён`,
      prevHistory,
      prevWeight,
    });
  };

  const handleToggleCardio = () => {
    if (!activeProfile) return;
    const enabled = activeProfile.cardioEnabled !== false;
    onUpdateProfile({ ...activeProfile, cardioEnabled: !enabled });
  };


  const handleTogglePreference = (key: keyof UserPreferences) => {
    if (!activeProfile) return;
    playUiFeedbackSound('tap');
    animate();
    const nextPrefs: UserPreferences = {
      ...prefs,
      [key]: !prefs[key],
    };
    onUpdateProfile({
      ...activeProfile,
      preferences: nextPrefs,
    });
  };

  const handleSwitchGoal = (goal: GoalType) => {
    if (!activeProfile || goal === localGoal) return;
    setLocalGoal(goal);
    playUiFeedbackSound('tap');
    requestAnimationFrame(() => {
      onUpdateProfile({ ...activeProfile, goal });
    });
  };

  const buildFullBackupEnvelope = async () => {
    // Включаем все пользовательские данные (профили, программы, тренировки, еда, сон, эталоны),
    // строго БЕЗ API-ключей Gemini / OpenRouter!
    let sleepLogs: any[] = [];
    let foodReferences: any[] = [];
    let barcodeCache: any[] = [];
    try {
      const [rawSleep, rawRefs, rawBarcodes] = await Promise.all([
        loadRawStorageItem('moya_sleep_logs_v1'),
        loadRawStorageItem('moya_food_ref_db_v1'),
        loadRawStorageItem('moya_barcode_cache_v1'),
      ]);
      if (rawSleep) sleepLogs = JSON.parse(rawSleep);
      if (rawRefs) foodReferences = JSON.parse(rawRefs);
      if (rawBarcodes) barcodeCache = JSON.parse(rawBarcodes);
    } catch {}
    return JSON.stringify({
      format: 'iron-forge-backup',
      version: 2,
      createdAt: new Date().toISOString(),
      includesApiKeys: false,
      database: db,
      sleepLogs: Array.isArray(sleepLogs) ? sleepLogs : [],
      foodReferences: Array.isArray(foodReferences) ? foodReferences : [],
      barcodeCache: Array.isArray(barcodeCache) ? barcodeCache : [],
    }, null, 2);
  };

  const handleExportBackup = async () => {
    const content = await buildFullBackupEnvelope();
    setBackupJsonText(content);
    setShowBackupBox(true);
    setBackupStatus('Резервная копия готова (без API-ключей). Можно скопировать или скачать файлом.');
  };

  const handleExportBackupFile = async () => {
    const content = await buildFullBackupEnvelope();
    const fileName = `iron-forge-backup-${localIsoDate(new Date())}.json`;
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = fileName;
        anchor.click();
        URL.revokeObjectURL(url);
        setBackupStatus('Резервная копия скачана. Храни её отдельно от телефона.');
        return;
      }
      const base = FileSystem.documentDirectory;
      if (!base) throw new Error('Каталог документов недоступен');
      const uri = `${base}${fileName}`;
      await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Сохранить резервную копию МОЙЯ' });
      setBackupStatus('Файл резервной копии подготовлен. Сохрани его в удобное место.');
    } catch (error) {
      setBackupStatus('Не удалось создать файл. Используй текстовый JSON-экспорт ниже.');
      console.warn('Backup export error:', error);
    }
  };

  const stripUnsafeKeys = (val: any, depth = 0): any => {
    if (depth > 10 || val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) return val.map((item) => stripUnsafeKeys(item, depth + 1));
    const clean: Record<string, any> = {};
    for (const k of Object.keys(val)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      clean[k] = stripUnsafeKeys(val[k], depth + 1);
    }
    return clean;
  };

  const validateAndConfirmImport = (rawInput: any) => {
    const input = stripUnsafeKeys(rawInput);
    const parsed = input?.format === 'iron-forge-backup' ? input.database : input;
    const validProfiles = Array.isArray(parsed?.profiles) && parsed.profiles.length > 0 && parsed.profiles.length <= 20 && parsed.profiles.every((profile: any) =>
      profile && typeof profile.id === 'string' && typeof profile.name === 'string' &&
      Number.isFinite(Number(profile.age)) && Number(profile.age) >= 10 && Number(profile.age) <= 110 &&
      Number.isFinite(Number(profile.weight)) && Number(profile.weight) >= 25 && Number(profile.weight) <= 350 &&
      Number.isFinite(Number(profile.height)) && Number(profile.height) >= 100 && Number(profile.height) <= 250 && Array.isArray(profile.weightHistory) &&
      profile.weightHistory.every((entry: any) => entry && typeof entry.date === 'string' && Number.isFinite(Number(entry.weight))) &&
      (profile.measurementsHistory === undefined || (Array.isArray(profile.measurementsHistory) && profile.measurementsHistory.every((entry: any) => entry && typeof entry.date === 'string')))
    );
    const validPrograms = Array.isArray(parsed?.programs) && parsed.programs.length > 0 && parsed.programs.every((program: any) =>
      program && typeof program.id === 'string' && Array.isArray(program.days) && program.days.length > 0 &&
      program.days.every((day: any) => day && typeof day.id === 'string' && Array.isArray(day.exercises) &&
        day.exercises.every((exercise: any) => exercise && typeof exercise.id === 'string' && typeof exercise.name === 'string'))
    );
    const validSessions = Array.isArray(parsed?.sessions) && parsed.sessions.every((session: any) =>
      session && typeof session.id === 'string' && typeof session.profileId === 'string' &&
      typeof session.finishedAt === 'string' && Array.isArray(session.exercises) &&
      session.exercises.every((exercise: any) => exercise && typeof exercise.name === 'string' && Array.isArray(exercise.sets) &&
        exercise.sets.every((set: any) => set && typeof set.completed === 'boolean'))
    );
    if (!validProfiles || !validPrograms || !validSessions) {
      setBackupStatus('Файл не похож на резервную копию МОЙЯ или содержит повреждённые данные. Текущая база не изменена.');
      return;
    }
    setConfirmState({
      title: 'Восстановить резервную копию?',
      message: 'Текущие профили, программы и история будут заменены данными файла. Сначала сохрани текущую копию, если она нужна.',
      confirmLabel: 'Восстановить',
      onConfirm: () => {
        onImportDatabase({
          googleAccount: parsed.googleAccount ?? db.googleAccount,
          activeProfileId: parsed.profiles.some((profile: any) => profile.id === parsed.activeProfileId)
            ? parsed.activeProfileId
            : parsed.profiles[0]?.id ?? null,
          profiles: parsed.profiles,
          programs: parsed.programs,
          sessions: parsed.sessions,
          activeDraft: parsed.activeDraft ?? null,
          personalizationVersion: parsed.personalizationVersion,
        });
        if (Array.isArray(input?.sleepLogs)) {
          saveJsonStorage('moya_sleep_logs_v1', input.sleepLogs).catch(() => {});
        }
        if (Array.isArray(input?.foodReferences)) {
          saveJsonStorage('moya_food_ref_db_v1', input.foodReferences).catch(() => {});
        }
        if (Array.isArray(input?.barcodeCache)) {
          saveJsonStorage('moya_barcode_cache_v1', input.barcodeCache).catch(() => {});
        }
        setBackupStatus('Резервная копия восстановлена (API-ключи не затронуты).');
        setConfirmState(null);
      },
    });
  };

  const handleImportBackupFile = async () => {
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = '.json,application/json';
        input.onchange = (event: any) => {
          const file = event?.target?.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            try { validateAndConfirmImport(JSON.parse(String(reader.result || ''))); }
            catch { setBackupStatus('Не удалось прочитать JSON. Проверь файл.'); }
          };
          reader.readAsText(file, 'utf-8');
        };
        input.click();
        return;
      }
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.[0]) return;
      const content = await FileSystem.readAsStringAsync(result.assets[0].uri, { encoding: FileSystem.EncodingType.UTF8 });
      validateAndConfirmImport(JSON.parse(content));
    } catch (error) {
      setBackupStatus('Не удалось импортировать файл. Проверь, что это JSON-бэкап МОЙЯ.');
      console.warn('Backup import error:', error);
    }
  };

  const handleImportBackup = () => {
    try { validateAndConfirmImport(JSON.parse(backupJsonText.trim())); }
    catch { setBackupStatus('Некорректный JSON.'); }
  };

  const nutrition = activeProfile
    ? calculateNutritionTargets(
        activeProfile.weight,
        activeProfile.height,
        activeProfile.age,
        activeProfile.goal,
        activeProgram,
        activeProfile.cardioEnabled !== false,
        activeProfile.gender
      )
    : null;

  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Аккаунт */}
      {/* Закреплённый личный пост в самом верху профиля */}
      <View style={styles.pinnedLoveCard}>
        <View style={styles.pinnedLoveTop}>
          <View style={styles.pinnedLoveIcon}>
            <Heart size={14} color="#FF5C8A" fill="#FF5C8A" />
          </View>
          <Text style={styles.pinnedLoveEyebrow}>Закреплено</Text>
        </View>
        <Text style={styles.pinnedLoveText}>Люблю Соню Климову — будущая жинка</Text>
      </View>

      {activeProfile && (
        <>
          <BodyWeightCard
            currentWeight={activeProfile.weight}
            weightInput={newWeightInput}
            onChangeWeightInput={setNewWeightInput}
            onSaveWeight={handleLogBodyWeight}
            entries={sortedWeightEntries}
            onDeleteEntry={handleDeleteWeightEntry}
          />

          {/* Персональный ориентир КБЖУ с учётом активности и переключателя кардио */}
          {nutrition && (
            <View style={styles.editorCard}>
              <View style={styles.rowTitle}>
                <Flame size={14} color={COLORS.neon} />
                <Text style={styles.editorTitle}>
                  Твои дневные ориентиры
                </Text>
              </View>

              <TouchableOpacity style={styles.cardioToggleRow} onPress={handleToggleCardio} activeOpacity={0.85}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardioToggleTitle}>Кардио после силовой</Text>
                  <Text style={styles.cardioToggleSub}>Учитывать дополнительную нагрузку в расчёте</Text>
                </View>
                <View style={[styles.switchPill, activeProfile.cardioEnabled !== false && styles.switchPillOn]}>
                  <Text style={[styles.switchPillText, activeProfile.cardioEnabled !== false && { color: COLORS.onAccent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{activeProfile.cardioEnabled !== false ? 'Вкл' : 'Выкл'}</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.macroStripCard}>
                <View style={styles.macroStripCol}>
                  <Text style={[styles.evenMacroVal, { color: COLORS.neon }]}>{nutrition.kcal}</Text>
                  <Text style={styles.evenMacroLabel}>ККАЛ</Text>
                </View>
                <View style={styles.macroStripDiv} />
                <View style={styles.macroStripCol}>
                  <Text style={[styles.evenMacroVal, { color: COLORS.cyan }]}>{nutrition.protein} г</Text>
                  <Text style={styles.evenMacroLabel}>Белки</Text>
                </View>
                <View style={styles.macroStripDiv} />
                <View style={styles.macroStripCol}>
                  <Text style={[styles.evenMacroVal, { color: COLORS.gold }]}>{nutrition.fats} г</Text>
                  <Text style={styles.evenMacroLabel}>Жиры</Text>
                </View>
                <View style={styles.macroStripDiv} />
                <View style={styles.macroStripCol}>
                  <Text style={[styles.evenMacroVal, { color: COLORS.success }]}>{nutrition.carbs} г</Text>
                  <Text style={styles.evenMacroLabel}>Углев.</Text>
                </View>
              </View>

              <View style={styles.microStripCard}>
                <View style={styles.macroStripCol}>
                  <Text style={styles.microVal}>≤ {Math.floor(nutrition.kcal * 0.1 / 4)} г</Text>
                  <Text style={styles.microLabel}>Сахар</Text>
                </View>
                <View style={styles.macroStripDiv} />
                <View style={styles.macroStripCol}>
                  <Text style={styles.microVal}>{'< 5 г'}</Text>
                  <Text style={styles.microLabel}>Соль</Text>
                </View>
                <View style={styles.macroStripDiv} />
                <View style={styles.macroStripCol}>
                  <Text style={styles.microVal}>≥ 25 г</Text>
                  <Text style={styles.microLabel}>Клетч.</Text>
                </View>
                <View style={styles.macroStripDiv} />
                <View style={styles.macroStripCol}>
                  <Text style={styles.microVal}>≈ {nutrition.waterLiters} л</Text>
                  <Text style={styles.microLabel}>Вода</Text>
                </View>
              </View>

              <View style={styles.goalSection}>
                <Text style={styles.goalSectionTitle}>Цель</Text>
                <View style={styles.goalList}>
                  {(['mass', 'recomp', 'strength', 'maintenance', 'cut'] as GoalType[]).map((g, gIdx) => {
                    const selected = localGoal === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        style={[styles.goalRowCard, gIdx > 0 && styles.groupedRowDivider, selected && styles.goalRowCardActive]}
                        onPress={() => handleSwitchGoal(g)}
                        activeOpacity={0.78}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.goalChoiceTitle, selected && styles.goalChoiceTitleActive]}>{GOAL_LABELS[g].title}</Text>
                          <Text style={styles.goalChoiceDesc}>{GOAL_LABELS[g].desc}</Text>
                        </View>
                        {selected ? <CheckCircle2 size={16} color={COLORS.neon} /> : <View style={styles.goalChoiceEmpty} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          <JointProtectionCard
            styles={styles}
            localJointFlags={localJointFlags}
            handleToggleJointFlag={handleToggleJointFlag}
          />
        </>
      )}

      {onOpenThemeModal && (
        <TouchableOpacity style={styles.advancedAccordionCard} onPress={() => { hapticSelect(); onOpenThemeModal(); }} activeOpacity={0.85}>
          <View style={styles.foodDbIconBox}><Palette size={16} color={COLORS.neon} /></View>
          <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.foodDbCardTitle}>Оформление и темы</Text><Text style={styles.foodDbCardSub} numberOfLines={1}>Темы, свой задний фон (55–85%) и аватар</Text></View>
          <ChevronRight size={16} color={COLORS.textSecondary} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.advancedAccordionCard}
        onPress={() => {
          hapticSelect();
          setShowAdvancedSection((v) => !v);
        }}
        activeOpacity={0.85}
      >
        <View style={styles.foodDbIconBox}>
          <Sliders size={16} color={COLORS.neon} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.foodDbCardTitle}>Расширенные</Text>
            <View style={[styles.aiStatusBadge, aiKeyInput.trim() ? styles.aiStatusBadgeOn : null]}>
              <View style={[styles.aiStatusDot, aiKeyInput.trim() ? styles.aiStatusDotOn : null]} />
              <Text style={[styles.aiStatusBadgeText, aiKeyInput.trim() ? { color: COLORS.success } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                {aiKeyInput.trim() ? 'AI активен' : 'Офлайн'}
              </Text>
            </View>
          </View>
          <Text style={styles.foodDbCardSub} numberOfLines={1}>
            AI-ключи, модель, база еды и резервная копия
          </Text>
        </View>
        <ChevronRight
          size={16}
          color={COLORS.textSecondary}
          style={showAdvancedSection ? { transform: [{ rotate: '90deg' }] } : undefined}
        />
      </TouchableOpacity>

      {showAdvancedSection && (
      <>
      {/* УПРАВЛЕНИЕ ЛОКАЛЬНОЙ БАЗОЙ ЭТАЛОНОВ ЕДЫ И ШТРИХКОДОВ */}
      <TouchableOpacity
        style={styles.foodDbEntryCard}
        onPress={() => {
          playUiFeedbackSound('tap');
          setShowFoodDbModal(true);
        }}
        activeOpacity={0.85}
      >
        <View style={styles.foodDbIconBox}>
          <Database size={16} color={COLORS.neon} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.foodDbCardTitle}>Моя база еды и штрихкодов</Text>
          <Text style={styles.foodDbCardSub}>
            Эталонов: {foodDbCounts.refs}, штрихкодов: {foodDbCounts.barcodes}
          </Text>
        </View>
        <View style={styles.foodDbOpenPill}>
          <Text style={styles.foodDbOpenText}>Открыть</Text>
          <ChevronRight size={13} color={COLORS.neon} />
        </View>
      </TouchableOpacity>

      {/* ОТДЕЛЬНЫЙ НИЖНИЙ РАЗДЕЛ: НАСТРОЙКИ, НЕЙРОСЕТЬ И РЕЗЕРВНОЕ КОПИРОВАНИЕ */}
      <View style={styles.settingsSectionDivider}>
        <View style={styles.settingsSectionLine} />
        <Text style={styles.settingsSectionEyebrow}>Настройки и данные</Text>
        <View style={styles.settingsSectionLine} />
      </View>

      {/* ЦЕНТР НАСТРОЕК И НЕЙРОСЕТИ (В САМОМ НИЗУ) */}
      <RevealBlock index={1} deferMs={36}>
      <View style={styles.settingsHubCard}>
        <View style={styles.settingsHubHeader}>
          <View style={styles.rowTitleInline}>
            <Settings size={15} color={COLORS.neon} />
            <Text style={styles.editorTitle}>Настройки и нейросеть</Text>
          </View>
          <View style={[styles.aiStatusBadge, aiKeyInput.trim() ? styles.aiStatusBadgeOn : null]}>
            <View style={[styles.aiStatusDot, aiKeyInput.trim() ? styles.aiStatusDotOn : null]} />
            <Text style={[styles.aiStatusBadgeText, aiKeyInput.trim() ? { color: COLORS.success } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
              {aiKeyInput.trim() ? 'AI активен' : 'Нет ключа'}
            </Text>
          </View>
        </View>

        <View style={styles.settingsTabBar}>
          {([
            ['ai', 'Ассистент'],
            ['workout', 'Тренировки'],
            ['system', 'Система'],
          ] as ['ai' | 'workout' | 'system', string][]).map(([tabId, label]) => {
            const active = settingsTab === tabId;
            return (
              <TouchableOpacity
                key={tabId}
                style={[styles.settingsTabBtn, tabId === 'ai' && { flex: 1.18 }, tabId === 'system' && { flex: 0.84 }, active && styles.settingsTabBtnActive]}
                onPress={() => switchSettingsTab(tabId)}
                activeOpacity={0.8}
              >
                <Text style={[styles.settingsTabText, active && styles.settingsTabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Animated.View
          style={{
            opacity: settingsTabAnim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
            transform: [{ translateY: settingsTabAnim.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
          }}
        >
        {settingsTab === 'ai' && (
          <AiSettingsTab
            styles={styles}
            aiKeyInput={aiKeyInput}
            setAiKeyInput={setAiKeyInput}
            aiKeyVisible={aiKeyVisible}
            setAiKeyVisible={setAiKeyVisible}
            handleSaveAiKey={handleSaveAiKey}
            handleTestAi={handleTestAi}
            aiTesting={aiTesting}
            aiStatusMsg={aiStatusMsg}
            setAiStatusMsg={setAiStatusMsg}
            showBackupKeys={showBackupKeys}
            setShowBackupKeys={setShowBackupKeys}
            backupApiKeys={backupApiKeys}
            backupKeyTests={backupKeyTests}
            handleTestBackupKey={handleTestBackupKey}
            handleDeleteBackupKey={handleDeleteBackupKey}
            newBackupKeyInput={newBackupKeyInput}
            setNewBackupKeyInput={setNewBackupKeyInput}
            handleAddBackupKey={handleAddBackupKey}
            showAdvancedAi={showAdvancedAi}
            setShowAdvancedAi={setShowAdvancedAi}
            aiModel={aiModel}
            handleSelectAiModel={handleSelectAiModel}
            aiModelChecks={aiModelChecks}
            handleTestAllModels={handleTestAllModels}
            aiTone={aiTone}
            handleSelectAiTone={handleSelectAiTone}
            handLengthCm={handLengthCm}
            setHandLengthCm={setHandLengthCm}
            palmWidthCm={palmWidthCm}
            setPalmWidthCm={setPalmWidthCm}
            showPromptEditor={showPromptEditor}
            setShowPromptEditor={setShowPromptEditor}
            aiPromptInput={aiPromptInput}
            setAiPromptInput={setAiPromptInput}
          />
        )}

        <WorkoutAndSystemTabs
          styles={styles}
          settingsTab={settingsTab}
          activeProfile={activeProfile}
          prefs={prefs}
          handleTogglePreference={handleTogglePreference}
          handleToggleCardio={handleToggleCardio}
        />
        </Animated.View>
      </View>

      <BackupSectionCard
        styles={styles}
        db={db}
        activeProfile={activeProfile}
        showBackupCard={showBackupCard}
        setShowBackupCard={setShowBackupCard}
        showBackupBox={showBackupBox}
        setShowBackupBox={setShowBackupBox}
        backupJsonText={backupJsonText}
        setBackupJsonText={setBackupJsonText}
        backupStatus={backupStatus}
        setBackupStatus={setBackupStatus}
        handleExportBackupFile={handleExportBackupFile}
        handleImportBackupFile={handleImportBackupFile}
        handleExportBackup={handleExportBackup}
        handleImportBackup={handleImportBackup}
      />


      </RevealBlock>
      </>
      )}
      <ConfirmDialog
        visible={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Удалить'}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState?.onConfirm()}
      />
      <FoodDatabaseManagerModal
        visible={showFoodDbModal}
        onClose={() => setShowFoodDbModal(false)}
        onCountsChanged={(refs, barcodes) => setFoodDbCounts({ refs, barcodes })}
      />
    </ScrollView>
      <UndoToast
        visible={!!weightUndoToast}
        message={weightUndoToast?.message || ''}
        onUndo={() => {
          if (weightUndoToast) {
            onUpdateProfile({
              ...activeProfile,
              weight: weightUndoToast.prevWeight,
              weightHistory: weightUndoToast.prevHistory,
            });
          }
        }}
        onDismiss={() => setWeightUndoToast(null)}
      />
    </View>
  );
});

