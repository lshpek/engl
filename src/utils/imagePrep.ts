import { Platform } from 'react-native';

export const AI_PHOTO_MAX_LONG_EDGE = 1600;
export const AI_PHOTO_JPEG_QUALITY = 0.75;

export type AiImageProfile = 'food' | 'form' | 'technique' | 'label';

export const AI_IMAGE_PROFILES: Record<AiImageProfile, { maxLongEdge: number; quality: number }> = {
  food: { maxLongEdge: 1536, quality: 0.82 },
  form: { maxLongEdge: 1440, quality: 0.82 },
  technique: { maxLongEdge: 1024, quality: 0.76 },
  label: { maxLongEdge: 1600, quality: 0.85 },
};

export function getAiImageProfileConfig(profile?: AiImageProfile): { maxLongEdge: number; quality: number } {
  if (profile && AI_IMAGE_PROFILES[profile]) {
    return AI_IMAGE_PROFILES[profile];
  }
  return { maxLongEdge: AI_PHOTO_MAX_LONG_EDGE, quality: AI_PHOTO_JPEG_QUALITY };
}

export interface PreparedAiPhoto {
  uri: string;
  base64: string;
  mimeType: string;
  width?: number;
  height?: number;
}

/**
 * Scales down an image to at most 1600 px on the long edge (preserving aspect ratio,
 * never upscaling) and encodes as JPEG 0.75 so nutrition labels remain crisp while
 * keeping payloads fast and reliable for Gemini / OpenRouter Vision.
 */
export async function prepareDataUrlForAi(
  dataUrl: string,
  maxLongEdge: number = AI_PHOTO_MAX_LONG_EDGE,
  quality: number = AI_PHOTO_JPEG_QUALITY
): Promise<PreparedAiPhoto> {
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Image !== 'undefined') {
    return new Promise<PreparedAiPhoto>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width || 0;
          let h = img.naturalHeight || img.height || 0;
          const longEdge = Math.max(w, h);
          if (longEdge > maxLongEdge && longEdge > 0) {
            const scale = maxLongEdge / longEdge;
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          if (w > 0 && h > 0) {
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, 0, 0, w, h);
              const outUrl = canvas.toDataURL('image/jpeg', quality);
              const comma = outUrl.indexOf(',');
              resolve({
                uri: outUrl,
                base64: comma >= 0 ? outUrl.slice(comma + 1) : outUrl,
                mimeType: 'image/jpeg',
                width: w,
                height: h,
              });
              return;
            }
          }
        } catch {}
        const comma = dataUrl.indexOf(',');
        resolve({
          uri: dataUrl,
          base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
          mimeType: 'image/jpeg',
        });
      };
      img.onerror = () => {
        const comma = dataUrl.indexOf(',');
        resolve({
          uri: dataUrl,
          base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
          mimeType: 'image/jpeg',
        });
      };
      img.src = dataUrl;
    });
  }

  const comma = dataUrl.indexOf(',');
  return {
    uri: dataUrl,
    base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
    mimeType: 'image/jpeg',
  };
}

/**
 * Resizes a video/canvas element frame to max 1600 px on the long edge (JPEG 0.75).
 */
export function captureCanvasFrameForAi(
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  crop?: { sx: number; sy: number; sw: number; sh: number },
  maxLongEdge: number = AI_PHOTO_MAX_LONG_EDGE,
  quality: number = AI_PHOTO_JPEG_QUALITY
): PreparedAiPhoto | null {
  if (typeof document === 'undefined') return null;
  const sx = crop ? crop.sx : 0;
  const sy = crop ? crop.sy : 0;
  const sw = crop ? crop.sw : srcW;
  const sh = crop ? crop.sh : srcH;
  if (sw <= 0 || sh <= 0) return null;

  let outW = sw;
  let outH = sh;
  const longEdge = Math.max(outW, outH);
  if (longEdge > maxLongEdge) {
    const scale = maxLongEdge / longEdge;
    outW = Math.max(1, Math.round(outW * scale));
    outH = Math.max(1, Math.round(outH * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH);
  const outUrl = canvas.toDataURL('image/jpeg', quality);
  const comma = outUrl.indexOf(',');
  return {
    uri: outUrl,
    base64: comma >= 0 ? outUrl.slice(comma + 1) : outUrl,
    mimeType: 'image/jpeg',
    width: outW,
    height: outH,
  };
}
