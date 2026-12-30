import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { AUTO_MODEL_CASCADE, ApiProviderType, BackupApiKeyEntry, GeminiModelId, HandMeasurements } from '../utils/ai/types';

const API_KEY_STORAGE = 'moya_gemini_api_key_v1';
const PROMPT_STORAGE = 'moya_gemini_food_prompt_v3';
const MODEL_STORAGE = 'moya_gemini_model_v1';
const BACKUP_KEYS_STORAGE = 'moya_backup_api_keys_v1';
const HAND_MEASUREMENTS_STORAGE = 'moya_hand_measurements_v1';

interface SecureStoreLike {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

let cachedSecureStore: SecureStoreLike | null | undefined;

function getOptionalSecureStore(): SecureStoreLike | null {
  if (cachedSecureStore !== undefined) return cachedSecureStore;
  if (Platform.OS === 'web') {
    cachedSecureStore = null;
    return null;
  }
  try {
    // Static import so Metro bundles the native module into the JS bundle.
    // A runtime require through globalThis is not available in React Native.
    const mod = SecureStore as Partial<SecureStoreLike> | undefined;
    if (
      mod &&
      typeof mod.getItemAsync === 'function' &&
      typeof mod.setItemAsync === 'function' &&
      typeof mod.deleteItemAsync === 'function'
    ) {
      cachedSecureStore = mod as SecureStoreLike;
      return cachedSecureStore;
    }
  } catch {
    // If the native module fails on a specific device, fall back cleanly to AsyncStorage.
  }
  cachedSecureStore = null;
  return null;
}

async function readSecret(key: string): Promise<string | null> {
  const secure = getOptionalSecureStore();
  if (secure) {
    try {
      const fromSecure = await secure.getItemAsync(key);
      if (fromSecure !== null) return fromSecure;
      // One-time transparent migration from legacy AsyncStorage -> Android Keystore / SecureStore
      const legacy = await AsyncStorage.getItem(key);
      if (legacy) {
        await secure.setItemAsync(key, legacy);
        await AsyncStorage.removeItem(key).catch(() => {});
        return legacy;
      }
      return null;
    } catch {
      // Fall through to AsyncStorage if SecureStore fails on a specific OEM
    }
  }
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function writeSecret(key: string, value: string | null): Promise<void> {
  const secure = getOptionalSecureStore();
  if (secure) {
    try {
      if (!value) {
        await secure.deleteItemAsync(key);
      } else {
        await secure.setItemAsync(key, value);
      }
      await AsyncStorage.removeItem(key).catch(() => {});
      return;
    } catch {
      // Fall back to AsyncStorage
    }
  }
  try {
    if (!value) {
      await AsyncStorage.removeItem(key);
    } else {
      await AsyncStorage.setItem(key, value);
    }
  } catch {}
}

export function detectApiKeyProvider(rawKey: string): ApiProviderType {
  const k = rawKey.trim();
  if (k.startsWith('sk-or-') || k.startsWith('sk-')) return 'openrouter';
  return 'gemini';
}

export function maskApiKey(rawKey: string): string {
  const k = rawKey.trim();
  if (k.length <= 10) return '••••••';
  return `${k.slice(0, 6)}…${k.slice(-4)}`;
}

export async function loadGeminiApiKey(): Promise<string> {
  return (await readSecret(API_KEY_STORAGE)) || '';
}

export async function saveGeminiApiKey(key: string): Promise<void> {
  const cleaned = key.trim();
  await writeSecret(API_KEY_STORAGE, cleaned || null);
}

export async function loadBackupApiKeys(): Promise<BackupApiKeyEntry[]> {
  try {
    const raw = await readSecret(BACKUP_KEYS_STORAGE);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is BackupApiKeyEntry => {
      if (!item || typeof item !== 'object') return false;
      const rec = item as Record<string, unknown>;
      return (
        typeof rec.id === 'string' &&
        typeof rec.key === 'string' &&
        rec.key.trim().length > 6
      );
    });
  } catch {
    return [];
  }
}

export async function saveBackupApiKeys(keys: BackupApiKeyEntry[]): Promise<void> {
  await writeSecret(BACKUP_KEYS_STORAGE, keys.length > 0 ? JSON.stringify(keys) : null);
}

export async function loadHandMeasurements(): Promise<HandMeasurements> {
  try {
    const raw = await AsyncStorage.getItem(HAND_MEASUREMENTS_STORAGE);
    if (!raw) return { handLengthCm: '17.5', palmWidthCm: '8.5' };
    const p = JSON.parse(raw) as Record<string, unknown>;
    return {
      handLengthCm: typeof p?.handLengthCm === 'string' ? p.handLengthCm : '17.5',
      palmWidthCm: typeof p?.palmWidthCm === 'string' ? p.palmWidthCm : '8.5',
    };
  } catch {
    return { handLengthCm: '17.5', palmWidthCm: '8.5' };
  }
}

export async function saveHandMeasurements(m: HandMeasurements): Promise<void> {
  try {
    await AsyncStorage.setItem(HAND_MEASUREMENTS_STORAGE, JSON.stringify(m));
  } catch {}
}

export async function loadGeminiModel(): Promise<GeminiModelId> {
  try {
    const raw = await AsyncStorage.getItem(MODEL_STORAGE);
    if (raw === 'auto') return 'auto';
    if (raw && AUTO_MODEL_CASCADE.includes(raw as Exclude<GeminiModelId, 'auto'>)) {
      return raw as GeminiModelId;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

export async function saveGeminiModel(model: GeminiModelId): Promise<void> {
  try {
    await AsyncStorage.setItem(MODEL_STORAGE, model);
  } catch {}
}

export async function loadGeminiFoodPrompt(defaultPrompt: string): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(PROMPT_STORAGE);
    if (!raw || raw.trim().length <= 20) return defaultPrompt;
    // Auto-upgrade legacy built-in default prompt while preserving custom user prompts
    if (raw.trim().startsWith('РОЛЬ\nТы анализируешь еду для дневника КБЖУ')) {
      return defaultPrompt;
    }
    return raw;
  } catch {
    return defaultPrompt;
  }
}

export async function saveGeminiFoodPrompt(prompt: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PROMPT_STORAGE, prompt);
  } catch {}
}
