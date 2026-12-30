import { InteractionManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActiveWorkoutDraft, AppDatabase, ProgramTemplate, UserProfile, WorkoutSessionLog, GoalType, GenderType, BodyMeasurementsEntry, BodyWeightEntry } from '../types';
import { migrateProfilePhotosToDisk, persistProgressPhotoToDisk } from './photoStorage';
import { DEFAULT_PROGRAMS } from '../constants/defaultPrograms';

const cloneDefaultPrograms = (): ProgramTemplate[] => JSON.parse(JSON.stringify(DEFAULT_PROGRAMS));

const DB_KEY = '@iron_forge_offline_v2';
const LEGACY_DB_KEY = '@iron_forge_offline_v1';
const RECOVERY_KEY = '@iron_forge_recovery_snapshot_v1';
const PERSONALIZATION_VERSION = 6;

const cloneDefaults = (): ProgramTemplate[] =>
  JSON.parse(JSON.stringify(DEFAULT_PROGRAMS)) as ProgramTemplate[];

export const INITIAL_DB: AppDatabase = {
  googleAccount: null,
  activeProfileId: null,
  profiles: [],
  programs: cloneDefaults(),
  sessions: [],
  activeDraft: null,
  personalizationVersion: PERSONALIZATION_VERSION,
};

const isRecord = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const isFiniteInRange = (value: unknown, min: number, max: number): value is number => {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number >= min && number <= max;
};

const isGoal = (value: unknown): value is GoalType =>
  value === 'mass' || value === 'strength' || value === 'recomp' || value === 'maintenance' || value === 'cut';

