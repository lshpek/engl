import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { getAiImageProfileConfig } from '../../utils/imagePrep';
import { loadScanHistoryRaw, saveScanHistoryJson } from '../../storage/uiPrefsStorage';
import { hapticLight, hapticMedium, hapticSelect } from '../../utils/haptics';
import { WEEKLY_FORM_POSES } from '../../constants/formPoses';
import { applyFoodReferenceMatches, saveFoodReferencesFromEntries } from '../../utils/foodReferenceDb';
import { LoggedFoodEntry } from '../../types';
import {
  DEFAULT_FOOD_PROMPT,
  FridgeRecipe,
  analyzeBarcodeOrLabelWithGemini,
  analyzeFoodWithGemini,
  analyzeFridgeWithGemini,
  analyzePhysiqueFormWithGemini,
  analyzeTechniqueVideoWithGemini,
  draftToLoggedEntry,
  humanizeAiError,
  loadGeminiApiKey,
  loadGeminiFoodPrompt,
  loadGeminiModel,
} from '../../utils/geminiNutrition';
import {
  CapturedPhoto,
  ReviewItem,
  ScanHistoryRecord,
  ScannerMode,
  round1,
  toReviewItems,
} from './types';

export function useScannerAnalysis(ctx: any) {
  const {
    visible,
    selectedDate,
    activeProfile,
    targets,
    onAddEntries,
    onSaveProgressPhoto,
    activeMealLabel,
    activePose,
    activeDeviceId,
    setActiveDeviceId,
    activeDeviceIdxRef,
    apiKey,
    apiKeyRef,
    applyWebTorch,
    autoScanLockRef,
    barcodeH,
    barcodeW,
    cameraDevicesRef,
    countdown,
    setCountdown,
    countdownTimerRef,
    customPrompt,
    facingMode,
    setFacingMode,
    flashOn,
    setFlashOn,
    setFlashBurst,
    formSubMode,
    frameH,
    frameW,
    freeCenterYRatio,
    isRecordingTechnique,
    setIsRecordingTechnique,
    isWideDesktop,
    manualBarcodeInput,
    modelId,
    nativeCameraRef,
    pendingPhoto,
    setPendingPhoto,
    playShutterPulse,
    queuedPhotos,
    setQueuedPhotos,
    reviewItems,
    setReviewItems,
    setReviewSummary,
    setReviewFridge,
    setReviewFormAi,
    setReviewTechnique,
    setAddedFridgeIds,
    setFormSavedNotice,
    setShowDetailedFormAi,
    setShowDetailedTechnique,
    setShowManualBarcode,
    setIsAnalyzing,
    setErrorState,
    setRecordedFramesCount,
    setRecordingSec,
    setSelectedPoseId,
    scanAbortRef,
    scannerModeRef,
    selectedMeal,
    showHudToast,
    startWebCamera,
    stopWebCamera,
    techClockRef,
    techFramesRef,
    techIntervalRef,
    techniqueExerciseInput,
    timerSec,
    todayTakenPoseIds,
    userNote,
    setUserNote,
    webStreamRef,
    webVideoRef,
    zoomLevel,
  } = ctx;

  const handleToggleFlash = async () => {
    const next = !flashOn;
    setFlashOn(next);
    if (Platform.OS === 'web' && webStreamRef.current) {
      const hw = await applyWebTorch(webStreamRef.current, next);
      showHudToast(next ? (hw ? 'Вспышка вкл' : 'Подсветка вкл') : 'Вспышка выкл');
    } else {
      showHudToast(next ? 'Вспышка вкл' : 'Вспышка выкл');
    }
  };

  const handleFlipCamera = () => {
    const nextFacing: 'environment' | 'user' = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (Platform.OS === 'web' && cameraDevicesRef.current.length > 1) {
      activeDeviceIdxRef.current = (activeDeviceIdxRef.current + 1) % cameraDevicesRef.current.length;
      setActiveDeviceId(cameraDevicesRef.current[activeDeviceIdxRef.current]);
    } else {
      setActiveDeviceId(null);
    }
    showHudToast(nextFacing === 'user' ? 'Фронтальная камера' : 'Основная камера');
  };

  const appendCompactHistory = async (rec: Omit<ScanHistoryRecord, 'id' | 'timeLabel'>) => {
    try {
      const raw = await loadScanHistoryRaw();
      const prev: ScanHistoryRecord[] = raw ? JSON.parse(raw) : [];
      const now = new Date();
      const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const next = [
        { ...rec, id: `scan_${Date.now()}`, timeLabel },
        ...(Array.isArray(prev) ? prev : []),
      ].slice(0, 12);
      await saveScanHistoryJson(next);
    } catch {}
  };

  const runBarcodeLookup = async (manualCode: string, photo: CapturedPhoto | null) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorState({
        kind: 'offline',
        message: 'Нет подключения к интернету. Проверь сеть и нажми «Повторить» — снимок сохранён.',
      });
      return;
    }
    if (scanAbortRef.current) {
      try { scanAbortRef.current.abort(); } catch {}
    }
    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    scanAbortRef.current = abortCtrl;
    const t0 = Date.now();
    setIsAnalyzing(true);
    setErrorState(null);
    setShowManualBarcode(false);

    try {
      const res = await analyzeBarcodeOrLabelWithGemini({
        apiKey: apiKeyRef.current,
        preferredModel: modelId,
        imageBase64: photo?.base64 || undefined,
        imageMimeType: photo?.mimeType || 'image/jpeg',
        userNote: manualCode || userNote,
        defaultMeal: selectedMeal,
        signal: abortCtrl?.signal,
      });
      const dur = ((Date.now() - t0) / 1000).toFixed(1);
      setReviewItems(toReviewItems(res.items));
      setReviewSummary(res.summary || 'Проверь граммы и подтверди сохранение.');
      void appendCompactHistory({
        mode: 'barcode',
        durationSec: dur,
        title: res.items[0]?.name || 'Штрихкод',
        subtitle: res.items[0] ? `${res.items[0].kcal} ккал` : res.summary,
        modelUsed: res.modelUsed,
      });
    } catch (err: any) {
      const msg = String(err?.message || '');
      const low = msg.toLowerCase();
      if (low.includes('не найден') || low.includes('штрихкод')) {
        setErrorState({ kind: 'barcode_not_found', message: msg });
      } else if (low.includes('failed to fetch') || low.includes('network')) {
        setErrorState({
          kind: 'offline',
          message: 'Нет связи с сервером. Проверь интернет и нажми «Повторить» — снимок не потерян.',
        });
      } else {
        setErrorState({ kind: 'ai', message: humanizeAiError(msg) });
      }
    } finally {
      if (scanAbortRef.current === abortCtrl) scanAbortRef.current = null;
      setIsAnalyzing(false);
    }
  };

  const runAnalysisOnPendingPhoto = async (overrideMode?: ScannerMode, overridePhotos?: CapturedPhoto[]) => {
    const mode = overrideMode || scannerModeRef.current;
    const isMulti = mode !== 'barcode' && !(mode === 'form' && formSubMode === 'video');
    const allPhotos: CapturedPhoto[] = overridePhotos
      ? overridePhotos
      : isMulti
      ? [...queuedPhotos, ...(pendingPhoto ? [pendingPhoto] : [])].slice(0, 10)
      : (pendingPhoto ? [pendingPhoto] : []);
    const photo = allPhotos[0];
    if (!photo) return;
    const extraImages = allPhotos.slice(1).map((p) => ({ base64: p.base64, mimeType: p.mimeType }));

    // Mode "Форма" -> submode "Отчёт": local save ONLY with selected pose + auto-advance!
    if (mode === 'form' && formSubMode === 'report') {
      if (onSaveProgressPhoto) {
        allPhotos.forEach((pItem, idx) => {
          onSaveProgressPhoto(
            pItem.uri,
            userNote.trim() || (allPhotos.length > 1 ? `${activePose.label} (${idx + 1}/${allPhotos.length})` : activePose.label),
            activePose.id,
            activePose.label
          );
        });
      }
      setFormSavedNotice(true);
      showHudToast(`Сохранено: ${activePose.shortLabel}`);
      setTimeout(() => {
        setPendingPhoto(null);
        setFormSavedNotice(false);
        setUserNote('');
        const nextPose = WEEKLY_FORM_POSES.find(
          (p) => p.id !== activePose.id && !todayTakenPoseIds.has(p.id)
        );
        if (nextPose) setSelectedPoseId(nextPose.id);
      }, 750);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorState({
        kind: 'offline',
        message: 'Нет интернета — снимок сохранён.',
      });
      return;
    }

    if (mode === 'barcode') {
      await runBarcodeLookup(manualBarcodeInput.trim(), photo);
      return;
    }

    if (scanAbortRef.current) {
      try { scanAbortRef.current.abort(); } catch {}
    }
    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    scanAbortRef.current = abortCtrl;
    const t0 = Date.now();
    setIsAnalyzing(true);
    setErrorState(null);

    try {
      if (mode === 'form') {
        const poseNote = userNote.trim()
          ? `Поза: ${activePose.label}. ${userNote.trim()}`
          : `Поза: ${activePose.label}`;
        const formRes = await analyzePhysiqueFormWithGemini({
          apiKey: apiKeyRef.current,
          preferredModel: modelId,
          imageBase64: photo.base64,
          imageMimeType: photo.mimeType,
          extraImages,
          userNote: poseNote,
          signal: abortCtrl?.signal,
          profile: {
            weight: activeProfile.weight,
            height: activeProfile.height,
            goal: activeProfile.goal,
          },
        });
        setReviewFormAi(formRes);
        return;
      }
      if (mode === 'fridge') {
        const dayEntries = (activeProfile.foodLogs || []).filter((e: any) => String(e.date || '').slice(0, 10) === selectedDate);
        const eaten = dayEntries.reduce(
          (acc: any, e: any) => ({
            kcal: acc.kcal + (e.kcal || 0),
            protein: acc.protein + (e.protein || 0),
            fats: acc.fats + (e.fats || 0),
            carbs: acc.carbs + (e.carbs || 0),
          }),
          { kcal: 0, protein: 0, fats: 0, carbs: 0 }
        );
        const res = await analyzeFridgeWithGemini({
          apiKey: apiKeyRef.current,
          preferredModel: modelId,
          imageBase64: photo.base64,
          imageMimeType: photo.mimeType,
          extraImages,
          userNote,
          remaining: {
            kcal: Math.max(250, targets.kcal - eaten.kcal),
            protein: Math.max(20, targets.protein - eaten.protein),
            fats: Math.max(10, targets.fats - eaten.fats),
            carbs: Math.max(25, targets.carbs - eaten.carbs),
          },
          signal: abortCtrl?.signal,
        });
        setReviewFridge(res);
        setAddedFridgeIds({});
        void appendCompactHistory({
          mode: 'fridge',
          durationSec: ((Date.now() - t0) / 1000).toFixed(1),
          title: `Холодильник (${res.recipes.length} рец.)`,
          subtitle: res.detectedProducts.slice(0, 3).join(', '),
          modelUsed: res.modelUsed,
        });
      } else {
        const res = await analyzeFoodWithGemini({
          apiKey: apiKeyRef.current,
          preferredModel: modelId,
          systemPrompt: customPrompt,
          userNote,
          imageBase64: photo.base64,
          imageMimeType: photo.mimeType,
          extraImages,
          defaultMeal: selectedMeal,
          signal: abortCtrl?.signal,
        });
        const matchedItems = await applyFoodReferenceMatches(res.items, activeProfile.customFoods || []);
        setReviewItems(toReviewItems(matchedItems));
        setReviewSummary(res.summary || 'Проверь граммы и подтверди добавление в дневник.');
        const totK = Math.round(res.items.reduce((s, x) => s + x.kcal, 0));
        void appendCompactHistory({
          mode: 'food',
          durationSec: ((Date.now() - t0) / 1000).toFixed(1),
          title: res.items.map((x) => x.name).slice(0, 2).join(' + '),
          subtitle: `~${totK} ккал`,
          modelUsed: res.modelUsed,
        });
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      const low = msg.toLowerCase();
      if (low.includes('failed to fetch') || low.includes('network')) {
        setErrorState({
          kind: 'offline',
          message: 'Нет связи с сервером. Проверь интернет и нажми «Повторить» — снимок сохранён.',
        });
      } else {
        setErrorState({ kind: 'ai', message: humanizeAiError(msg) });
      }
    } finally {
      if (scanAbortRef.current === abortCtrl) scanAbortRef.current = null;
      setIsAnalyzing(false);
    }
  };

  const captureWebFrameNow = async () => {
    const video = webVideoRef.current;
    if (!video || !webStreamRef.current || !video.videoWidth || typeof document === 'undefined') {
      void startWebCamera(facingMode, activeDeviceId);
      setErrorState({
        kind: 'camera',
        message: 'Камера ещё не готова. Разреши доступ или выбери фото из галереи.',
      });
      return;
    }
    try {
      if (flashOn) {
        setFlashBurst(true);
        await new Promise((r) => setTimeout(r, 45));
      }
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const cw = video.clientWidth || vw;
      const ch = video.clientHeight || vh;

      // Exact WYSIWYG crop matching visible screen area + zoomLevel
      const videoAspect = vw / vh;
      const viewAspect = cw / Math.max(1, ch);
      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;
      if (zoomLevel >= 1) {
        if (videoAspect > viewAspect) {
          sw = Math.round(vh * viewAspect);
          sx = Math.round((vw - sw) / 2);
        } else if (videoAspect < viewAspect) {
          sh = Math.round(vw / viewAspect);
          sy = Math.round((vh - sh) / 2);
        }
        if (zoomLevel > 1) {
          const zSw = Math.max(64, Math.round(sw / zoomLevel));
          const zSh = Math.max(64, Math.round(sh / zoomLevel));
          sx = Math.max(0, Math.round(sx + (sw - zSw) / 2));
          sy = Math.max(0, Math.round(sy + (sh - zSh) / 2));
          sw = Math.min(vw - sx, zSw);
          sh = Math.min(vh - sy, zSh);
        }
      }

      // Full frame for food, fridge & form; strip crop only for barcode
      if (scannerModeRef.current === 'barcode') {
        const wRatio = Math.min(1, barcodeW / Math.max(1, frameW));
        const hRatio = Math.min(1, barcodeH / Math.max(1, frameH));
        const cropW = Math.max(120, Math.round(sw * wRatio));
        const cropH = Math.max(72, Math.round(sh * hRatio));
        const cx = sx + sw / 2;
        const cy = sy + sh * freeCenterYRatio;
        sx = Math.max(0, Math.min(vw - cropW, Math.round(cx - cropW / 2)));
        sy = Math.max(0, Math.min(vh - cropH, Math.round(cy - cropH / 2)));
        sw = Math.min(vw - sx, cropW);
        sh = Math.min(vh - sy, cropH);
      }

      const imgCfg = getAiImageProfileConfig(scannerModeRef.current === 'barcode' ? 'label' : 'food');
      const maxDim = imgCfg.maxLongEdge;
      let outW = sw;
      let outH = sh;
      if (outW > maxDim || outH > maxDim) {
        const sc = maxDim / Math.max(outW, outH);
        outW = Math.max(1, Math.round(outW * sc));
        outH = Math.max(1, Math.round(outH * sc));
      }
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      // Keep natural non-mirrored orientation for front & back captures
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      if (flashOn) setTimeout(() => setFlashBurst(false), 90);
      const dataUrl = canvas.toDataURL('image/jpeg', imgCfg.quality);
      const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      stopWebCamera();
      setErrorState(null);
      setPendingPhoto({ uri: dataUrl, base64: b64, mimeType: 'image/jpeg' });
    } catch {
      setFlashBurst(false);
      setErrorState({
        kind: 'camera',
        message: 'Не удалось получить кадр с камеры. Попробуй ещё раз или выбери фото из галереи.',
      });
    }
  };

  const pickGalleryWeb = () => {
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const img = new (window as any).Image();
        img.onload = () => {
          try {
            const imgCfg = getAiImageProfileConfig(scannerModeRef.current === 'barcode' ? 'label' : 'food');
            const maxDim = imgCfg.maxLongEdge;
            let w = img.width || maxDim;
            let h = img.height || maxDim;
            if (w > maxDim || h > maxDim) {
              const sc = maxDim / Math.max(w, h);
              w = Math.max(1, Math.round(w * sc));
              h = Math.max(1, Math.round(h * sc));
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, w, h);
              const compressed = canvas.toDataURL('image/jpeg', imgCfg.quality);
              const b64 = compressed.slice(compressed.indexOf(',') + 1);
              stopWebCamera();
              setErrorState(null);
              setPendingPhoto({ uri: compressed, base64: b64, mimeType: 'image/jpeg' });
            }
          } catch {}
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const runTechniqueAnalysis = async (payload: {
    frames?: Array<{ base64: string; mimeType?: string }>;
    videoBase64?: string;
    videoMimeType?: string;
    previewUri?: string;
  }) => {
    const abortCtrl = new AbortController();
    scanAbortRef.current = abortCtrl;
    setErrorState(null);
    setReviewTechnique(null);
    setShowDetailedTechnique(false);
    setPendingPhoto({
      uri: payload.previewUri || '',
      base64: payload.frames?.[0]?.base64 || '',
      mimeType: 'image/jpeg',
    });
    setIsAnalyzing(true);
    try {
      const [apiKey, preferredModel] = await Promise.all([loadGeminiApiKey(), loadGeminiModel()]);
      const res = await analyzeTechniqueVideoWithGemini({
        apiKey,
        preferredModel,
        exerciseHint: techniqueExerciseInput.trim() || userNote.trim() || undefined,
        frames: payload.frames,
        videoBase64: payload.videoBase64,
        videoMimeType: payload.videoMimeType,
        signal: abortCtrl.signal,
      });
      setReviewTechnique(res);
    } catch (err: any) {
      if (!abortCtrl.signal.aborted) {
        setErrorState({ kind: 'ai', message: humanizeAiError(err?.message || 'Не удалось разобрать технику') });
      }
      setPendingPhoto(null);
    } finally {
      if (scanAbortRef.current === abortCtrl) scanAbortRef.current = null;
      setIsAnalyzing(false);
    }
  };

  const captureSingleQuietFrame = async (): Promise<{ base64: string; mimeType: string; uri: string } | null> => {
    try {
      if (Platform.OS === 'web') {
        const video = webVideoRef.current as HTMLVideoElement | null;
        if (!video || !video.videoWidth) return null;
        const techCfg = getAiImageProfileConfig('technique');
        const maxDim = techCfg.maxLongEdge;
        let w = video.videoWidth;
        let h = video.videoHeight;
        if (w > maxDim || h > maxDim) {
          const sc = maxDim / Math.max(w, h);
          w = Math.max(1, Math.round(w * sc));
          h = Math.max(1, Math.round(h * sc));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(video, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', techCfg.quality);
        return { uri: dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' };
      }
      const pic = await nativeCameraRef.current?.takePicture();
      if (!pic) return null;
      let b64 = pic.base64 || '';
      if (!b64 && pic.uri) {
        b64 = await FileSystem.readAsStringAsync(pic.uri, { encoding: FileSystem.EncodingType.Base64 });
      }
      if (!b64) return null;
      return { uri: pic.uri, base64: b64, mimeType: pic.mimeType || 'image/jpeg' };
    } catch {
      return null;
    }
  };

  const stopAndAnalyzeTechniqueRecording = () => {
    if (techIntervalRef.current) { clearInterval(techIntervalRef.current); techIntervalRef.current = null; }
    if (techClockRef.current) { clearInterval(techClockRef.current); techClockRef.current = null; }
    setIsRecordingTechnique(false);
    const frames = [...techFramesRef.current];
    techFramesRef.current = [];
    setRecordedFramesCount(0);
    setRecordingSec(0);
    if (frames.length < 2) {
      showHudToast('Нужно минимум 2 кадра — запиши хотя бы 3–4 сек подхода');
      return;
    }
    if (Platform.OS === 'web') stopWebCamera();
    void runTechniqueAnalysis({ frames, previewUri: frames[0]?.uri });
  };

  const startTechniqueRecording = () => {
    if (isRecordingTechnique) {
      stopAndAnalyzeTechniqueRecording();
      return;
    }
    setErrorState(null);
    techFramesRef.current = [];
    setRecordedFramesCount(0);
    setRecordingSec(0);
    setIsRecordingTechnique(true);
    showHudToast('Запись подхода: 6 ключевых кадров (можно остановить раньше)');

    let busyFrame = false;
    const grab = async () => {
      if (busyFrame) return;
      busyFrame = true;
      const fr = await captureSingleQuietFrame();
      busyFrame = false;
      if (fr) {
        techFramesRef.current.push(fr);
        setRecordedFramesCount(techFramesRef.current.length);
        if (techFramesRef.current.length >= 6) {
          stopAndAnalyzeTechniqueRecording();
        }
      }
    };

    void grab();
    techIntervalRef.current = setInterval(() => { void grab(); }, 2200);
    techClockRef.current = setInterval(() => { setRecordingSec((s: number) => s + 1); }, 1000);
  };

  const pickVideoWeb = () => {
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const vid = document.createElement('video');
      vid.src = url;
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'auto';
      vid.onloadedmetadata = async () => {
        try {
          const dur = Math.max(0.5, vid.duration || 4);
          const ratios = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];
          const extracted: Array<{ base64: string; mimeType: string; uri: string }> = [];
          const techCfg = getAiImageProfileConfig('technique');
          const maxDim = techCfg.maxLongEdge;
          let w = vid.videoWidth || maxDim;
          let h = vid.videoHeight || maxDim;
          if (w > maxDim || h > maxDim) {
            const sc = maxDim / Math.max(w, h);
            w = Math.max(1, Math.round(w * sc));
            h = Math.max(1, Math.round(h * sc));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          for (const r of ratios) {
            await new Promise<void>((resolve) => {
              vid.onseeked = () => resolve();
              vid.currentTime = Math.min(dur - 0.05, Math.max(0.05, dur * r));
            });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, w, h);
              const dataUrl = canvas.toDataURL('image/jpeg', techCfg.quality);
              extracted.push({ uri: dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' });
            }
          }
          URL.revokeObjectURL(url);
          if (extracted.length > 0) {
            stopWebCamera();
            void runTechniqueAnalysis({ frames: extracted, previewUri: extracted[0].uri });
          }
        } catch {
          URL.revokeObjectURL(url);
          setErrorState({ kind: 'camera', message: 'Нужно видео MP4 до 20 сек.' });
        }
      };
    };
    input.click();
  };

  const handlePickVideoGallery = async () => {
    setErrorState(null);
    if (Platform.OS === 'web') {
      pickVideoWeb();
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorState({ kind: 'camera', message: 'Нет доступа к галерее. Разреши доступ в настройках телефона.' });
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: (ImagePicker as any).MediaType?.Videos ? ['videos'] : (ImagePicker as any).MediaTypeOptions?.Videos,
        videoMaxDuration: 30,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        const asset = res.assets[0];
        const info: any = await FileSystem.getInfoAsync(asset.uri);
        if (info?.size && info.size > 8 * 1024 * 1024) {
          setErrorState({
            kind: 'ai',
            message: 'Видео тяжелее 8 МБ (риск нехватки памяти на телефоне). Обрежь до 10–15 сек или запиши подход прямо здесь — 6 кадров занимают <1 МБ.',
          });
          return;
        }
        const b64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
        void runTechniqueAnalysis({
          videoBase64: b64,
          videoMimeType: asset.mimeType || 'video/mp4',
          previewUri: '',
        });
      }
    } catch (err: any) {
      setErrorState({ kind: 'camera', message: humanizeAiError(err?.message || 'Не удалось загрузить видео') });
    }
  };

  const executeShutter = async () => {
    if (scannerModeRef.current === 'form' && formSubMode === 'video') {
      startTechniqueRecording();
      return;
    }
    playShutterPulse();
    setErrorState(null);
    if (Platform.OS === 'web') {
      await captureWebFrameNow();
      return;
    }
    try {
      const pic = await nativeCameraRef.current?.takePicture();
      if (!pic) {
        setErrorState({
          kind: 'camera',
          message: 'Камера не готова. Разреши доступ к камере или выбери фото из галереи.',
        });
        return;
      }
      let b64 = pic.base64 || '';
      if (!b64 && pic.uri) {
        b64 = await FileSystem.readAsStringAsync(pic.uri, { encoding: FileSystem.EncodingType.Base64 });
      }
      setErrorState(null);
      setPendingPhoto({ uri: pic.uri, base64: b64, mimeType: pic.mimeType || 'image/jpeg' });
    } catch (err: any) {
      setErrorState({ kind: 'camera', message: humanizeAiError(err?.message || '') });
    }
  };

  const handleShutterPress = () => {
    if (countdown > 0) {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      setCountdown(0);
      return;
    }
    if (timerSec > 0) {
      let rem = timerSec;
      setCountdown(rem);
      countdownTimerRef.current = setInterval(() => {
        rem -= 1;
        if (rem <= 0) {
          clearInterval(countdownTimerRef.current);
          setCountdown(0);
          void executeShutter();
        } else {
          setCountdown(rem);
        }
      }, 1000);
      return;
    }
    void executeShutter();
  };

  const handleGalleryPress = async () => {
    if (scannerModeRef.current === 'form' && formSubMode === 'video') {
      await handlePickVideoGallery();
      return;
    }
    setErrorState(null);
    if (Platform.OS === 'web') {
      pickGalleryWeb();
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorState({ kind: 'camera', message: 'Нет доступа к галерее. Разреши доступ в настройках телефона.' });
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: (ImagePicker as any).MediaType?.Images ? ['images'] : (ImagePicker as any).MediaTypeOptions?.Images,
        quality: 0.82,
        base64: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        let b64 = asset.base64 || '';
        if (!b64 && asset.uri) {
          b64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
        }
        setPendingPhoto({ uri: asset.uri, base64: b64, mimeType: asset.mimeType || 'image/jpeg' });
      }
    } catch (err: any) {
      setErrorState({ kind: 'camera', message: humanizeAiError(err?.message || '') });
    }
  };

  // Proportional gram editing on the review screen
  const handleEditReviewGrams = (id: string, rawVal: string) => {
    const cleaned = rawVal.replace(',', '.');
    const num = Number(cleaned);
    const grams = Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
    setReviewItems((prev: ReviewItem[] | null) =>
      prev
        ? prev.map((it: ReviewItem) => {
            if (it.id !== id) return it;
            const ratio = grams / Math.max(1, it.baseGrams);
            return {
              ...it,
              grams,
              kcal: Math.round(it.baseKcal * ratio),
              protein: round1(it.baseProtein * ratio),
              fats: round1(it.baseFats * ratio),
              carbs: round1(it.baseCarbs * ratio),
            };
          })
        : null
    );
  };

  const handleToggleReviewItem = (id: string) => {
    setReviewItems((prev: ReviewItem[] | null) =>
      prev ? prev.map((it: ReviewItem) => (it.id === id ? { ...it, selected: !it.selected } : it)) : null
    );
  };

  const handleConfirmSaveReview = () => {
    if (!reviewItems) return;
    const chosen = reviewItems.filter((i: ReviewItem) => i.selected && i.grams > 0);
    if (!chosen.length) return;
    const entries = chosen.map((d: ReviewItem) => draftToLoggedEntry({ ...d, meal: selectedMeal }, selectedDate));
    onAddEntries(entries, true);
    void saveFoodReferencesFromEntries(entries);
    showHudToast(`Сохранено в «${activeMealLabel}»: ${entries.length} поз. (эталон обновлён)`);
    setReviewItems(null);
    setReviewSummary('');
    setPendingPhoto(null);
    setUserNote('');
  };

  const handleAddFridgeRecipe = (r: FridgeRecipe) => {
    onAddEntries(
      [
        {
          id: `food_fr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          date: selectedDate,
          name: r.title,
          grams: r.grams,
          kcal: r.kcal,
          protein: r.protein,
          fats: r.fats,
          carbs: r.carbs,
          meal: selectedMeal,
        },
      ],
      false
    );
    setAddedFridgeIds((p: Record<string, boolean>) => ({ ...p, [r.id]: true }));
  };

  const resetToCamera = () => {
    setPendingPhoto(null);
    setQueuedPhotos([]);
    setReviewItems(null);
    setReviewFridge(null);
    setReviewFormAi(null);
    setShowDetailedFormAi(false);
    setReviewTechnique(null);
    setShowDetailedTechnique(false);
    if (techIntervalRef.current) { clearInterval(techIntervalRef.current); techIntervalRef.current = null; }
    if (techClockRef.current) { clearInterval(techClockRef.current); techClockRef.current = null; }
    setIsRecordingTechnique(false);
    setRecordedFramesCount(0);
    setRecordingSec(0);
    techFramesRef.current = [];
    setReviewSummary('');
    setErrorState(null);
    setFormSavedNotice(false);
    autoScanLockRef.current = false;
  };

  const containerStyle = isWideDesktop
    ? {
        width: frameW,
        height: frameH,
        borderRadius: 28,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.14)',
        overflow: 'hidden' as const,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.55,
        shadowRadius: 28,
        elevation: 18,
      }
    : { width: '100%' as const, height: '100%' as const };


  return {
    handleToggleFlash,
    handleFlipCamera,
    appendCompactHistory,
    resetToCamera,
    captureWebFrameNow,
    executeShutter,
    pickGalleryWeb,
    pickVideoWeb,
    captureSingleQuietFrame,
    startTechniqueRecording,
    stopAndAnalyzeTechniqueRecording,
    runTechniqueAnalysis,
    handlePickVideoGallery,
    handleShutterPress,
    handleGalleryPress,
    runBarcodeLookup,
    runAnalysisOnPendingPhoto,
    handleEditReviewGrams,
    handleToggleReviewItem,
    handleConfirmSaveReview,
    handleAddFridgeRecipe,
    containerStyle,
  };
}
