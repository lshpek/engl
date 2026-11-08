import {
  AppDatabase,
  BodyMeasurementsEntry,
  BodyWeightEntry,
  ExerciseTemplate,
  PerformedExercise,
  ProgramTemplate,
  UserProfile,
  WorkoutDayTemplate,
  WorkoutSessionLog,
} from '../types';

export type BackupValidationResult =
  | { ok: true; database: AppDatabase; sourceVersion: number }
  | { ok: false; error: string };

const MAX_BACKUP_BYTES = 90 * 1024 * 1024;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const isRecord = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const isFiniteRange = (value: unknown, min: number, max: number): boolean => {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number >= min && number <= max;
};

const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const isDateTime = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));

function uniqueStringIds(items: unknown[], getId: (item: any) => unknown): boolean {
  const ids = items.map(getId);
  return ids.every((id) => typeof id === 'string' && id.trim().length > 0) && new Set(ids).size === ids.length;
}

function isValidPhotoUri(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.startsWith('file://')) {
    const marker = '/iron-forge-progress-photos/';
    const markerIndex = value.lastIndexOf(marker);
    if (markerIndex < 0 || value.includes('\\') || value.includes('%')) return false;
    const relative = value.slice(markerIndex + marker.length);
    const segments = relative.split('/');
    return segments.every((segment) => /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]{1,5})?$/.test(segment)) &&
      /\.[A-Za-z0-9]{2,5}$/.test(segments[segments.length - 1]);
  } // Legacy same-device backups are checked during restore.
  if (!value.startsWith('data:image/')) return false;
  const match = value.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,([A-Za-z0-9+/]*={0,2})$/);
  if (!match || !match[1] || match[1].length % 4 !== 0) return false;
  const payload = match[1];
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  const estimatedBytes = Math.max(0, Math.floor(payload.length * 3 / 4) - padding);
  return estimatedBytes > 0 && estimatedBytes <= MAX_PHOTO_BYTES;
}

function validateWeightHistory(value: unknown): value is BodyWeightEntry[] {
  return Array.isArray(value) && value.every((entry) =>
    isRecord(entry) && isIsoDate(entry.date) && isFiniteRange(entry.weight, 20, 350)
  );
}

function validateMeasurementsHistory(value: unknown): value is BodyMeasurementsEntry[] {
  if (value === undefined) return true;
  return Array.isArray(value) && value.every((entry) => {
    if (!isRecord(entry) || !isIsoDate(entry.date)) return false;
    return ['chest', 'waist', 'biceps', 'thigh', 'shoulders', 'forearm', 'calf', 'neck', 'hips']
      .every((key) => entry[key] === undefined || isFiniteRange(entry[key], 1, 300));
  });
}

function validateProfile(profile: unknown): profile is UserProfile {
  return isRecord(profile) &&
    typeof profile.id === 'string' && profile.id.trim().length > 0 &&
    typeof profile.name === 'string' && profile.name.trim().length > 0 &&
    (profile.gender === 'male' || profile.gender === 'female') &&
    ['mass', 'strength', 'recomp', 'cut'].includes(profile.goal) &&
    isFiniteRange(profile.age, 9, 120) &&
    isFiniteRange(profile.weight, 20, 350) &&
    isFiniteRange(profile.height, 100, 250) &&
    validateWeightHistory(profile.weightHistory) &&
    validateMeasurementsHistory(profile.measurementsHistory) &&
    (profile.progressPhotos === undefined || (Array.isArray(profile.progressPhotos) && profile.progressPhotos.every((photo: unknown) =>
      isRecord(photo) && typeof photo.id === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(photo.id) &&
      isIsoDate(photo.date) && isValidPhotoUri(photo.dataUri)
    ))) &&
    (profile.foodLogs === undefined || (Array.isArray(profile.foodLogs) && profile.foodLogs.every((food: unknown) =>
      isRecord(food) && typeof food.id === 'string' && food.id.length > 0 && isIsoDate(food.date) &&
      typeof food.name === 'string' && isFiniteRange(food.grams, 0, 100000) &&
      isFiniteRange(food.kcal, 0, 1000000) && isFiniteRange(food.protein ?? 0, 0, 100000) &&
      isFiniteRange(food.fats ?? 0, 0, 100000) && isFiniteRange(food.carbs ?? 0, 0, 100000) &&
      (food.meal === undefined || ['breakfast', 'lunch', 'dinner', 'snack'].includes(food.meal))
    ))) &&
    (profile.customFoods === undefined || (Array.isArray(profile.customFoods) && profile.customFoods.every((food: unknown) =>
      isRecord(food) && typeof food.id === 'string' && food.id.length > 0 && typeof food.name === 'string' && food.name.trim().length > 0 &&
      ['protein', 'carbs', 'fats', 'dairy', 'shake', 'vegetables', 'fruit', 'other'].includes(food.category) &&
      isFiniteRange(food.kcalPer100g, 0, 1000) && isFiniteRange(food.proteinPer100g, 0, 100) &&
      isFiniteRange(food.fatsPer100g, 0, 100) && isFiniteRange(food.carbsPer100g, 0, 100)
    )));
}