const isGender = (value: unknown): value is GenderType =>
  value === 'male' || value === 'female';

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function normalizeWeightHistory(value: unknown): BodyWeightEntry[] {
  if (!Array.isArray(value)) return [];
  const byDate = new Map<string, BodyWeightEntry>();
  for (const entry of value) {
    if (!isRecord(entry) || !isValidIsoDate(entry.date) || !isFiniteInRange(entry.weight, 20, 350)) continue;
    byDate.set(entry.date, {
      date: entry.date,
      weight: Number(entry.weight),
      ...(typeof entry.phase === 'string' ? { phase: entry.phase } : {}),
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const MEASUREMENT_FIELDS = [
  'chest', 'waist', 'biceps', 'thigh', 'shoulders', 'forearm', 'calf', 'neck', 'hips',
] as const;

function normalizeMeasurementsHistory(value: unknown): BodyMeasurementsEntry[] {
  if (!Array.isArray(value)) return [];
  const byDate = new Map<string, BodyMeasurementsEntry>();
  for (const entry of value) {
    if (!isRecord(entry) || !isValidIsoDate(entry.date)) continue;
    const normalized: BodyMeasurementsEntry = { date: entry.date };
    for (const field of MEASUREMENT_FIELDS) {
      if (isFiniteInRange(entry[field], 1, 300)) normalized[field] = Number(entry[field]);
    }
    // Multiple partial updates on one date are merged, preserving values entered earlier.
    byDate.set(entry.date, { ...(byDate.get(entry.date) || { date: entry.date }), ...normalized });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function normalizePrograms(value: unknown): ProgramTemplate[] {
  // An existing array is authoritative. In particular, never merge defaults into it:
  // doing so resurrected exercises/days that the user had deliberately deleted.
  if (!Array.isArray(value)) return cloneDefaults();
  const seenProgramIds = new Set<string>();
  const result: ProgramTemplate[] = [];

  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id.trim() ||
        typeof item.name !== 'string' || !Array.isArray(item.days) || seenProgramIds.has(item.id)) continue;

    const seenDayIds = new Set<string>();
    const days = item.days.flatMap((day: unknown) => {
      if (!isRecord(day) || typeof day.id !== 'string' || !day.id.trim() ||
          typeof day.title !== 'string' || !Array.isArray(day.exercises) || seenDayIds.has(day.id)) return [];
      seenDayIds.add(day.id);
      const seenExerciseIds = new Set<string>();
      const exercises = day.exercises.filter((exercise: unknown) => {
        if (!isRecord(exercise) || typeof exercise.id !== 'string' || !exercise.id.trim() ||
            typeof exercise.name !== 'string' || seenExerciseIds.has(exercise.id)) return false;
        seenExerciseIds.add(exercise.id);
        return true;
      });
      return [{ ...day, exercises }];
    });

    seenProgramIds.add(item.id);
    result.push({ ...item, days } as ProgramTemplate);
  }
  return result;
}

function normalizeProfile(profile: UserProfile): UserProfile {
  const raw = profile as UserProfile & Record<string, unknown>;
  const weightHistory = normalizeWeightHistory(raw.weightHistory);
  const latestHistoryWeight = weightHistory[weightHistory.length - 1]?.weight;
  const currentWeight = isFiniteInRange(raw.weight, 20, 350)
    ? Number(raw.weight)
    : (latestHistoryWeight ?? 72);

  const progressPhotos = Array.isArray(raw.progressPhotos)
    ? raw.progressPhotos.filter((photo) => isRecord(photo) && typeof photo.id === 'string' && (typeof photo.dataUri === 'string' || typeof photo.fileUri === 'string'))
    : [];
  const foodLogs = Array.isArray(raw.foodLogs)
    ? raw.foodLogs.filter((food) => isRecord(food) && typeof food.id === 'string' &&
        isValidIsoDate(food.date) && typeof food.name === 'string' &&
        isFiniteInRange(food.grams, 0, 100000) && isFiniteInRange(food.kcal, 0, 1000000))
        .map((food) => ({ ...food, grams: Number(food.grams), kcal: Number(food.kcal),
          protein: Number(food.protein) || 0, fats: Number(food.fats) || 0, carbs: Number(food.carbs) || 0 }))
    : [];

  return {
    ...raw,
    id: String(raw.id),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Мой профиль',
    email: typeof raw.email === 'string' ? raw.email : '',
    avatarColor: typeof raw.avatarColor === 'string' ? raw.avatarColor : '#2388D8',
    gender: isGender(raw.gender) ? raw.gender : 'male',
    // Defaults are used only when a legacy profile genuinely lacks the field;
    // existing valid user values are never overwritten during migration.
    age: isFiniteInRange(raw.age, 9, 120) ? Number(raw.age) : 16,
    height: isFiniteInRange(raw.height, 100, 250) ? Number(raw.height) : 175,
    weight: currentWeight,
    goal: isGoal(raw.goal) ? raw.goal : 'mass',
    weightHistory,
    measurementsHistory: normalizeMeasurementsHistory(raw.measurementsHistory),
    progressPhotos,
    foodLogs,
    pinnedExerciseNotes: isRecord(raw.pinnedExerciseNotes) ? raw.pinnedExerciseNotes as Record<string, string> : {},
    preferences: isRecord(raw.preferences) ? raw.preferences as UserProfile['preferences'] : undefined,
    cardioEnabled: typeof raw.cardioEnabled === 'boolean' ? raw.cardioEnabled : true,
    calorieOffset: Number.isFinite(Number(raw.calorieOffset)) ? Math.round(Number(raw.calorieOffset)) : 0,
    jointFlags: Array.isArray(raw.jointFlags) ? raw.jointFlags.filter((j): j is any => typeof j === 'string') : [],
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

function isDatabaseShape(value: unknown): value is Partial<AppDatabase> {
  if (!isRecord(value)) return false;
  return Array.isArray(value.profiles) && Array.isArray(value.programs) && Array.isArray(value.sessions);
}

async function preserveRecoverySnapshot(raw: string, reason: string): Promise<void> {
  try {
    await AsyncStorage.setItem(RECOVERY_KEY, JSON.stringify({
      savedAt: new Date().toISOString(),
      reason,
      rawDatabase: raw,
    }));
  } catch (error) {
    console.warn('Could not preserve recovery snapshot:', error);
  }
}

function normalizeSessions(value: unknown): WorkoutSessionLog[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const out: WorkoutSessionLog[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      seenIds.has(item.id) ||
      typeof item.profileId !== 'string' ||
      !Array.isArray(item.exercises)
    ) {
      continue;
    }
    seenIds.add(item.id);
    out.push({
      ...item,
      id: item.id,
      profileId: item.profileId,
      programId: typeof item.programId === 'string' ? item.programId : '',
      dayId: typeof item.dayId === 'string' ? item.dayId : '',
      dayTitle: typeof item.dayTitle === 'string' ? item.dayTitle : 'Тренировка',
      startedAt: typeof item.startedAt === 'string' ? item.startedAt : new Date().toISOString(),
      finishedAt: typeof item.finishedAt === 'string' ? item.finishedAt : new Date().toISOString(),
      durationSeconds: Number.isFinite(Number(item.durationSeconds)) ? Math.max(0, Number(item.durationSeconds)) : 0,
      totalVolume: Number.isFinite(Number(item.totalVolume)) ? Math.max(0, Number(item.totalVolume)) : 0,
      exercises: item.exercises,
    } as WorkoutSessionLog);
  }
  return out;
}

function normalizeDatabase(input: Partial<AppDatabase>): AppDatabase {
  const rawProfiles = Array.isArray(input.profiles) ? input.profiles : [];
  const profiles = rawProfiles
    .filter((profile): profile is UserProfile => isRecord(profile) && typeof profile.id === 'string' && profile.id.length > 0)
    .map(normalizeProfile);

  const activeProfileId = profiles.some((profile) => profile.id === input.activeProfileId)
    ? (input.activeProfileId as string)
    : (profiles[0]?.id ?? null);

  return {
    ...input,
    googleAccount: input.googleAccount ?? null,
    activeProfileId,
    profiles,
    programs: normalizePrograms(input.programs),
    sessions: normalizeSessions(input.sessions),
    activeDraft: input.activeDraft ?? null,
    personalizationVersion: PERSONALIZATION_VERSION,
  } as AppDatabase;
}

let saveQueue: Promise<void> = Promise.resolve();

async function persistSerializedDatabase(serialized: string): Promise<void> {
  const write = saveQueue.then(async () => {
    await AsyncStorage.setItem(DB_KEY, serialized);
  });
  // A failed write must not poison the queue and block all future saves.
  saveQueue = write.catch(() => undefined);
  await write;
}

function parseStoredDatabase(raw: string): Partial<AppDatabase> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isDatabaseShape(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function loadDatabase(): Promise<AppDatabase> {
  try {
    const currentRaw = await AsyncStorage.getItem(DB_KEY);
    const legacyRaw = await AsyncStorage.getItem(LEGACY_DB_KEY);
    let raw = currentRaw;
    let parsed = currentRaw ? parseStoredDatabase(currentRaw) : null;
    let usedLegacy = false;

    if (currentRaw && !parsed) {
      await preserveRecoverySnapshot(currentRaw, 'The current database is malformed or failed structural validation.');
      console.error('MOYA current database failed validation; attempting legacy recovery.');
    }

    if (!parsed && legacyRaw) {
      parsed = parseStoredDatabase(legacyRaw);
      if (parsed) {
        raw = legacyRaw;
        usedLegacy = true;
      } else {
        await preserveRecoverySnapshot(legacyRaw, 'The legacy database is malformed or failed structural validation.');
      }
    }

    if (!raw) {
      const initial = normalizeDatabase(INITIAL_DB);
      await persistSerializedDatabase(JSON.stringify(initial));
      return initial;
    }

    if (!parsed) {
      // Keep the invalid stored value untouched. It remains recoverable through the snapshot.
      return normalizeDatabase(INITIAL_DB);
    }

    const previousVersion = Number(parsed.personalizationVersion) || 0;
    const normalized = normalizeDatabase(parsed);
    if (previousVersion < 6) {
      const freshSplit = cloneDefaultPrograms()[0];
      const existingIdx = normalized.programs.findIndex((p) => p.id === freshSplit.id);
      if (existingIdx >= 0) {
        normalized.programs[existingIdx] = freshSplit;
      } else {
        normalized.programs.unshift(freshSplit);
      }
    }
    if (previousVersion < PERSONALIZATION_VERSION || usedLegacy) {
      // If the current key was corrupt and a valid legacy copy was recovered, keep
      // the corrupt-current snapshot instead of replacing it with the older valid copy.
      if (!(usedLegacy && currentRaw)) {
        await preserveRecoverySnapshot(raw, `Pre-migration database version ${previousVersion}.`);
      }
      await persistSerializedDatabase(JSON.stringify(normalized));
      if (usedLegacy) {
        try { await AsyncStorage.removeItem(LEGACY_DB_KEY); } catch {}
      }
    }

    try {
      const synced = await AsyncStorage.getItem('moya_strength_sync_v660');
      if (!synced) {
        const defaultMap = new Map<string, any>();
        cloneDefaultPrograms().forEach((pr) =>
          pr.days.forEach((d) => d.exercises.forEach((e) => defaultMap.set(e.id, e)))
        );
        normalized.programs = normalized.programs.map((pr) => ({
          ...pr,
          days: pr.days.map((d) => ({
            ...d,
            exercises: d.exercises.map((e) => {
              const fresh = defaultMap.get(e.id);
              if (!fresh || !String(e.id).startsWith('p1_d')) return e;
              return {
                ...e,
                targetReps: fresh.targetReps,
                defaultWeight: fresh.defaultWeight,
                defaultReps: fresh.defaultReps,
                notes: fresh.notes,
              };
            }),
          })),
        }));
        await AsyncStorage.setItem('moya_strength_sync_v660', '1');
        await persistSerializedDatabase(JSON.stringify(normalized));
      }
    } catch {}

    try {
      const migrated = await migrateProfilePhotosToDisk(normalized.profiles);
      if (migrated.migratedCount > 0) {
        normalized.profiles = migrated.profiles;
        await persistSerializedDatabase(JSON.stringify({ ...normalized, activeDraft: null }));
      }
    } catch {}

    return normalized;
  } catch (error) {
    console.warn('Offline storage read error. Existing storage was not cleared:', error);
    return normalizeDatabase(INITIAL_DB);
  }
}

export async function saveDatabase(db: AppDatabase): Promise<boolean> {
  try {
    const migrated = await migrateProfilePhotosToDisk(db.profiles || []);
    const normalized = {
      ...db,
      profiles: migrated.profiles,
      activeDraft: null,
      personalizationVersion: PERSONALIZATION_VERSION,
    };
    const serialized = JSON.stringify(normalized);
    if (typeof serialized !== 'string') throw new Error('Database could not be serialized.');
    await persistSerializedDatabase(serialized);
    return true;
  } catch (error) {
    console.warn('Offline storage write error. The previous saved database was left intact:', error);
    return false;
  }
}

/** Exposed only for an explicit recovery flow; normal app code should never overwrite it. */
export async function getRecoverySnapshot(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(RECOVERY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { rawDatabase?: unknown };
    return typeof parsed.rawDatabase === 'string' ? parsed.rawDatabase : null;
  } catch {
    return null;
  }
}


const ACTIVE_DRAFT_KEY = 'moya_active_draft_v1';

export async function saveActiveDraft(draft: ActiveWorkoutDraft | null): Promise<void> {
  try {
    if (!draft) {
      await AsyncStorage.removeItem(ACTIVE_DRAFT_KEY);
      return;
    }
    const stamped: ActiveWorkoutDraft = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(stamped));
  } catch (e) {
    console.warn('Active draft save error:', e);
  }
}

export function resolveLatestActiveDraft(
  legacyDbDraft?: ActiveWorkoutDraft | null,
  separateDraft?: ActiveWorkoutDraft | null
): ActiveWorkoutDraft | null {
  if (!legacyDbDraft) return separateDraft || null;
  if (!separateDraft) return legacyDbDraft;
  const legacyTs = Date.parse(legacyDbDraft.updatedAt || legacyDbDraft.startedAt || '') || 0;
  const sepTs = Date.parse(separateDraft.updatedAt || separateDraft.startedAt || '') || 0;
  return sepTs >= legacyTs ? separateDraft : legacyDbDraft;
}

export { persistProgressPhotoToDisk };

export async function loadActiveDraft(): Promise<ActiveWorkoutDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ActiveWorkoutDraft) : null;
  } catch {
    return null;
  }
}

let pendingDbToSave: AppDatabase | null = null;
let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/** Debounced, interaction-friendly DB writer for 90Hz UI smoothness on Android */
export function scheduleSaveDatabase(db: AppDatabase, delayMs = 650): void {
  pendingDbToSave = db;
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
  }
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    const snapshot = pendingDbToSave;
    pendingDbToSave = null;
    if (!snapshot) return;
    InteractionManager.runAfterInteractions(() => {
      void saveDatabase(snapshot);
    });
  }, delayMs);
}

/** Flush any pending debounced DB write immediately (e.g. when app goes to background) */
export function flushPendingDatabaseSave(): void {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  const snapshot = pendingDbToSave;
  pendingDbToSave = null;
  if (snapshot) {
    void saveDatabase(snapshot);
  }
}
