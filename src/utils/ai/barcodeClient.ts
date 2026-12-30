import { ParsedFoodDraft } from './types';

const OPEN_FOOD_FACTS_TIMEOUT_MS = 8000;

function safeNum(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(String(val ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function roundTo5(n: number): number {
  return Math.round(n / 5) * 5;
}

function makeDraftId(idx: number): string {
  return `ai_food_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Queries Open Food Facts by EAN/UPC barcode with strict 8s AbortController timeout
 * and external AbortSignal propagation so gym LTE drops never hang the scanner.
 */
function parseQuantityStringToGrams(raw: unknown): number {
  if (typeof raw !== 'string') return 0;
  const text = raw.toLowerCase().replace(',', '.');
  const m = text.match(/(\d+(?:\.\d+)?)\s*(кг|kg|г|гр|g|мл|ml|л|l)\b/);
  if (!m) return 0;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return 0;
  const unit = m[2];
  if (unit === 'кг' || unit === 'kg' || unit === 'л' || unit === 'l') {
    return Math.round(val * 1000);
  }
  return Math.round(val);
}

function resolvePackageGrams(prod: Record<string, unknown>): { grams: number; packageGrams: number } {
  let pkg = safeNum(prod.product_quantity, 0);
  const unit = String(prod.product_quantity_unit || '').toLowerCase().trim();
  if (pkg > 0 && (unit === 'kg' || unit === 'кг' || unit === 'l' || unit === 'л')) {
    pkg = Math.round(pkg * 1000);
  }
  if (pkg <= 0) {
    pkg = parseQuantityStringToGrams(prod.quantity);
  }
  const serving = safeNum(prod.serving_quantity, 0) || parseQuantityStringToGrams(prod.serving_size);

  // For normal single-package items (bars, chocolate 80g, yogurt 150g, cottage cheese 200g, drinks 330-500ml)
  // always default to the full net package weight rather than a tiny 16g "3-square" serving!
  if (pkg >= 15 && pkg <= 500) {
    return { grams: Math.round(pkg), packageGrams: Math.round(pkg) };
  }
  // For bulk packages (>500g, e.g. 1kg rice or 2kg whey), default to a sensible serving or 100g
  if (pkg > 500) {
    const bulkDefault = serving >= 15 && serving <= 300 ? Math.round(serving) : 100;
    return { grams: bulkDefault, packageGrams: Math.round(pkg) };
  }
  if (serving >= 15 && serving <= 500) {
    return { grams: Math.round(serving), packageGrams: 0 };
  }
  return { grams: 100, packageGrams: 0 };
}

export async function fetchOpenFoodFactsByBarcode(
  code: string,
  externalSignal?: AbortSignal
): Promise<ParsedFoodDraft | null> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 8 || clean.length > 14) return null;
  if (externalSignal?.aborted) return null;

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const onExternalAbort = () => ctrl?.abort();
  if (externalSignal && ctrl) {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timeoutHandle = ctrl
    ? setTimeout(() => ctrl.abort(), OPEN_FOOD_FACTS_TIMEOUT_MS)
    : null;

  try {
    const resp = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${clean}.json`,
      ctrl ? { signal: ctrl.signal } : undefined
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      status?: number;
      product?: Record<string, unknown>;
    };
    if (!data || data.status !== 1 || !data.product) return null;

    const prod = data.product;
    const n = (prod.nutriments && typeof prod.nutriments === 'object'
      ? prod.nutriments
      : {}) as Record<string, unknown>;

    const p100 = safeNum(n.proteins_100g, 0);
    const f100 = safeNum(n.fat_100g, 0);
    const c100 = safeNum(n.carbohydrates_100g, 0);
    const k100 = safeNum(n['energy-kcal_100g'], roundTo5(p100 * 4 + f100 * 9 + c100 * 4));
    if (k100 <= 0 && p100 <= 0) return null;

    const { grams: resolvedGrams, packageGrams } = resolvePackageGrams(prod);
    const grams = Math.max(10, resolvedGrams);
    const factor = grams / 100;
    const brandRaw = typeof prod.brands === 'string' && prod.brands.trim() ? prod.brands.trim() : '';
    const rawName = String(prod.product_name_ru || prod.product_name || `Продукт ${clean}`).trim();
    const name =
      brandRaw && !rawName.toLowerCase().includes(brandRaw.toLowerCase())
        ? `${brandRaw} — ${rawName}`
        : rawName;

    return {
      id: makeDraftId(0),
      name: name.slice(0, 64),
      grams,
      kcal: Math.round(k100 * factor),
      protein: round1(p100 * factor),
      fats: round1(f100 * factor),
      carbs: round1(c100 * factor),
      meal: 'snack',
      confidence: `EAN ${clean}`,
      note: packageGrams > 0 ? `База Open Food Facts · упаковка ${packageGrams} г (${Math.round(k100)} ккал/100 г)` : `База Open Food Facts (${Math.round(k100)} ккал/100 г)`,
      selected: true,
    };
  } catch {
    return null;
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    if (externalSignal && ctrl) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
