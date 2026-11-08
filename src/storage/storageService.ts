import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppDatabase, ProgramTemplate, UserProfile, GoalType, GenderType, BodyMeasurementsEntry, BodyWeightEntry } from '../types';
import { DEFAULT_PROGRAMS } from '../constants/defaultPrograms';

const DB_KEY = '@iron_forge_offline_v2';
const LEGACY_DB_KEY = '@iron_forge_offline_v1';
const RECOVERY_KEY = '@iron_forge_recovery_snapshot_v1';
const PERSONALIZATION_VERSION = 5;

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
  value === 'mass' || value === 'strength' || value === 'recomp' || value === 'cut';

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
    ? raw.progressPhotos.filter((photo) => isRecord(photo) && typeof photo.id === 'string' && typeof photo.dataUri === 'string')
    : [];
  const foodLogs = Array.isArray(raw.foodLogs)
    ? raw.foodLogs.filter((food) => isRecord(food) && typeof food.id === 'string' &&
        isValidIsoDate(food.date) && typeof food.name === 'string' &&
        isFiniteInRange(food.grams, 0, 100000) && isFiniteInRange(food.kcal, 0, 1000000) &&
        isFiniteInRange(food.protein ?? 0, 0, 100000) && isFiniteInRange(food.fats ?? 0, 0, 100000) &&
        isFiniteInRange(food.carbs ?? 0, 0, 100000))
        .map((food) => ({
          ...food,
          grams: Number(food.grams),
          kcal: Number(food.kcal),
          protein: Number(food.protein) || 0,
          fats: Number(food.fats) || 0,
          carbs: Number(food.carbs) || 0,
          ...( ['breakfast', 'lunch', 'dinner', 'snack'].includes(String(food.meal)) ? { meal: food.meal } : {}),
        }))
    : [];

  const validFoodCategories = ['protein', 'carbs', 'fats', 'dairy', 'shake', 'vegetables', 'fruit', 'other'];
  const customFoods = Array.isArray(raw.customFoods)
    ? raw.customFoods.filter((food) => isRecord(food) && typeof food.id === 'string' && food.id.trim() &&
        typeof food.name === 'string' && food.name.trim() && validFoodCategories.includes(String(food.category)) &&
        isFiniteInRange(food.kcalPer100g, 0, 1000) && isFiniteInRange(food.proteinPer100g, 0, 100) &&
        isFiniteInRange(food.fatsPer100g, 0, 100) && isFiniteInRange(food.carbsPer100g, 0, 100))
        .map((food) => ({ ...food,
          kcalPer100g: Number(food.kcalPer100g), proteinPer100g: Number(food.proteinPer100g),
          fatsPer100g: Number(food.fatsPer100g), carbsPer100g: Number(food.carbsPer100g),
        }))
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
    customFoods,
    pinnedExerciseNotes: isRecord(raw.pinnedExerciseNotes) ? raw.pinnedExerciseNotes as Record<string, string> : {},
    preferences: isRecord(raw.preferences) ? raw.preferences as UserProfile['preferences'] : undefined,
    cardioEnabled: typeof raw.cardioEnabled === 'boolean' ? raw.cardioEnabled : true,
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
    sessions: Array.isArray(input.sessions) ? input.sessions : [],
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
      console.error('IRON FORGE current database failed validation; attempting legacy recovery.');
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

    return normalized;
  } catch (error) {
    console.warn('Offline storage read error. Existing storage was not cleared:', error);
    return normalizeDatabase(INITIAL_DB);
  }
}

export async function saveDatabase(db: AppDatabase): Promise<boolean> {
  try {
    const normalized = {
      ...db,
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
