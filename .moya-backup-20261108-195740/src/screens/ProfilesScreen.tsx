import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  LayoutAnimation,
  Platform,
  Image,
} from 'react-native';
import {
  UserProfile,
  GoogleAccountSession,
  GoalType,
  AppDatabase,
  UserPreferences,
  ProgramTemplate,
  LoggedFoodEntry,
  ProgressPhotoEntry,
} from '../types';
import { COLORS, DEFAULT_PREFERENCES, FONTS, GOAL_LABELS } from '../constants/theme';
import { WEEKLY_SHAKES, FATSECRET_OFFLINE_CATALOG } from '../constants/nutritionData';
import {
  calculateNutritionTargets,
  playUiFeedbackSound,
} from '../utils/calculations';
import { ConfirmDialog } from '../components/ConfirmDialog';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { localIsoDate } from '../utils/week';
import {
  UserPlus,
  CheckCircle2,
  Trash2,
  Scale,
  Mail,
  LogOut,
  Plus,
  Download,
  Upload,
  Settings,
  Ruler,
  Flame,
  Camera,
  Coffee,
  Utensils,
  ChevronRight,
} from 'lucide-react-native';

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
  onSignOutGoogle: () => void;
}

const DAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const ProfilesScreen: React.FC<Props> = ({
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
  onSignOutGoogle,
}) => {
  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const prefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...(activeProfile?.preferences || {}),
  };

  const [newWeightInput, setNewWeightInput] = useState(
    activeProfile ? String(activeProfile.weight) : '70'
  );

  const latestMeas =
    activeProfile?.measurementsHistory?.[
      activeProfile.measurementsHistory.length - 1
    ];
  const [chestCm, setChestCm] = useState(String(latestMeas?.chest ?? ''));
  const [waistCm, setWaistCm] = useState(String(latestMeas?.waist ?? ''));
  const [bicepsCm, setBicepsCm] = useState(String(latestMeas?.biceps ?? ''));
  const [thighCm, setThighCm] = useState(String(latestMeas?.thigh ?? ''));
  const [shouldersCm, setShouldersCm] = useState(String(latestMeas?.shoulders ?? ''));
  const [forearmCm, setForearmCm] = useState(String(latestMeas?.forearm ?? ''));
  const [calfCm, setCalfCm] = useState(String(latestMeas?.calf ?? ''));
  const [neckCm, setNeckCm] = useState(String(latestMeas?.neck ?? ''));
  const [hipsCm, setHipsCm] = useState(String(latestMeas?.hips ?? ''));

  useEffect(() => {
    setNewWeightInput(activeProfile ? String(activeProfile.weight) : '');
    setChestCm(String(latestMeas?.chest ?? ''));
    setWaistCm(String(latestMeas?.waist ?? ''));
    setBicepsCm(String(latestMeas?.biceps ?? ''));
    setThighCm(String(latestMeas?.thigh ?? ''));
    setShouldersCm(String(latestMeas?.shoulders ?? ''));
    setForearmCm(String(latestMeas?.forearm ?? ''));
    setCalfCm(String(latestMeas?.calf ?? ''));
    setNeckCm(String(latestMeas?.neck ?? ''));
    setHipsCm(String(latestMeas?.hips ?? ''));
  }, [activeProfile?.id, latestMeas?.date]);

  // Выбранный день коктейлей из твоей таблицы (Пн–Вс)
  const [selectedShakeDay, setSelectedShakeDay] = useState<string>('Пн');

  // Калькулятор граммовок по типу FatSecret
  const [selectedFoodId, setSelectedFoodId] = useState<string>(
    FATSECRET_OFFLINE_CATALOG[0].id
  );
  const [foodGramsInput, setFoodGramsInput] = useState<string>('200');

  // Загрузка фото прогресса формы
  const [photoNoteInput, setPhotoNoteInput] = useState<string>('Форма на массе');

  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showBackupBox, setShowBackupBox] = useState(false);
  const [backupJsonText, setBackupJsonText] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);

  const animate = () => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {}
  };

  const sortedWeightEntries = activeProfile
    ? activeProfile.weightHistory.map((entry, index) => ({ ...entry, sourceIndex: index }))
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];

  const handleLogBodyWeight = () => {
    if (!activeProfile) return;
    const parsed = parseFloat(newWeightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 300) return;
    playUiFeedbackSound('finishSet');
    animate();
    const today = localIsoDate(new Date());
    const history = [...(activeProfile.weightHistory || [])];
    const existingIndex = history.findIndex((entry) => entry.date === today);
    const nextEntry = { date: today, weight: parsed };
    if (existingIndex >= 0) history[existingIndex] = nextEntry;
    else history.push(nextEntry);
    history.sort((a, b) => a.date.localeCompare(b.date));
    onUpdateProfile({ ...activeProfile, weight: parsed, weightHistory: history });
  };

  const handleDeleteWeightEntry = (sourceIndex: number, date: string) => {
    if (!activeProfile) return;
    setConfirmState({
      title: 'Удалить замер веса?',
      message: `Запись за ${date} будет удалена из динамики. Это действие нельзя отменить.`,
      onConfirm: () => {
        const history = activeProfile.weightHistory.filter((_, index) => index !== sourceIndex);
        const latest = [...history].sort((a, b) => a.date.localeCompare(b.date)).slice(-1)[0];
        onUpdateProfile({ ...activeProfile, weightHistory: history, weight: latest?.weight ?? activeProfile.weight });
        setConfirmState(null);
      },
    });
  };

  const handleSaveMeasurements = () => {
    if (!activeProfile) return;
    playUiFeedbackSound('finishSet');
    animate();
    const today = localIsoDate(new Date());
    const numberOrUndefined = (value: string) => { const parsed = parseFloat(value.replace(',', '.')); return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined; };
    const entry = {
      date: today,
      chest: numberOrUndefined(chestCm),
      waist: numberOrUndefined(waistCm),
      biceps: numberOrUndefined(bicepsCm),
      thigh: numberOrUndefined(thighCm),
      shoulders: numberOrUndefined(shouldersCm),
      forearm: numberOrUndefined(forearmCm),
      calf: numberOrUndefined(calfCm),
      neck: numberOrUndefined(neckCm),
      hips: numberOrUndefined(hipsCm),
    };
    if (!Object.values(entry).some((value) => typeof value === 'number')) return;
    const prevList = activeProfile.measurementsHistory || [];
    const todayIndex = prevList.findIndex((item) => item.date === today);
    const nextList = [...prevList];
    if (todayIndex >= 0) nextList[todayIndex] = entry;
    else nextList.push(entry);
    onUpdateProfile({ ...activeProfile, measurementsHistory: nextList });
  };

  const handleDeleteMeasurement = (index: number, date: string) => {
    if (!activeProfile) return;
    setConfirmState({
      title: 'Удалить замер тела?',
      message: `Все обхваты из записи ${date} будут удалены.`,
      onConfirm: () => {
        onUpdateProfile({
          ...activeProfile,
          measurementsHistory: (activeProfile.measurementsHistory || []).filter((_, i) => i !== index),
        });
        setConfirmState(null);
      },
    });
  };

  const handleUploadProgressPhoto = () => {
    if (!activeProfile) return;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            const newPhoto: ProgressPhotoEntry = {
              id: 'ph_' + Date.now(),
              date: localIsoDate(new Date()),
              weight: activeProfile.weight,
              note: photoNoteInput.trim() || 'Контроль формы',
              dataUri: reader.result,
            };
            const nextPhotos = [
              newPhoto,
              ...(activeProfile.progressPhotos || []),
            ];
            onUpdateProfile({
              ...activeProfile,
              progressPhotos: nextPhotos,
            });
            playUiFeedbackSound('finishSet');
          }
        };
        reader.readAsDataURL(file);
      };
      input.click();
    }
  };

  const handleDeletePhoto = (photoId: string) => {
    if (!activeProfile) return;
    setConfirmState({
      title: 'Удалить фото прогресса?',
      message: 'Фотография будет удалена из профиля без возможности восстановления.',
      onConfirm: () => {
        const nextPhotos = (activeProfile.progressPhotos || []).filter((photo) => photo.id !== photoId);
        onUpdateProfile({ ...activeProfile, progressPhotos: nextPhotos });
        setConfirmState(null);
      },
    });
  };

  const handleDeleteFoodLog = (foodId: string) => {
    if (!activeProfile) return;
    setConfirmState({
      title: 'Удалить запись питания?',
      message: 'Запись будет исключена из дневника и дневного подсчёта КБЖУ.',
      onConfirm: () => {
        onUpdateProfile({ ...activeProfile, foodLogs: (activeProfile.foodLogs || []).filter((food) => food.id !== foodId) });
        setConfirmState(null);
      },
    });
  };

  const handleToggleCardio = () => {
    if (!activeProfile) return;
    const enabled = activeProfile.cardioEnabled !== false;
    onUpdateProfile({ ...activeProfile, cardioEnabled: !enabled });
  };

  const handleAddFoodGramLog = () => {
    if (!activeProfile) return;
    const item =
      FATSECRET_OFFLINE_CATALOG.find((f) => f.id === selectedFoodId) ||
      FATSECRET_OFFLINE_CATALOG[0];
    const grams = parseFloat(foodGramsInput.replace(',', '.')) || 100;
    const ratio = grams / 100;

    const entry: LoggedFoodEntry = {
      id: 'flog_' + Date.now(),
      date: localIsoDate(new Date()),
      name: item.name,
      grams: Math.round(grams),
      kcal: Math.round(item.kcalPer100g * ratio),
      protein: Math.round(item.proteinPer100g * ratio * 10) / 10,
      fats: Math.round(item.fatsPer100g * ratio * 10) / 10,
      carbs: Math.round(item.carbsPer100g * ratio * 10) / 10,
    };

    playUiFeedbackSound('finishSet');
    animate();
    onUpdateProfile({
      ...activeProfile,
      foodLogs: [entry, ...(activeProfile.foodLogs || [])],
    });
  };

  const handleAddShakeToDiary = (shakeId: string) => {
    if (!activeProfile) return;
    const sh = WEEKLY_SHAKES.find((s) => s.id === shakeId);
    if (!sh) return;
    const entry: LoggedFoodEntry = {
      id: 'flog_sh_' + Date.now(),
      date: localIsoDate(new Date()),
      name: `Коктейль: ${sh.title}`,
      grams: 450,
      kcal: sh.kcal,
      protein: sh.protein,
      fats: sh.fats,
      carbs: sh.carbs,
    };
    playUiFeedbackSound('finishSet');
    animate();
    onUpdateProfile({
      ...activeProfile,
      foodLogs: [entry, ...(activeProfile.foodLogs || [])],
    });
  };

  const handleClearTodayFood = () => {
    if (!activeProfile) return;
    const today = localIsoDate(new Date());
    setConfirmState({
      title: 'Очистить дневник за сегодня?',
      message: 'Все записи питания за текущую дату будут удалены.',
      onConfirm: () => {
        onUpdateProfile({ ...activeProfile, foodLogs: (activeProfile.foodLogs || []).filter((food) => food.date !== today) });
        setConfirmState(null);
      },
    });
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
    if (!activeProfile || (activeProfile.age < 18 && goal === 'cut')) return;
    playUiFeedbackSound('tap');
    animate();
    onUpdateProfile({ ...activeProfile, goal });
  };

  const handleExportBackup = () => {
    setBackupJsonText(JSON.stringify(db, null, 2));
    setShowBackupBox(true);
    setBackupStatus('JSON подготовлен. Можно также скачать полный файл одной кнопкой.');
  };

  const backupEnvelope = () => JSON.stringify({
    format: 'iron-forge-backup',
    version: 1,
    createdAt: new Date().toISOString(),
    database: db,
  }, null, 2);

  const handleExportBackupFile = async () => {
    const content = backupEnvelope();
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
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Сохранить резервную копию IRON FORGE' });
      setBackupStatus('Файл резервной копии подготовлен. Сохрани его в удобное место.');
    } catch (error) {
      setBackupStatus('Не удалось создать файл. Используй текстовый JSON-экспорт ниже.');
      console.warn('Backup export error:', error);
    }
  };

  const validateAndConfirmImport = (input: any) => {
    const parsed = input?.format === 'iron-forge-backup' ? input.database : input;
    const validProfiles = Array.isArray(parsed?.profiles) && parsed.profiles.length > 0 && parsed.profiles.every((profile: any) =>
      profile && typeof profile.id === 'string' && typeof profile.name === 'string' &&
      Number.isFinite(Number(profile.age)) && Number.isFinite(Number(profile.weight)) &&
      Number.isFinite(Number(profile.height)) && Array.isArray(profile.weightHistory) &&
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
      setBackupStatus('Файл не похож на резервную копию IRON FORGE или содержит повреждённые данные. Текущая база не изменена.');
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
        setBackupStatus('Резервная копия восстановлена.');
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
      setBackupStatus('Не удалось импортировать файл. Проверь, что это JSON-бэкап IRON FORGE.');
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

  const todayIso = localIsoDate(new Date());
  const todayFoodLogs = (activeProfile?.foodLogs || []).filter(
    (f) => f.date === todayIso
  );
  const eatenKcal = todayFoodLogs.reduce((s, f) => s + f.kcal, 0);
  const eatenProtein = Math.round(
    todayFoodLogs.reduce((s, f) => s + f.protein, 0)
  );
  const eatenCarbs = Math.round(
    todayFoodLogs.reduce((s, f) => s + f.carbs, 0)
  );

  const dayShakes = WEEKLY_SHAKES.filter(
    (s) => s.dayShort === selectedShakeDay
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Аккаунт */}
      <View style={styles.googleCard}>
        <View style={styles.googleInfo}>
          <View style={styles.gBadge}>
            <Text style={styles.gBadgeText}>
              {googleAccount?.authType === 'local' ? 'IF' : 'G'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.googleTitle}>
              {googleAccount?.displayName || 'Pro Athlete'}
            </Text>
            <View style={styles.emailRow}>
              <Mail size={10} color={COLORS.textSecondary} />
              <Text style={styles.googleEmail}>
                {googleAccount?.email || 'offline@gmail.com'}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={onSignOutGoogle}>
            <LogOut size={13} color={COLORS.danger} />
            <Text style={styles.logoutText}>Сменить</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Список профилей */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>
            ПРОФИЛИ АТЛЕТА ({profiles.length} / ∞)
          </Text>
          <Text style={styles.sectionSub}>
            Мгновенное переключение между профилями
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addProfileBtn}
          onPress={onCreateNewProfile}
        >
          <UserPlus size={13} color="#050A14" />
          <Text style={styles.addProfileText}>+ Добавить</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.profilesList}>
        {profiles.map((prof) => {
          const isCurrent = prof.id === activeProfile?.id;
          return (
            <TouchableOpacity
              key={prof.id}
              style={[
                styles.profileCard,
                isCurrent && styles.profileCardActive,
              ]}
              onPress={() => {
                playUiFeedbackSound('tap');
                animate();
                onSelectProfile(prof.id);
                setNewWeightInput(String(prof.weight));
              }}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: prof.avatarColor || COLORS.neon },
                ]}
              >
                <Text style={styles.avatarLetter}>
                  {prof.name.charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <View style={styles.nameLine}>
                  <Text style={styles.profName}>{prof.name}</Text>
                  {isCurrent && (
                    <View style={styles.activePill}>
                      <CheckCircle2 size={10} color="#050A14" />
                      <Text style={styles.activePillText}>АКТИВЕН</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.profSpecs}>
                  {prof.age} лет • {prof.weight} кг • {prof.height} см
                </Text>
                <Text style={styles.profGoal}>
                  {GOAL_LABELS[prof.goal]?.title}
                </Text>
              </View>

              {profiles.length > 1 && (
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => setConfirmState({
                    title: 'Удалить профиль?',
                    message: `Профиль «${prof.name}» и его персональные настройки будут удалены. Архив тренировок останется в общей базе.`,
                    onConfirm: () => { onDeleteProfile(prof.id); setConfirmState(null); },
                  })}
                >
                  <Trash2 size={14} color={COLORS.danger} />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {activeProfile && (
        <>
          {/* ИСПРАВЛЕННЫЙ ПРОПОРЦИОНАЛЬНЫЙ БЛОК ВЕСА ТЕЛА (Без вылезания кнопки за края) */}
          <View style={styles.editorCard}>
            <View style={styles.betweenHeader}>
              <Text style={styles.editorTitle}>
                ЗАМЕР ВЕСА ТЕЛА ({activeProfile.name.toUpperCase()})
              </Text>
            </View>
            <Text style={styles.helperSub}>Добавляй вес примерно раз в неделю, желательно утром в одинаковых условиях. Запись за сегодняшний день можно обновить.</Text>

            <View style={styles.weightInputRow}>
              <View style={styles.weightIconBox}>
                <Scale size={15} color={COLORS.neon} />
              </View>
              <TextInput
                style={styles.weightInput}
                value={newWeightInput}
                onChangeText={setNewWeightInput}
                keyboardType="numeric"
                placeholder="Вес в кг"
                placeholderTextColor={COLORS.textMuted}
              />
              <TouchableOpacity
                style={styles.weightSaveBtn}
                onPress={handleLogBodyWeight}
              >
                <Plus size={13} color="#050A14" />
                <Text style={styles.weightSaveText}>Сохранить</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.historyChips}>
              {sortedWeightEntries.map((entry) => (
                <View key={`${entry.date}_${entry.sourceIndex}`} style={styles.historyChip}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyWeight}>{entry.weight} кг</Text>
                    <Text style={styles.historyDate}>{entry.date.split('-').reverse().join('.')}</Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteWeightEntry(entry.sourceIndex, entry.date)} style={styles.tinyDeleteBtn}>
                    <Trash2 size={12} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>

          {/* Персональный ориентир КБЖУ с учётом активности и переключателя кардио */}
          {nutrition && (
            <View style={styles.editorCard}>
              <View style={styles.rowTitle}>
                <Flame size={14} color={COLORS.neon} />
                <Text style={styles.editorTitle}>
                  ОРИЕНТИР КБЖУ ПОД ТВОЮ АКТИВНОСТЬ
                </Text>
              </View>

              <Text style={styles.kcalBreakdownText}>
                Средний расход в сутки: силовые — <Text style={styles.monoWhite}>≈{nutrition.liftingBurnKcal} ккал</Text>; кардио — <Text style={styles.monoWhite}>≈{nutrition.cardioBurnKcal} ккал</Text>. Это усреднение по неделе, не расход одной тренировки.
              </Text>
              <TouchableOpacity style={styles.cardioToggleRow} onPress={handleToggleCardio} activeOpacity={0.85}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardioToggleTitle}>Кардио после силовой</Text>
                  <Text style={styles.cardioToggleSub}>Дорожка 20 минут · наклон 10–12% · 3 раза в неделю</Text>
                </View>
                <View style={[styles.switchPill, activeProfile.cardioEnabled !== false && styles.switchPillOn]}>
                  <Text style={[styles.switchPillText, activeProfile.cardioEnabled !== false && { color: '#050A14' }]}>{activeProfile.cardioEnabled !== false ? 'ВКЛ' : 'ВЫКЛ'}</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.macroGrid}>
                <View style={[styles.macroBox, styles.macroBoxPrimary]}>
                  <Text style={[styles.macroVal, { color: COLORS.neon }]}>
                    {nutrition.kcal}
                  </Text>
                  <Text style={styles.macroLabel}>ккал / сут</Text>
                </View>
                <View style={styles.macroBox}>
                  <Text style={styles.macroVal}>{nutrition.protein} г</Text>
                  <Text style={styles.macroLabel}>Белки</Text>
                </View>
                <View style={styles.macroBox}>
                  <Text style={[styles.macroVal, { color: COLORS.gold }]}>
                    {nutrition.fats} г
                  </Text>
                  <Text style={styles.macroLabel}>Жиры</Text>
                </View>
                <View style={styles.macroBox}>
                  <Text style={[styles.macroVal, { color: COLORS.cyan }]}>
                    {nutrition.carbs} г
                  </Text>
                  <Text style={styles.macroLabel}>Углеводы</Text>
                </View>
              </View>

              {activeProfile.age < 18 && (
                <Text style={styles.helperSub}>Это стартовая оценка, а не жёсткая норма. В 16 лет потребность меняется из-за роста и активности; не используй дефицит калорий для сушки. Сверяй средний вес и самочувствие за несколько недель вместе со взрослым специалистом.</Text>
              )}
              <Text style={styles.suppLine}>
                {activeProfile.age < 18
                  ? 'Креатин: приложение не назначает дозировку несовершеннолетним. Обсуди добавки с родителями и квалифицированным специалистом.'
                  : `Креатин моногидрат: ${nutrition.creatineGrams} г/сут`}
                {' '}• Ориентир жидкости: <Text style={styles.suppHighlight}>около {nutrition.waterLiters} л/сут</Text> (включая напитки и жидкость из еды).
              </Text>

              <View style={[styles.goalSwitchGrid, { marginTop: 10 }]}>
                {(['mass', 'strength', 'recomp', ...(activeProfile.age >= 18 ? ['cut' as GoalType] : [])] as GoalType[]).map(
                  (g) => {
                    const selected = activeProfile.goal === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        style={[
                          styles.goalSmallBtn,
                          selected && styles.goalSmallBtnActive,
                        ]}
                        onPress={() => handleSwitchGoal(g)}
                      >
                        <Text
                          style={[
                            styles.goalSmallText,
                            selected && { color: '#050A14' },
                          ]}
                        >
                          {GOAL_LABELS[g].title}
                        </Text>
                      </TouchableOpacity>
                    );
                  }
                )}
              </View>
            </View>
          )}

          {/* МАТРИЦА 14 КОКТЕЙЛЕЙ НА НЕДЕЛЮ (УТРО И ВЕЧЕР ИЗ ТВОЕГО СКРИНШОТА) */}
          <View style={styles.editorCard}>
            <View style={styles.rowTitle}>
              <Coffee size={14} color={COLORS.gold} />
              <Text style={styles.editorTitle}>
                РАСПИСАНИЕ КОКТЕЙЛЕЙ НА НЕДЕЛЮ (УТРО + ВЕЧЕР)
              </Text>
            </View>

            <View style={styles.daysSwitchRow}>
              {DAYS_SHORT.map((d) => {
                const active = d === selectedShakeDay;
                return (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.daySmallChip,
                      active && styles.daySmallChipActive,
                    ]}
                    onPress={() => {
                      playUiFeedbackSound('tap');
                      setSelectedShakeDay(d);
                    }}
                  >
                    <Text
                      style={[
                        styles.daySmallChipText,
                        active && { color: '#050A14' },
                      ]}
                    >
                      {d}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.shakesList}>
              {dayShakes.map((sh) => (
                <View key={sh.id} style={styles.shakeItemCard}>
                  <View style={styles.shakeTopRow}>
                    <Text style={styles.shakeTitle}>{sh.title}</Text>
                    <Text style={styles.shakeKcalBadge}>{sh.kcal} ккал</Text>
                  </View>
                  <Text style={styles.shakeIngredients}>{sh.ingredients}</Text>
                  <View style={styles.shakeBottomRow}>
                    <Text style={styles.shakeMacros}>
                      Б: {sh.protein}г • Ж: {sh.fats}г • У: {sh.carbs}г
                    </Text>
                    <TouchableOpacity
                      style={styles.drinkShakeBtn}
                      onPress={() => handleAddShakeToDiary(sh.id)}
                    >
                      <Plus size={11} color="#050A14" />
                      <Text style={styles.drinkShakeBtnText}>В дневник КБЖУ</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* ОФФЛАЙН КАЛЬКУЛЯТОР ГРАММОВОК FATSECRET */}
          <View style={styles.editorCard}>
            <View style={styles.betweenHeader}>
              <View style={styles.rowTitle}>
                <Utensils size={14} color={COLORS.cyan} />
                <Text style={styles.editorTitle}>
                  КАЛЬКУЛЯТОР ГРАММОВОК ЕДЫ (FATSECRET БАЗА)
                </Text>
              </View>
              {todayFoodLogs.length > 0 && (
                <TouchableOpacity onPress={handleClearTodayFood}>
                  <Text style={styles.clearFoodText}>Сбросить день</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.eatenProgressBox}>
              <Text style={styles.eatenTitle}>
                Набрано за сегодня:{' '}
                <Text style={{ color: COLORS.neon }}>
                  {eatenKcal} / {nutrition?.kcal || 3020} ккал
                </Text>{' '}
                (Б: {eatenProtein}г • У: {eatenCarbs}г)
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginBottom: 8 }}
            >
              <View style={styles.foodCatalogChips}>
                {FATSECRET_OFFLINE_CATALOG.map((item) => {
                  const active = item.id === selectedFoodId;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.foodChip,
                        active && styles.foodChipActive,
                      ]}
                      onPress={() => {
                        playUiFeedbackSound('tap');
                        setSelectedFoodId(item.id);
                        setFoodGramsInput(String(item.defaultGrams || 100));
                      }}
                    >
                      <Text
                        style={[
                          styles.foodChipText,
                          active && { color: '#050A14' },
                        ]}
                      >
                        {item.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.weightInputRow}>
              <TextInput
                style={styles.weightInput}
                value={foodGramsInput}
                onChangeText={setFoodGramsInput}
                keyboardType="numeric"
                placeholder="Вес в граммах (напр. 150)"
                placeholderTextColor={COLORS.textMuted}
              />
              <View style={styles.gramBadge}>
                <Text style={styles.gramBadgeText}>ГРАММ</Text>
              </View>
              <TouchableOpacity
                style={styles.weightSaveBtn}
                onPress={handleAddFoodGramLog}
              >
                <Plus size={13} color="#050A14" />
                <Text style={styles.weightSaveText}>Добавить</Text>
              </TouchableOpacity>
            </View>

            {todayFoodLogs.slice(0, 10).map((flog) => (
              <View key={flog.id} style={styles.foodLogRow}>
                <Text style={styles.foodLogName} numberOfLines={1}>
                  {flog.name} ({flog.grams} г)
                </Text>
                <Text style={styles.foodLogKcal}>{flog.kcal} ккал</Text>
                <TouchableOpacity onPress={() => handleDeleteFoodLog(flog.id)} style={styles.tinyDeleteBtn}>
                  <Trash2 size={12} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </View>

          {/* ФОТО-ПРОГРЕСС ФОРМЫ (ЗАГРУЗКА И СРАВНЕНИЕ) */}
          <View style={styles.editorCard}>
            <View style={styles.rowTitle}>
              <Camera size={14} color={COLORS.neon} />
              <Text style={styles.editorTitle}>
                ФОТО-ПРОГРЕСС ТЕЛА И ФОРМЫ
              </Text>
            </View>

            <View style={styles.weightInputRow}>
              <TextInput
                style={styles.weightInput}
                value={photoNoteInput}
                onChangeText={setPhotoNoteInput}
                placeholder="Метка (напр. Набор 72 кг)"
                placeholderTextColor={COLORS.textMuted}
              />
              <TouchableOpacity
                style={styles.weightSaveBtn}
                onPress={handleUploadProgressPhoto}
              >
                <Camera size={13} color="#050A14" />
                <Text style={styles.weightSaveText}>+ Фото</Text>
              </TouchableOpacity>
            </View>

            {(activeProfile.progressPhotos || []).length === 0 ? (
              <Text style={styles.emptyPhotosHint}>
                Загружай сюда фото актуальной формы с привязкой к дате и весу тела для визуального контроля прогресса.
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.photosRow}>
                  {(activeProfile.progressPhotos || []).map((ph) => (
                    <View key={ph.id} style={styles.photoCard}>
                      <Image
                        source={{ uri: ph.dataUri }}
                        style={styles.photoImg}
                        resizeMode="cover"
                      />
                      <View style={styles.photoFooter}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.photoWeight}>
                            {ph.weight} кг • {ph.date}
                          </Text>
                          <Text style={styles.photoNote} numberOfLines={1}>
                            {ph.note}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => handleDeletePhoto(ph.id)}
                        >
                          <Trash2 size={13} color={COLORS.danger} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
          </View>

          {/* Антропометрия (обхваты) */}
          <View style={styles.editorCard}>
            <View style={styles.rowTitle}>
              <Ruler size={13} color={COLORS.cyan} />
              <Text style={styles.editorTitle}>
                АНТРОПОМЕТРИЯ И ОБХВАТЫ (СМ)
              </Text>
            </View>
            <View style={styles.measGrid}>
              {([
                ['Грудь', chestCm, setChestCm], ['Талия', waistCm, setWaistCm], ['Плечи', shouldersCm, setShouldersCm],
                ['Бицепс', bicepsCm, setBicepsCm], ['Предплечье', forearmCm, setForearmCm], ['Шея', neckCm, setNeckCm],
                ['Бедро', thighCm, setThighCm], ['Икра', calfCm, setCalfCm], ['Таз', hipsCm, setHipsCm],
              ] as [string, string, (value: string) => void][]).map(([label, value, setter]) => (
                <View key={label} style={styles.measCol}>
                  <Text style={styles.measLabel}>{label}</Text>
                  <TextInput style={styles.measInput} value={value} onChangeText={setter} keyboardType="decimal-pad" placeholder="см" placeholderTextColor={COLORS.textMuted} />
                </View>
              ))}
            </View>
            <TouchableOpacity
              style={styles.saveMeasBtn}
              onPress={handleSaveMeasurements}
            >
              <Text style={styles.saveMeasText}>Сохранить замеры за сегодня</Text>
            </TouchableOpacity>
            {(activeProfile.measurementsHistory || []).slice().map((measurement, index) => ({ measurement, index }))
              .sort((a, b) => b.measurement.date.localeCompare(a.measurement.date)).map(({ measurement, index }) => (
                <View key={`${measurement.date}_${index}`} style={styles.measureHistoryRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.measureHistoryTitle}>{measurement.date.split('-').reverse().join('.')}</Text>
                    <Text style={styles.measureHistorySub}>Грудь {measurement.chest ?? '—'} · Талия {measurement.waist ?? '—'} · Плечи {measurement.shoulders ?? '—'} · Бицепс {measurement.biceps ?? '—'} · Предплечье {measurement.forearm ?? '—'} · Шея {measurement.neck ?? '—'} · Бедро {measurement.thigh ?? '—'} · Икра {measurement.calf ?? '—'} · Таз {measurement.hips ?? '—'} см</Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteMeasurement(index, measurement.date)} style={styles.tinyDeleteBtn}>
                    <Trash2 size={12} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))}
          </View>

          <View style={styles.editorCard}>
            <TouchableOpacity
              style={styles.settingsHeaderBtn}
              onPress={() => {
                playUiFeedbackSound('tap');
                animate();
                setShowSettingsDrawer(!showSettingsDrawer);
              }}
            >
              <View style={styles.rowTitle}>
                <Settings size={14} color={COLORS.neon} />
                <Text style={styles.editorTitle}>
                  НАСТРОЙКА ИНТЕРФЕЙСА И ЗВУКА
                </Text>
              </View>
              <Text style={styles.expandHint}>
                {showSettingsDrawer ? 'Свернуть' : 'Открыть'}
              </Text>
            </TouchableOpacity>

            {showSettingsDrawer && (
              <View style={styles.togglesList}>
                {(
                  [
                    ['showProgressionHints', 'Подсказки двойной прогрессии (+2.5 кг)'],
                    ['showWarmupBuilder', 'Генератор разминочных подходов (50/70/85%)'],
                    ['showPlateauWarnings', 'Детектор застоя (плато 3 сессий)'],
                    ['showRirSelector', 'Индикатор запаса повторений (RIR)'],
                    ['autoStartRestTimer', 'Автостарт таймера отдыха'],
                    ['soundEnabled', 'Звуковой отклик кнопок и таймера'],
                    ['workoutRemindersEnabled', 'Напоминания о тренировке: Пн / Ср / Пт, 09:00 и 17:00'],
                  ] as [keyof UserPreferences, string][]
                ).map(([key, label]) => {
                  const enabled = prefs[key];
                  return (
                    <TouchableOpacity
                      key={key}
                      style={styles.toggleRow}
                      onPress={() => handleTogglePreference(key)}
                    >
                      <Text style={styles.toggleLabel}>{label}</Text>
                      <View
                        style={[
                          styles.switchPill,
                          enabled && styles.switchPillOn,
                        ]}
                      >
                        <Text
                          style={[
                            styles.switchPillText,
                            enabled && { color: '#050A14' },
                          ]}
                        >
                          {enabled ? 'ВКЛ' : 'ВЫКЛ'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </>
      )}

      <View style={styles.backupCard}>
        <Text style={styles.editorTitle}>РЕЗЕРВНАЯ КОПИЯ БАЗЫ (JSON)</Text>
        <View style={styles.backupBtnsRow}>
          <TouchableOpacity
            style={styles.backupBtn}
            onPress={handleExportBackup}
          >
            <Download size={13} color={COLORS.neon} />
            <Text style={styles.backupBtnText}>Экспорт</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.backupBtn, { borderColor: 'rgba(56,189,248,0.35)' }]}
            onPress={handleExportBackupFile}
          >
            <Download size={13} color={COLORS.cyan} />
            <Text style={[styles.backupBtnText, { color: COLORS.cyan }]}>Файл</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.backupBtn, { borderColor: 'rgba(56,189,248,0.35)' }]}
            onPress={handleImportBackupFile}
          >
            <Upload size={13} color={COLORS.cyan} />
            <Text style={[styles.backupBtnText, { color: COLORS.cyan }]}>Загрузить файл</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.backupBtn}
            onPress={() => {
              setBackupJsonText('');
              setShowBackupBox(true);
              setBackupStatus('Вставь JSON бэкапа и нажми Восстановить.');
            }}
          >
            <Upload size={13} color={COLORS.cyan} />
            <Text style={[styles.backupBtnText, { color: COLORS.cyan }]}>
              Импорт
            </Text>
          </TouchableOpacity>
        </View>

        {showBackupBox && (
          <View style={{ marginTop: 10, gap: 8 }}>
            {backupStatus ? (
              <Text style={styles.backupHint}>{backupStatus}</Text>
            ) : null}
            <TextInput
              style={styles.backupTextarea}
              value={backupJsonText}
              onChangeText={setBackupJsonText}
              multiline
              placeholder="JSON..."
              placeholderTextColor={COLORS.textMuted}
            />
            <TouchableOpacity
              style={styles.restoreConfirmBtn}
              onPress={handleImportBackup}
            >
              <Text style={styles.restoreConfirmText}>Восстановить базу</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      <ConfirmDialog
        visible={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Удалить'}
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
  googleCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginBottom: 14,
  },
  googleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gBadgeText: {
    color: '#050A14',
    fontSize: 13,
    fontWeight: '900',
  },
  googleTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  googleEmail: {
    color: COLORS.textSecondary,
    fontSize: 10,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerDim,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  logoutText: {
    color: COLORS.danger,
    fontSize: 10,
    fontWeight: '800',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  sectionSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 1,
  },
  addProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.neon,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 4,
  },
  addProfileText: {
    color: '#050A14',
    fontSize: 11,
    fontWeight: '900',
  },
  profilesList: {
    gap: 8,
    marginBottom: 14,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 11,
    gap: 10,
  },
  profileCardActive: {
    borderColor: COLORS.neon,
    backgroundColor: COLORS.bgElevated,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#050A14',
    fontSize: 15,
    fontWeight: '900',
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  profName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.neon,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 3,
  },
  activePillText: {
    color: '#050A14',
    fontSize: 8,
    fontWeight: '900',
  },
  profSpecs: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONTS.mono,
  },
  profGoal: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 7,
    backgroundColor: COLORS.dangerDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginBottom: 12,
    overflow: 'hidden',
  },
  betweenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 6,
  },
  timelineBtnText: {
    color: COLORS.neon,
    fontSize: 9,
    fontWeight: '800',
  },
  rowTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  editorTitle: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  weightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    marginTop: 4,
    width: '100%',
  },
  weightIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.neonDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightInput: {
    flex: 1,
    minWidth: 0,
    height: 36,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  weightSaveBtn: {
    backgroundColor: COLORS.neon,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    flexShrink: 0,
  },
  weightSaveText: {
    color: '#050A14',
    fontSize: 11,
    fontWeight: '900',
  },
  tinyDeleteBtn: {
    width: 26, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.dangerDim, marginLeft: 6,
  },
  helperSub: { color: COLORS.textSecondary, fontSize: 10, lineHeight: 14, marginBottom: 8 },
  cardioToggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10,
    backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 10, marginBottom: 10,
  },
  cardioToggleTitle: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '900' },
  cardioToggleSub: { color: COLORS.textSecondary, fontSize: 9, marginTop: 3 },
  measureHistoryRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: COLORS.borderSubtle,
  },
  measureHistoryTitle: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '900' },
  measureHistorySub: { color: COLORS.textSecondary, fontSize: 9, marginTop: 3 },
  historyChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  historyChip: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexDirection: 'row', alignItems: 'center', minWidth: 112,
  },
  historyWeight: {
    color: COLORS.neon,
    fontSize: 11,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  historyDate: {
    color: COLORS.textMuted,
    fontSize: 9,
  },
  kcalBreakdownText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginBottom: 8,
  },
  monoWhite: {
    color: COLORS.textPrimary,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  macroGrid: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  macroBox: {
    flex: 1,
    backgroundColor: COLORS.bgElevated,
    borderRadius: 9,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  macroBoxPrimary: {
    borderColor: COLORS.neon,
    backgroundColor: COLORS.neonDim,
  },
  macroVal: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  macroLabel: {
    color: COLORS.textSecondary,
    fontSize: 9,
    marginTop: 2,
  },
  suppLine: {
    color: COLORS.textSecondary,
    fontSize: 10,
  },
  suppHighlight: {
    color: COLORS.textPrimary,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  goalSwitchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  goalSmallBtn: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },
  goalSmallBtnActive: {
    backgroundColor: COLORS.neon,
    borderColor: COLORS.neon,
  },
  goalSmallText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
  daysSwitchRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 10,
    marginTop: 4,
  },
  daySmallChip: {
    flex: 1,
    height: 30,
    borderRadius: 7,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySmallChipActive: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  daySmallChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
  },
  shakesList: {
    gap: 8,
  },
  shakeItemCard: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: 11,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  shakeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  shakeTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  shakeKcalBadge: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  shakeIngredients: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
    marginBottom: 7,
  },
  shakeBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  shakeMacros: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  drinkShakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.neon,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 3,
  },
  drinkShakeBtnText: {
    color: '#050A14',
    fontSize: 9,
    fontWeight: '900',
  },
  clearFoodText: {
    color: COLORS.danger,
    fontSize: 9,
    fontWeight: '800',
  },
  eatenProgressBox: {
    backgroundColor: COLORS.bgElevated,
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  eatenTitle: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  foodCatalogChips: {
    flexDirection: 'row',
    gap: 6,
  },
  foodChip: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },
  foodChipActive: {
    backgroundColor: COLORS.cyan,
    borderColor: COLORS.cyan,
  },
  foodChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  gramBadge: {
    backgroundColor: COLORS.bgElevated,
    height: 36,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gramBadgeText: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '900',
  },
  foodLogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  foodLogName: {
    color: COLORS.textSecondary,
    fontSize: 10,
    flex: 1,
  },
  foodLogKcal: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.mono,
  },
  emptyPhotosHint: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
  photosRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  photoCard: {
    width: 128,
    backgroundColor: COLORS.bgElevated,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  photoImg: {
    width: 128,
    height: 150,
    backgroundColor: COLORS.bgDeep,
  },
  photoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    gap: 4,
  },
  photoWeight: {
    color: COLORS.neon,
    fontSize: 9,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  photoNote: {
    color: COLORS.textSecondary,
    fontSize: 9,
  },
  measGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 9,
  },
  measCol: {
    width: '31%',
    flexGrow: 1,
  },
  measLabel: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 3,
  },
  measInput: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    height: 34,
    textAlign: 'center',
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '900',
    fontFamily: FONTS.mono,
  },
  saveMeasBtn: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveMeasText: {
    color: COLORS.neon,
    fontSize: 11,
    fontWeight: '800',
  },
  settingsHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  expandHint: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '800',
  },
  togglesList: {
    marginTop: 8,
    gap: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgElevated,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  toggleLabel: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  switchPill: {
    backgroundColor: COLORS.bgInput,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  switchPillOn: {
    backgroundColor: COLORS.neon,
  },
  switchPillText: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '900',
  },
  backupCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
  },
  backupBtnsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  backupBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 36,
    borderRadius: 8,
    gap: 5,
  },
  backupBtnText: {
    color: COLORS.neon,
    fontSize: 11,
    fontWeight: '800',
  },
  backupHint: {
    color: COLORS.textSecondary,
    fontSize: 10,
  },
  backupTextarea: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    color: COLORS.textPrimary,
    padding: 9,
    minHeight: 64,
    fontSize: 10,
    fontFamily: FONTS.mono,
  },
  restoreConfirmBtn: {
    backgroundColor: COLORS.cyan,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreConfirmText: {
    color: '#050A14',
    fontSize: 11,
    fontWeight: '900',
  },
});
