import { MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { CapturedPhoto } from './types';
import {
  analyzeBarcodeVisualSignature,
  BarcodeRoiRect,
  decodeEan13FromRgba,
  BarcodeScanState,
  computeWebVideoRoiCrop,
  createBarcodeStabilizer,
  isNativeBarcodeInsideRoi,
  NativeBarcodePayload,
} from './barcodeAutoCapture';
import { hapticLight, hapticSuccess } from '../../utils/haptics';

interface UseSmartBarcodeScannerParams {
  visible: boolean;
  scannerMode: string;
  webCamReady: boolean;
  pendingPhoto: CapturedPhoto | null;
  isAnalyzing: boolean;
  showManualBarcode: boolean;
  hasReview: boolean;
  hasError: boolean;
  frameW: number;
  frameH: number;
  topHudH: number;
  freeH: number;
  barcodeW: number;
  barcodeH: number;
  zoomLevel: number;
  autoScanLockRef: MutableRefObject<boolean>;
  webVideoRef: MutableRefObject<any>;
  showHudToast: (msg: string) => void;
  runBarcodeLookup: (manualCode: string, photo: CapturedPhoto | null) => Promise<void> | void;
}

export function useSmartBarcodeScanner({
  visible,
  scannerMode,
  webCamReady,
  pendingPhoto,
  isAnalyzing,
  showManualBarcode,
  hasReview,
  hasError,
  frameW,
  frameH,
  topHudH,
  freeH,
  barcodeW,
  barcodeH,
  zoomLevel,
  autoScanLockRef,
  webVideoRef,
  showHudToast,
  runBarcodeLookup,
}: UseSmartBarcodeScannerParams) {
  const [barcodeScanState, setBarcodeScanState] = useState<BarcodeScanState>('searching');
  const stabilizerRef = useRef(createBarcodeStabilizer(2, 950));
  const lockFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetStateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoCaptureTsRef = useRef<number>(0);

  const roi: BarcodeRoiRect = useMemo(() => {
    const cutX = Math.round((frameW - barcodeW) / 2);
    const cutY = Math.max(topHudH + 14, Math.round(topHudH + (freeH - barcodeH) / 2));
    return { x: cutX, y: cutY, width: barcodeW, height: barcodeH, frameW, frameH };
  }, [frameW, frameH, topHudH, freeH, barcodeW, barcodeH]);

  const clearTimers = useCallback(() => {
    if (lockFlashTimerRef.current) {
      clearTimeout(lockFlashTimerRef.current);
      lockFlashTimerRef.current = null;
    }
    if (resetStateTimerRef.current) {
      clearTimeout(resetStateTimerRef.current);
      resetStateTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!visible || scannerMode !== 'barcode' || pendingPhoto || isAnalyzing || showManualBarcode || hasReview || hasError) {
      stabilizerRef.current.reset();
      setBarcodeScanState('searching');
      clearTimers();
    } else {
      autoScanLockRef.current = false;
    }
    return clearTimers;
  }, [visible, scannerMode, pendingPhoto, isAnalyzing, showManualBarcode, hasReview, hasError, autoScanLockRef, clearTimers]);

  const triggerLockedCode = useCallback(
    (digits: string) => {
      autoScanLockRef.current = true;
      lastAutoCaptureTsRef.current = Date.now();
      stabilizerRef.current.reset();
      setBarcodeScanState('locked');
      hapticSuccess();
      showHudToast(`Штрихкод ${digits} найден`);
      clearTimers();
      lockFlashTimerRef.current = setTimeout(() => {
        void runBarcodeLookup(digits, null);
      }, 170);
    },
    [autoScanLockRef, showHudToast, runBarcodeLookup, clearTimers]
  );

  const handleNativeBarcodeScanned = useCallback(
    (payload: NativeBarcodePayload) => {
      if (autoScanLockRef.current || isAnalyzing || showManualBarcode || hasReview || hasError) return;
      if (Date.now() - lastAutoCaptureTsRef.current < 1600) return;
      if (!isNativeBarcodeInsideRoi(payload, roi)) return;

      const res = stabilizerRef.current.feed(payload.raw);
      if (res.state === 'locked' && res.code) {
        triggerLockedCode(res.code);
        return;
      }
      if (res.state === 'locking') {
        setBarcodeScanState('locking');
        if (resetStateTimerRef.current) clearTimeout(resetStateTimerRef.current);
        resetStateTimerRef.current = setTimeout(() => {
          setBarcodeScanState((prev) => (prev === 'locking' ? 'searching' : prev));
        }, 750);
      }
    },
    [autoScanLockRef, isAnalyzing, showManualBarcode, hasReview, hasError, roi, triggerLockedCode]
  );

  // Automatic Web ROI Barcode Scanning:
  // 1) Native BarcodeDetector on exact yellow-frame ROI crop (when supported)
  // 2) Smart visual barcode-signature + steadiness auto-capture fallback (Windows Brave/Chrome)
  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      !visible ||
      scannerMode !== 'barcode' ||
      !webCamReady ||
      pendingPhoto ||
      isAnalyzing ||
      showManualBarcode ||
      hasReview ||
      hasError
    ) {
      return;
    }

    autoScanLockRef.current = false;
    stabilizerRef.current.reset();

    const BD = typeof window !== 'undefined' ? (window as any).BarcodeDetector : null;
    let detector: any = null;
    if (BD) {
      try {
        detector = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      } catch {
        detector = null;
      }
    }

    const roiCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    const captureCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (!roiCanvas || !captureCanvas) return;

    let prevLuma: Uint8Array | null = null;
    let visualHits = 0;
    let busy = false;

    const interval = setInterval(async () => {
      if (busy || autoScanLockRef.current) return;
      const video = webVideoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) return;
      if (Date.now() - lastAutoCaptureTsRef.current < 3200) return;

      busy = true;
      try {
        const crop = computeWebVideoRoiCrop(video.videoWidth, video.videoHeight, roi, zoomLevel, 0.06);

        if (detector) {
          roiCanvas.width = Math.min(640, crop.sw);
          roiCanvas.height = Math.max(80, Math.round((crop.sh / crop.sw) * roiCanvas.width));
          const ctx = roiCanvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, roiCanvas.width, roiCanvas.height);

          const codes = await detector.detect(roiCanvas);
          const first = Array.isArray(codes)
            ? codes.find((c: any) => String(c?.rawValue || '').replace(/\D/g, '').length >= 8)
            : null;
          if (first) {
            const digits = String(first.rawValue).replace(/\D/g, '');
            const res = stabilizerRef.current.feed(digits);
            if (res.state === 'locked' && res.code) {
              triggerLockedCode(res.code);
            } else if (res.state === 'locking') {
              setBarcodeScanState('locking');
            }
          } else {
            setBarcodeScanState((prev) => (prev === 'locking' ? 'searching' : prev));
          }
        } else {
          // 1) Pure-JS offline EAN-13 decode on crisp 480x120 ROI crop
          roiCanvas.width = 480;
          roiCanvas.height = 120;
          const ctx = roiCanvas.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D | null;
          if (!ctx) return;
          ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, 480, 120);
          const img = ctx.getImageData(0, 0, 480, 120);
          const directEan = decodeEan13FromRgba(img.data, 480, 120);
          if (directEan) {
            const res = stabilizerRef.current.feed(directEan);
            if (res.state === 'locked' && res.code) {
              triggerLockedCode(res.code);
              return;
            }
            if (res.state === 'locking') {
              setBarcodeScanState('locking');
              return;
            }
          }

          // 2) Adaptive visual 1D barcode signature detector (handles laptop webcams / soft focus)
          const sig = analyzeBarcodeVisualSignature(img.data, 480, 120, prevLuma);
          prevLuma = sig.lumaSample;

          if (sig.looksLikeBarcode) {
            visualHits = sig.isSteady ? visualHits + 1 : Math.max(1, visualHits);
            if (visualHits >= 2) {
              autoScanLockRef.current = true;
              lastAutoCaptureTsRef.current = Date.now();
              visualHits = 0;
              setBarcodeScanState('locked');
              hapticLight();
              showHudToast('Штрихкод в рамке — считываю…');

              // High-res padded ROI crop for crisp OCR/AI barcode decode
              const hiCrop = computeWebVideoRoiCrop(video.videoWidth, video.videoHeight, roi, zoomLevel, 0.14);
              const targetW = Math.min(960, Math.max(480, hiCrop.sw));
              const targetH = Math.max(180, Math.round((hiCrop.sh / hiCrop.sw) * targetW));
              captureCanvas.width = targetW;
              captureCanvas.height = targetH;
              const capCtx = captureCanvas.getContext('2d');
              if (capCtx) {
                capCtx.drawImage(video, hiCrop.sx, hiCrop.sy, hiCrop.sw, hiCrop.sh, 0, 0, targetW, targetH);
                const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.92);
                const base64 = dataUrl.split(',')[1] || '';
                if (base64.length > 200) {
                  const photo: CapturedPhoto = { uri: dataUrl, base64, mimeType: 'image/jpeg' };
                  clearTimers();
                  lockFlashTimerRef.current = setTimeout(() => {
                    void runBarcodeLookup('', photo);
                  }, 160);
                } else {
                  autoScanLockRef.current = false;
                  setBarcodeScanState('searching');
                }
              }
            } else {
              setBarcodeScanState('locking');
            }
          } else {
            visualHits = 0;
            setBarcodeScanState((prev) => (prev === 'locking' ? 'searching' : prev));
          }
        }
      } catch {
        // Ignore transient video frame read errors
      } finally {
        busy = false;
      }
    }, 340);

    return () => clearInterval(interval);
  }, [
    visible,
    scannerMode,
    webCamReady,
    pendingPhoto,
    isAnalyzing,
    showManualBarcode,
    hasReview,
    hasError,
    roi,
    zoomLevel,
    autoScanLockRef,
    webVideoRef,
    triggerLockedCode,
    showHudToast,
    runBarcodeLookup,
    clearTimers,
  ]);

  return {
    barcodeScanState,
    handleNativeBarcodeScanned,
  };
}