function validateExerciseTemplate(exercise: unknown): exercise is ExerciseTemplate {
  return isRecord(exercise) && typeof exercise.id === 'string' && exercise.id.trim().length > 0 &&
    typeof exercise.name === 'string' && exercise.name.trim().length > 0 &&
    Number.isInteger(Number(exercise.targetSets)) && Number(exercise.targetSets) >= 0 && Number(exercise.targetSets) <= 100 &&
    (exercise.targetReps === undefined || typeof exercise.targetReps === 'string') &&
    (exercise.restSeconds === undefined || isFiniteRange(exercise.restSeconds, 0, 7200));
}

function validateProgram(program: unknown): program is ProgramTemplate {
  return isRecord(program) && typeof program.id === 'string' && program.id.trim().length > 0 &&
    typeof program.name === 'string' && Array.isArray(program.days) && program.days.length > 0 &&
    program.days.every((day: unknown) => isRecord(day) && typeof day.id === 'string' &&
      typeof day.title === 'string' && Array.isArray(day.exercises) &&
      uniqueStringIds(day.exercises, (exercise) => exercise.id) && day.exercises.every(validateExerciseTemplate));
}

function validatePerformedExercise(exercise: unknown): exercise is PerformedExercise {
  return isRecord(exercise) && typeof exercise.exerciseId === 'string' && exercise.exerciseId.length > 0 &&
    typeof exercise.name === 'string' && Array.isArray(exercise.sets) &&
    uniqueStringIds(exercise.sets, (set) => set.id) &&
    exercise.sets.every((set: unknown) => isRecord(set) && typeof set.id === 'string' &&
      Number.isInteger(Number(set.setNumber)) && Number(set.setNumber) >= 1 &&
      typeof set.completed === 'boolean' && typeof set.weight === 'string' && typeof set.reps === 'string' &&
      ['W', 'normal', 'F', 'drop'].includes(set.status) &&
      (set.rir === undefined || isFiniteRange(set.rir, 0, 10)) &&
      (set.setDurationSeconds === undefined || isFiniteRange(set.setDurationSeconds, 0, 86400)) &&
      (set.actualRestSeconds === undefined || isFiniteRange(set.actualRestSeconds, 0, 86400)));
}

function validateSession(session: unknown): session is WorkoutSessionLog {
  return isRecord(session) && typeof session.id === 'string' && session.id.length > 0 &&
    typeof session.profileId === 'string' && session.profileId.length > 0 &&
    isDateTime(session.startedAt) && isDateTime(session.finishedAt) &&
    Date.parse(session.finishedAt) >= Date.parse(session.startedAt) &&
    (session.durationSeconds === undefined || isFiniteRange(session.durationSeconds, 0, 7 * 24 * 3600)) &&
    (session.totalVolume === undefined || isFiniteRange(session.totalVolume, 0, 1_000_000_000)) &&
    Array.isArray(session.exercises) && session.exercises.every(validatePerformedExercise);
}

