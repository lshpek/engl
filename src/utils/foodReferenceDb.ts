import AsyncStorage from '@react-native-async-storage/async-storage';
import { FoodCatalogItem, LoggedFoodEntry } from '../types';
import { ParsedFoodDraft } from './ai/types';

const FOOD_REF_STORAGE_KEY = 'moya_food_reference_db_v1';
const BARCODE_CACHE_STORAGE_KEY = 'moya_barcode_cache_v1';

export interface FoodReferenceRecord {
  key: string;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  fatsPer100g: number;
  carbsPer100g: number;
  defaultGrams: number;
  usesCount: number;
  updatedAt: string;
}

export interface CachedBarcodeRecord {
  ean: string;
  name: string;
  grams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  fatsPer100g: number;
  carbsPer100g: number;
  updatedAt: string;
}

const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;

export function normalizeFoodKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-zа-я0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function loadFoodReferenceDb(): Promise<FoodReferenceRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(FOOD_REF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveFoodReferencesFromEntries(entries: LoggedFoodEntry[]): Promise<void> {
  if (!entries.length) return;
  try {
    const existing = await loadFoodReferenceDb();
    const map = new Map<string, FoodReferenceRecord>();
    existing.forEach((rec) => map.set(rec.key, rec));

    const nowIso = new Date().toISOString();
    for (const e of entries) {
      const key = normalizeFoodKey(e.name);
      if (!key || key.length < 2 || key.includes('масло при жарке')) continue;
      const grams = Math.max(1, Number(e.grams) || 100);
      const factor = 100 / grams;
      const kcalPer100g = Math.max(0, Math.round(e.kcalPer100g ?? (e.kcal || 0) * factor));
      const proteinPer100g = round1(Math.max(0, e.proteinPer100g ?? (e.protein || 0) * factor));
      const fatsPer100g = round1(Math.max(0, e.fatsPer100g ?? (e.fats || 0) * factor));
      const carbsPer100g = round1(Math.max(0, e.carbsPer100g ?? (e.carbs || 0) * factor));
      if (kcalPer100g <= 0 && proteinPer100g <= 0) continue;

      const prev = map.get(key);
      map.set(key, {
        key,
        name: e.name.trim(),
        kcalPer100g,
        proteinPer100g,
        fatsPer100g,
        carbsPer100g,
        defaultGrams: Math.round(grams),
        usesCount: (prev?.usesCount || 0) + 1,
        updatedAt: nowIso,
      });
    }

    const sorted = Array.from(map.values())
      .sort((a, b) => b.usesCount - a.usesCount || b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 250);
    await AsyncStorage.setItem(FOOD_REF_STORAGE_KEY, JSON.stringify(sorted));
  } catch {}
}

/**
 * Matches AI-detected food items against the user's saved reference DB & customFoods.
 * When matched, keeps AI's gram estimate (editable by user) but locks per-100g macros
 * strictly to the user's saved reference standard!
 */
export async function applyFoodReferenceMatches(
  drafts: ParsedFoodDraft[],
  customFoods: FoodCatalogItem[] = []
): Promise<ParsedFoodDraft[]> {
  if (!drafts.length) return drafts;
  const savedRefs = await loadFoodReferenceDb();

  const pool: Array<{
    key: string;
    name: string;
    kcalPer100g: number;
    proteinPer100g: number;
    fatsPer100g: number;
    carbsPer100g: number;
  }> = [];
  const seen = new Set<string>();

  for (const r of savedRefs) {
    if (!seen.has(r.key)) {
      seen.add(r.key);
      pool.push(r);
    }
  }
  for (const c of customFoods) {
    const k = normalizeFoodKey(c.name);
    if (k && !seen.has(k)) {
      seen.add(k);
      pool.push({
        key: k,
        name: c.name,
        kcalPer100g: c.kcalPer100g,
        proteinPer100g: c.proteinPer100g,
        fatsPer100g: c.fatsPer100g,
        carbsPer100g: c.carbsPer100g,
      });
    }
  }

  if (!pool.length) return drafts;

  return drafts.map((draft) => {
    const dk = normalizeFoodKey(draft.name);
    if (!dk) return draft;
    const match =
      pool.find((p) => p.key === dk) ||
      pool.find((p) => dk.length >= 4 && p.key.length >= 4 && (p.key.includes(dk) || dk.includes(p.key)));
    if (!match) return draft;

    const grams = Math.max(1, draft.grams || 100);
    const factor = grams / 100;
    const refTag = `Эталон из моей базы (${match.kcalPer100g} ккал/100 г)`;
    const mergedNote = draft.note ? `${refTag} · ${draft.note}` : refTag;
    return {
      ...draft,
      kcal: Math.round(match.kcalPer100g * factor),
      protein: round1(match.proteinPer100g * factor),
      fats: round1(match.fatsPer100g * factor),
      carbs: round1(match.carbsPer100g * factor),
      confidence: 'Эталон',
      note: mergedNote,
    };
  });
}

export async function lookupCachedBarcode(ean: string): Promise<CachedBarcodeRecord | null> {
  const clean = ean.replace(/\D/g, '');
  if (clean.length < 8) return null;
  try {
    const raw = await AsyncStorage.getItem(BARCODE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const map: Record<string, CachedBarcodeRecord> = JSON.parse(raw);
    return map[clean] || null;
  } catch {
    return null;
  }
}

export async function saveCachedBarcode(ean: string, draft: ParsedFoodDraft): Promise<void> {
  const clean = ean.replace(/\D/g, '');
  if (clean.length < 8) return;
  try {
    const raw = await AsyncStorage.getItem(BARCODE_CACHE_STORAGE_KEY);
    const map: Record<string, CachedBarcodeRecord> = raw ? JSON.parse(raw) : {};
    const grams = Math.max(1, draft.grams || 100);
    const factor = 100 / grams;
    map[clean] = {
      ean: clean,
      name: draft.name,
      grams: Math.round(grams),
      kcalPer100g: Math.round((draft.kcal || 0) * factor),
      proteinPer100g: round1((draft.protein || 0) * factor),
      fatsPer100g: round1((draft.fats || 0) * factor),
      carbsPer100g: round1((draft.carbs || 0) * factor),
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(BARCODE_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export async function upsertFoodReference(input: {
  key?: string;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  fatsPer100g: number;
  carbsPer100g: number;
  defaultGrams?: number;
}): Promise<FoodReferenceRecord[]> {
  const cleanName = input.name.trim();
  const nextKey = normalizeFoodKey(cleanName);
  if (!cleanName || nextKey.length < 2) return loadFoodReferenceDb();
  const existing = await loadFoodReferenceDb();
  const map = new Map<string, FoodReferenceRecord>();
  existing.forEach((rec) => map.set(rec.key, rec));
  if (input.key && input.key !== nextKey) {
    map.delete(input.key);
  }
  const prev = map.get(nextKey);
  map.set(nextKey, {
    key: nextKey,
    name: cleanName,
    kcalPer100g: Math.max(0, Math.round(Number(input.kcalPer100g) || 0)),
    proteinPer100g: round1(Math.max(0, Number(input.proteinPer100g) || 0)),
    fatsPer100g: round1(Math.max(0, Number(input.fatsPer100g) || 0)),
    carbsPer100g: round1(Math.max(0, Number(input.carbsPer100g) || 0)),
    defaultGrams: Math.max(1, Math.round(Number(input.defaultGrams) || prev?.defaultGrams || 100)),
    usesCount: prev?.usesCount || 1,
    updatedAt: new Date().toISOString(),
  });
  const sorted = Array.from(map.values())
    .sort((a, b) => b.usesCount - a.usesCount || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 250);
  await AsyncStorage.setItem(FOOD_REF_STORAGE_KEY, JSON.stringify(sorted));
  return sorted;
}

export async function deleteFoodReference(key: string): Promise<FoodReferenceRecord[]> {
  const existing = await loadFoodReferenceDb();
  const next = existing.filter((r) => r.key !== key);
  await AsyncStorage.setItem(FOOD_REF_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function loadCachedBarcodes(): Promise<CachedBarcodeRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(BARCODE_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const map: Record<string, CachedBarcodeRecord> = JSON.parse(raw);
    return Object.values(map).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  } catch {
    return [];
  }
}

export async function updateCachedBarcode(rec: CachedBarcodeRecord): Promise<CachedBarcodeRecord[]> {
  const clean = rec.ean.replace(/\D/g, '');
  if (clean.length < 8) return loadCachedBarcodes();
  const raw = await AsyncStorage.getItem(BARCODE_CACHE_STORAGE_KEY);
  const map: Record<string, CachedBarcodeRecord> = raw ? JSON.parse(raw) : {};
  map[clean] = {
    ...rec,
    ean: clean,
    name: rec.name.trim() || rec.name,
    grams: Math.max(1, Math.round(Number(rec.grams) || 100)),
    kcalPer100g: Math.max(0, Math.round(Number(rec.kcalPer100g) || 0)),
    proteinPer100g: round1(Math.max(0, Number(rec.proteinPer100g) || 0)),
    fatsPer100g: round1(Math.max(0, Number(rec.fatsPer100g) || 0)),
    carbsPer100g: round1(Math.max(0, Number(rec.carbsPer100g) || 0)),
    updatedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(BARCODE_CACHE_STORAGE_KEY, JSON.stringify(map));
  return Object.values(map).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export async function deleteCachedBarcode(ean: string): Promise<CachedBarcodeRecord[]> {
  const clean = ean.replace(/\D/g, '');
  const raw = await AsyncStorage.getItem(BARCODE_CACHE_STORAGE_KEY);
  const map: Record<string, CachedBarcodeRecord> = raw ? JSON.parse(raw) : {};
  delete map[clean];
  await AsyncStorage.setItem(BARCODE_CACHE_STORAGE_KEY, JSON.stringify(map));
  return Object.values(map).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
