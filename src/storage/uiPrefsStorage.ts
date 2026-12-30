import AsyncStorage from '@react-native-async-storage/async-storage';

const SCAN_HISTORY_STORAGE_KEY = 'moya_scanner_history_v1';
const PROGRAM_WEEKDAYS_KEY = 'moya_program_weekdays_v1';
const SLEEP_LOGS_KEY = 'moya_sleep_logs_v1';
const FOOD_REF_DB_KEY = 'moya_food_ref_db_v1';
const BARCODE_CACHE_KEY = 'moya_barcode_cache_v1';

export async function loadJsonStorage<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function saveJsonStorage<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export async function loadRawStorageItem(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function saveRawStorageItem(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {}
}

export async function removeStorageItem(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {}
}

export async function loadScanHistoryRaw(): Promise<string | null> {
  return loadRawStorageItem(SCAN_HISTORY_STORAGE_KEY);
}

export async function saveScanHistoryJson(entries: unknown[]): Promise<void> {
  await saveJsonStorage(SCAN_HISTORY_STORAGE_KEY, entries);
}

export async function loadProgramWeekdaysMap(): Promise<Record<string, number[]> | null> {
  return loadJsonStorage<Record<string, number[]> | null>(PROGRAM_WEEKDAYS_KEY, null);
}

export async function saveProgramWeekdaysMap(map: Record<string, number[]>): Promise<void> {
  await saveJsonStorage(PROGRAM_WEEKDAYS_KEY, map);
}

export async function loadFavoriteFoodIds(storageKey: string): Promise<string[]> {
  const parsed = await loadJsonStorage<unknown>(storageKey, []);
  return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
}

export async function saveFavoriteFoodIds(storageKey: string, ids: string[]): Promise<void> {
  await saveJsonStorage(storageKey, ids);
}

export interface ExtraBackupStores {
  sleepLogsRaw: string | null;
  foodReferencesRaw: string | null;
  barcodeCacheRaw: string | null;
}

export async function loadExtraBackupStores(): Promise<ExtraBackupStores> {
  const [sleepLogsRaw, foodReferencesRaw, barcodeCacheRaw] = await Promise.all([
    loadRawStorageItem(SLEEP_LOGS_KEY),
    loadRawStorageItem(FOOD_REF_DB_KEY),
    loadRawStorageItem(BARCODE_CACHE_KEY),
  ]);
  return { sleepLogsRaw, foodReferencesRaw, barcodeCacheRaw };
}

export async function restoreExtraBackupStores(input: {
  sleepLogs?: unknown;
  foodReferences?: unknown;
  barcodeCache?: unknown;
}): Promise<void> {
  const tasks: Promise<void>[] = [];
  if (input.sleepLogs !== undefined) {
    tasks.push(saveJsonStorage(SLEEP_LOGS_KEY, input.sleepLogs));
  }
  if (input.foodReferences !== undefined) {
    tasks.push(saveJsonStorage(FOOD_REF_DB_KEY, input.foodReferences));
  }
  if (input.barcodeCache !== undefined) {
    tasks.push(saveJsonStorage(BARCODE_CACHE_KEY, input.barcodeCache));
  }
  await Promise.all(tasks);
}