function validateDraft(draft: unknown, profileIds: Set<string>): boolean {
  if (draft === null || draft === undefined) return true;
  return isRecord(draft) && typeof draft.profileId === 'string' && profileIds.has(draft.profileId) &&
    typeof draft.programId === 'string' && typeof draft.dayId === 'string' &&
    isDateTime(draft.startedAt) && isFiniteRange(draft.elapsedSeconds ?? 0, 0, 7 * 24 * 3600) &&
    Array.isArray(draft.exercises) && draft.exercises.every(validatePerformedExercise);
}

export function validateBackupObject(input: unknown): BackupValidationResult {
  if (!isRecord(input)) return { ok: false, error: 'Файл должен содержать JSON-объект.' };
  const isEnvelope = input.format === 'iron-forge-backup';
  if (isEnvelope && (!Number.isInteger(input.version) || input.version < 1 || input.version > 2)) {
    return { ok: false, error: `Версия резервной копии не поддерживается: ${String(input.version)}.` };
  }

  const rawDatabase = isEnvelope ? input.database : input;
  if (!isRecord(rawDatabase)) return { ok: false, error: 'В файле отсутствует база данных приложения МОЙЯ.' };

  const profiles = rawDatabase.profiles;
  const programs = rawDatabase.programs;
  const sessions = rawDatabase.sessions;
  if (!Array.isArray(profiles) || !profiles.every(validateProfile)) {
    return { ok: false, error: 'Профили или история тела имеют неверную структуру.' };
  }
  if (!uniqueStringIds(profiles, (profile) => profile.id)) {
    return { ok: false, error: 'В резервной копии обнаружены повторяющиеся ID профилей.' };
  }
  if (!Array.isArray(programs) || !programs.every((program) =>
    validateProgram(program) && uniqueStringIds(program.days, (day) => day.id)
  ) || !uniqueStringIds(programs, (program) => program.id)) {
    return { ok: false, error: 'Программы или упражнения имеют неверную структуру.' };
  }
  if (!Array.isArray(sessions) || !sessions.every(validateSession) ||
      !uniqueStringIds(sessions, (session) => session.id)) {
    return { ok: false, error: 'Архив тренировок содержит некорректные записи.' };
  }

  const profileIds = new Set(profiles.map((profile: UserProfile) => profile.id));
  // Archived sessions may legitimately refer to profiles deleted by the user; keep
  // those historical records instead of making an otherwise valid backup unusable.
  // An invalid/orphaned active draft is safely discarded, while completed history stays.
  const activeDraft = validateDraft(rawDatabase.activeDraft, profileIds) ? rawDatabase.activeDraft : null;

  const account = rawDatabase.googleAccount;
  const validAccount = account === null || account === undefined || (
    isRecord(account) && typeof account.email === 'string' && typeof account.displayName === 'string' &&
    typeof account.googleId === 'string' && typeof account.signedInAt === 'string'
  );
  if (!validAccount) return { ok: false, error: 'Данные аккаунта имеют неверную структуру.' };

  const activeProfileId = profileIds.has(rawDatabase.activeProfileId)
    ? rawDatabase.activeProfileId
    : (profiles[0]?.id ?? null);

  const database = {
    ...rawDatabase,
    activeProfileId,
    googleAccount: account ?? null,
    activeDraft: activeDraft ?? null,
  } as AppDatabase;

  return { ok: true, database, sourceVersion: isEnvelope ? input.version : 0 };
}

export function parseBackupJson(jsonText: string): BackupValidationResult {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    return { ok: false, error: 'Файл резервной копии пуст.' };
  }
  if (jsonText.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Файл слишком большой для безопасного импорта (лимит 90 МБ).' };
  }
  try {
    return validateBackupObject(JSON.parse(jsonText));
  } catch {
    return { ok: false, error: 'Не удалось прочитать JSON. Файл повреждён или имеет неверный формат.' };
  }
}

export function createBackupEnvelope(database: AppDatabase, createdAt = new Date().toISOString()) {
  return {
    format: 'iron-forge-backup' as const,
    version: 2,
    createdAt,
    database,
  };
}
