export type BarcodeScanState = 'searching' | 'locking' | 'locked';

export interface BarcodeRoiRect {
  x: number;
  y: number;
  width: number;
  height: number;
  frameW: number;
  frameH: number;
}

export interface NativeBarcodePayload {
  raw: string;
  bounds?: {
    origin?: { x: number; y: number };
    size?: { width: number; height: number };
  };
  cornerPoints?: Array<{ x: number; y: number }>;
}

/**
 * Standard modulo-10 checksum validator for EAN-13, EAN-8, and UPC-A barcodes.
 */
export function isValidBarcodeChecksum(digits: string): boolean {
  const clean = digits.replace(/\D/g, '');
  if (clean.length === 13) {
    let sum = 0;
    for (let i = 0; i < 12; i += 1) {
      const n = clean.charCodeAt(i) - 48;
      sum += i % 2 === 0 ? n : n * 3;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === clean.charCodeAt(12) - 48;
  }
  if (clean.length === 8) {
    let sum = 0;
    for (let i = 0; i < 7; i += 1) {
      const n = clean.charCodeAt(i) - 48;
      sum += i % 2 === 0 ? n * 3 : n;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === clean.charCodeAt(7) - 48;
  }
  if (clean.length === 12) {
    let sum = 0;
    for (let i = 0; i < 11; i += 1) {
      const n = clean.charCodeAt(i) - 48;
      sum += i % 2 === 0 ? n * 3 : n;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === clean.charCodeAt(11) - 48;
  }
  return false;
}

/**
 * Pure TypeScript EAN-13 / UPC-A 1D barcode decoder from RGBA scanlines.
 * Works offline in any browser (including Windows Brave/Chrome without BarcodeDetector).
 */
const EAN_L_CODES = [
  '3211', '2221', '2122', '1411', '1132',
  '1231', '1114', '1312', '1213', '3112',
];
const EAN_G_CODES = [
  '1123', '1222', '2212', '1141', '2311',
  '1321', '4111', '2131', '3121', '2113',
];
const EAN_PARITY_MAP: Record<string, string> = {
  LLLLLL: '0', LLGLGG: '1', LLGGLG: '2', LLGGGL: '3', LGLLGG: '4',
  LGGLLG: '5', LGGGLL: '6', LGLGLG: '7', LGLGGL: '8', LGGLGL: '9',
};

function matchEanDigit(runs: number[], offset: number, moduleW: number, table: string[]): number {
  let bestIdx = -1;
  let bestErr = 0.82;
  for (let d = 0; d < 10; d += 1) {
    const pat = table[d];
    let err = 0;
    for (let k = 0; k < 4; k += 1) {
      const expected = pat.charCodeAt(k) - 48;
      const actual = runs[offset + k] / moduleW;
      err += Math.abs(actual - expected);
    }
    if (err < bestErr) {
      bestErr = err;
      bestIdx = d;
    }
  }
  return bestIdx;
}

function decodeEan13FromRunLengths(runs: number[], firstIsBlack: boolean): string | null {
  // EAN-13 has 59 alternating bar/space runs: 3 (start) + 24 (left) + 5 (center) + 24 (right) + 3 (end)
  if (runs.length < 59) return null;
  const startOffset = firstIsBlack ? 0 : 1;
  for (let i = startOffset; i <= runs.length - 59; i += 2) {
    const s0 = runs[i];
    const s1 = runs[i + 1];
    const s2 = runs[i + 2];
    const unit = (s0 + s1 + s2) / 3;
    if (unit < 1.1) continue;
    if (
      Math.abs(s0 / unit - 1) > 0.55 ||
      Math.abs(s1 / unit - 1) > 0.55 ||
      Math.abs(s2 / unit - 1) > 0.55
    ) {
      continue;
    }

    // Refine module width across the full 95-module barcode span
    let totalW = 0;
    for (let k = 0; k < 59; k += 1) totalW += runs[i + k];
    const mod = totalW / 95;
    if (mod < 1.0) continue;

    // Verify center guard (5 runs at offset +27: 1-1-1-1-1) & end guard (3 runs at offset +56: 1-1-1)
    let guardOk = true;
    for (let g = 0; g < 5; g += 1) {
      if (Math.abs(runs[i + 27 + g] / mod - 1) > 0.65) {
        guardOk = false;
        break;
      }
    }
    if (!guardOk) continue;
    for (let g = 0; g < 3; g += 1) {
      if (Math.abs(runs[i + 56 + g] / mod - 1) > 0.65) {
        guardOk = false;
        break;
      }
    }
    if (!guardOk) continue;

    let parity = '';
    const digits: number[] = [];
    let valid = true;

    // 6 left digits (each starts with white space at i+3+d*4)
    for (let d = 0; d < 6; d += 1) {
      const off = i + 3 + d * 4;
      const localMod = (runs[off] + runs[off + 1] + runs[off + 2] + runs[off + 3]) / 7;
      const lMatch = matchEanDigit(runs, off, localMod, EAN_L_CODES);
      const gMatch = matchEanDigit(runs, off, localMod, EAN_G_CODES);
      if (lMatch < 0 && gMatch < 0) {
        valid = false;
        break;
      }
      if (lMatch >= 0 && gMatch < 0) {
        parity += 'L';
        digits.push(lMatch);
      } else if (gMatch >= 0 && lMatch < 0) {
        parity += 'G';
        digits.push(gMatch);
      } else {
        // Pick closer match
        let errL = 0;
        let errG = 0;
        for (let k = 0; k < 4; k += 1) {
          errL += Math.abs(runs[off + k] / localMod - (EAN_L_CODES[lMatch].charCodeAt(k) - 48));
          errG += Math.abs(runs[off + k] / localMod - (EAN_G_CODES[gMatch].charCodeAt(k) - 48));
        }
        if (errL <= errG) {
          parity += 'L';
          digits.push(lMatch);
        } else {
          parity += 'G';
          digits.push(gMatch);
        }
      }
    }
    if (!valid) continue;

    const firstDigit = EAN_PARITY_MAP[parity];
    if (!firstDigit) continue;

    // 6 right digits (R-code has same run-length pattern as L-code, starting with black bar at i+32+d*4)
    for (let d = 0; d < 6; d += 1) {
      const off = i + 32 + d * 4;
      const localMod = (runs[off] + runs[off + 1] + runs[off + 2] + runs[off + 3]) / 7;
      const rMatch = matchEanDigit(runs, off, localMod, EAN_L_CODES);
      if (rMatch < 0) {
        valid = false;
        break;
      }
      digits.push(rMatch);
    }
    if (!valid) continue;

    const candidate = firstDigit + digits.join('');
    if (isValidBarcodeChecksum(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function decodeEan13FromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): string | null {
  if (width < 120 || height < 24) return null;
  const rowFracs = [0.22, 0.30, 0.38, 0.46, 0.54, 0.62, 0.70, 0.78];
  const halfWin = Math.max(12, Math.floor(width / 16));

  for (const frac of rowFracs) {
    const y = Math.max(1, Math.min(height - 2, Math.floor(height * frac)));
    const luma = new Float32Array(width);
    const prefix = new Float32Array(width + 1);

    // 3-row vertical average reduces camera noise while preserving sharp vertical bars
    for (let x = 0; x < width; x += 1) {
      let acc = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const idx = ((y + dy) * width + x) * 4;
        acc += (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
      }
      const v = acc / 3;
      luma[x] = v;
      prefix[x + 1] = prefix[x] + v;
    }

    // Adaptive local thresholding (handles uneven lighting, shadows, and colored packaging edges)
    const runs: number[] = [];
    let curBlack = false;
    let curLen = 0;
    let firstIsBlack = false;

    for (let x = 0; x < width; x += 1) {
      const lx = Math.max(0, x - halfWin);
      const rx = Math.min(width, x + halfWin + 1);
      const localMean = (prefix[rx] - prefix[lx]) / (rx - lx);
      const isBlack = luma[x] < localMean - 5;
      if (x === 0) {
        curBlack = isBlack;
        firstIsBlack = isBlack;
        curLen = 1;
      } else if (isBlack === curBlack) {
        curLen += 1;
      } else {
        runs.push(curLen);
        curBlack = isBlack;
        curLen = 1;
      }
    }
    if (curLen > 0) runs.push(curLen);

    const decoded = decodeEan13FromRunLengths(runs, firstIsBlack);
    if (decoded) return decoded;

    // Also try reversed scanline (upside-down package!)
    const revRuns = runs.slice().reverse();
    const revFirstBlack = (runs.length % 2 === 1) ? firstIsBlack : !firstIsBlack;
    const revDecoded = decodeEan13FromRunLengths(revRuns, revFirstBlack);
    if (revDecoded) return revDecoded;
  }

  return null;
}

/**
 * Checks whether a native expo-camera barcode detection falls inside the yellow viewfinder ROI.
 * Safely handles normalized (0..1), screen-pixel, and missing-bounds device outputs.
 */
export function isNativeBarcodeInsideRoi(
  payload: NativeBarcodePayload,
  roi: BarcodeRoiRect
): boolean {
  if (roi.frameW <= 0 || roi.frameH <= 0 || roi.width <= 0 || roi.height <= 0) {
    return true;
  }

  let cx: number | null = null;
  let cy: number | null = null;

  if (Array.isArray(payload.cornerPoints) && payload.cornerPoints.length >= 2) {
    let sx = 0;
    let sy = 0;
    let valid = 0;
    for (const pt of payload.cornerPoints) {
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        sx += pt.x;
        sy += pt.y;
        valid += 1;
      }
    }
    if (valid >= 2) {
      cx = sx / valid;
      cy = sy / valid;
    }
  }

  if ((cx === null || cy === null) && payload.bounds?.origin && payload.bounds?.size) {
    const ox = Number(payload.bounds.origin.x);
    const oy = Number(payload.bounds.origin.y);
    const sw = Number(payload.bounds.size.width);
    const sh = Number(payload.bounds.size.height);
    if (Number.isFinite(ox) && Number.isFinite(oy) && Number.isFinite(sw) && Number.isFinite(sh)) {
      cx = ox + sw / 2;
      cy = oy + sh / 2;
    }
  }

  if (cx === null || cy === null || (cx === 0 && cy === 0)) {
    return true;
  }

  if (cx >= 0 && cx <= 1.05 && cy >= 0 && cy <= 1.05) {
    cx *= roi.frameW;
    cy *= roi.frameH;
  } else if (cx > roi.frameW * 1.15 || cy > roi.frameH * 1.15) {
    return true;
  }

  const padX = roi.width * 0.1;
  const padY = roi.height * 0.14;
  return (
    cx >= roi.x - padX &&
    cx <= roi.x + roi.width + padX &&
    cy >= roi.y - padY &&
    cy <= roi.y + roi.height + padY
  );
}

/**
 * Requires 2 consecutive matching readings within a short time window to eliminate
 * blurry single-frame false positives while keeping capture near-instant (~200-350ms).
 */
export interface BarcodeStabilizer {
  feed: (code: string, nowMs?: number) => { state: BarcodeScanState; code: string | null };
  reset: () => void;
}

export function createBarcodeStabilizer(
  requiredHits: number = 2,
  windowMs: number = 950
): BarcodeStabilizer {
  let lastCode = '';
  let hits = 0;
  let lastTs = 0;

  return {
    feed(raw: string, nowMs: number = Date.now()) {
      const code = raw.replace(/\D/g, '');
      if (code.length < 8) {
        return { state: 'searching', code: null };
      }
      if (code === lastCode && nowMs - lastTs <= windowMs) {
        hits += 1;
      } else {
        lastCode = code;
        hits = 1;
      }
      lastTs = nowMs;

      const needed = isValidBarcodeChecksum(code) ? requiredHits : requiredHits + 1;
      if (hits >= needed) {
        return { state: 'locked', code };
      }
      return { state: 'locking', code: null };
    },
    reset() {
      lastCode = '';
      hits = 0;
      lastTs = 0;
    },
  };
}

/**
 * Computes the exact source pixel rectangle on an HTML5 <video> element that corresponds
 * to the yellow barcode viewfinder cutout, accounting for CSS object-fit: cover and zoom.
 */
export function computeWebVideoRoiCrop(
  videoW: number,
  videoH: number,
  roi: BarcodeRoiRect,
  zoomLevel: number = 1,
  padFraction: number = 0
): { sx: number; sy: number; sw: number; sh: number } {
  const effectiveZoom = zoomLevel > 1 ? zoomLevel : 1;
  const scale =
    zoomLevel < 1
      ? Math.min(roi.frameW / videoW, roi.frameH / videoH)
      : Math.max(roi.frameW / videoW, roi.frameH / videoH) * effectiveZoom;

  const renderedW = videoW * scale;
  const renderedH = videoH * scale;
  const offsetX = (roi.frameW - renderedW) / 2;
  const offsetY = (roi.frameH - renderedH) / 2;

  const padX = roi.width * padFraction;
  const padY = roi.height * padFraction;
  const vx1 = roi.x - padX;
  const vy1 = roi.y - padY;
  const vw = roi.width + padX * 2;
  const vh = roi.height + padY * 2;

  const rawSx = (vx1 - offsetX) / scale;
  const rawSy = (vy1 - offsetY) / scale;
  const rawSw = vw / scale;
  const rawSh = vh / scale;

  const sx = Math.max(0, Math.min(videoW - 4, Math.round(rawSx)));
  const sy = Math.max(0, Math.min(videoH - 4, Math.round(rawSy)));
  const sw = Math.max(4, Math.min(videoW - sx, Math.round(rawSw)));
  const sh = Math.max(4, Math.min(videoH - sy, Math.round(rawSh)));
  return { sx, sy, sw, sh };
}

export interface VisualSignatureResult {
  looksLikeBarcode: boolean;
  isSteady: boolean;
  lumaSample: Uint8Array;
}

/**
 * Adaptive-threshold 1D barcode visual signature detector (fallback when bars are slightly blurred
 * for direct EAN-13 decoding). Scans upper+middle bands where bars sit even if digits occupy the bottom.
 */
export function analyzeBarcodeVisualSignature(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  prevLuma: Uint8Array | null
): VisualSignatureResult {
  const rowFracs = [0.18, 0.26, 0.34, 0.42, 0.50, 0.58];
  const rows: Uint8Array[] = [];
  const xStart = Math.floor(width * 0.04);
  const xEnd = Math.ceil(width * 0.96);
  const span = Math.max(1, xEnd - xStart);
  const halfWin = Math.max(8, Math.floor(span / 14));

  let qualifyingRows = 0;

  for (const frac of rowFracs) {
    const y = Math.max(0, Math.min(height - 1, Math.floor(height * frac)));
    const row = new Uint8Array(span);
    const prefix = new Float32Array(span + 1);
    let minL = 255;
    let maxL = 0;

    for (let x = xStart; x < xEnd; x += 1) {
      const idx = (y * width + x) * 4;
      const luma = (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
      const pos = x - xStart;
      row[pos] = luma;
      prefix[pos + 1] = prefix[pos] + luma;
      if (luma < minL) minL = luma;
      if (luma > maxL) maxL = luma;
    }
    rows.push(row);

    const contrast = maxL - minL;
    if (contrast < 48) continue;

    // Local adaptive transitions (handles off-center barcodes next to dark hands/packaging)
    let state = 1;
    let transitions = 0;
    const hyst = Math.max(8, contrast * 0.10);
    for (let i = 0; i < span; i += 1) {
      const lx = Math.max(0, i - halfWin);
      const rx = Math.min(span, i + halfWin + 1);
      const localMean = (prefix[rx] - prefix[lx]) / (rx - lx);
      const v = row[i];
      if (state === 1 && v < localMean - hyst) {
        state = 0;
        transitions += 1;
      } else if (state === 0 && v > localMean + hyst) {
        state = 1;
        transitions += 1;
      }
    }
    if (transitions >= 18 && transitions <= 115) {
      qualifyingRows += 1;
    }
  }

  let coherentPairs = 0;
  for (let r = 0; r < rows.length - 1; r += 1) {
    const a = rows[r];
    const b = rows[r + 1];
    let diffSum = 0;
    for (let i = 0; i < span; i += 1) {
      diffSum += Math.abs(a[i] - b[i]);
    }
    if (diffSum / span < 28) {
      coherentPairs += 1;
    }
  }

  const lumaSample = rows[2] || rows[0] || new Uint8Array(span);
  let isSteady = false;
  if (prevLuma && prevLuma.length === lumaSample.length) {
    let motionSum = 0;
    for (let i = 0; i < lumaSample.length; i += 1) {
      motionSum += Math.abs(lumaSample[i] - prevLuma[i]);
    }
    isSteady = motionSum / lumaSample.length < 18;
  }

  const looksLikeBarcode = qualifyingRows >= 3 && coherentPairs >= 3;
  return { looksLikeBarcode, isSteady, lumaSample };
}
