import { getAiImageProfileConfig } from '../utils/imagePrep';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { loadScanHistoryRaw, saveScanHistoryJson } from '../storage/uiPrefsStorage';
import { FridgeRecipesSheet } from './scanner/FridgeRecipesSheet';
import { TechniqueResultSheet } from './scanner/TechniqueResultSheet';
import { useCameraLaunchAnim } from './scanner/useCameraLaunchAnim';
import { CameraDotsLoader } from './scanner/CameraDotsLoader';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Package,
  Plus,
  RotateCcw,
  ScanBarcode,
  SlidersHorizontal,

  UserCheck,
  Utensils,
  Video,
  X,
  Zap,
} from 'lucide-react-native';
import { BarcodeViewfinderOverlay } from './BarcodeViewfinderOverlay';
import { COLORS, FONTS, getIconCircleStyle, getSelectedContour, getSheetContour, useReduceMotion, useThemeStyles } from '../constants/theme';
import { AiOrbBadge } from './AiOrbBadge';
import { hapticLight, hapticMedium, hapticSelect } from '../utils/haptics';
import { WEEKLY_FORM_POSES } from '../constants/formPoses';
import { NativeCameraView, NativeCameraHandle } from './NativeCameraView';
import FormForecastModal from './FormForecastModal';
import { applyFoodReferenceMatches, saveFoodReferencesFromEntries } from '../utils/foodReferenceDb';
import { LoggedFoodEntry, MealType, UserProfile } from '../types';
import {
  DEFAULT_FOOD_PROMPT,
  FormCheckResult,
  FridgeAnalysisResult,
  TechniqueVideoResult,
  FridgeRecipe,
  GeminiModelId,
  ParsedFoodDraft,
  analyzeBarcodeOrLabelWithGemini,
  analyzeFoodWithGemini,
  analyzeFridgeWithGemini,
  analyzePhysiqueFormWithGemini,
  analyzeTechniqueVideoWithGemini,
  draftToLoggedEntry,
  humanizeAiError,
  inferMealByTime,
  loadGeminiApiKey,
  loadGeminiFoodPrompt,
  loadGeminiModel,
} from '../utils/geminiNutrition';

import {
  ScannerMode, TimerSeconds, FullScreenScannerModalProps, CapturedPhoto,
  ReviewItem, ScanHistoryRecord, OfflineQueuedScan, MARBLE_BG, MARBLE_CARD,
  MARBLE_TEXT, SCAN_HISTORY_STORAGE_KEY, MEAL_OPTIONS, SCANNER_MODES,
  HUMAN_STAGES_BY_MODE, OFFLINE_SCAN_QUEUE_KEY, round1, toReviewItems,
} from './scanner/types';
import { createScannerStyles } from './scanner/styles';
import { useScannerAnalysis } from './scanner/useScannerAnalysis';
import { useSmartBarcodeScanner } from './scanner/useSmartBarcodeScanner';
import { ScannerTopAndOverlays } from './scanner/ScannerTopAndOverlays';
import { ScannerBottomDock } from './scanner/ScannerBottomDock';
import { ScannerReviewSheets } from './scanner/ScannerReviewSheets';
export const FullScreenScannerModal: React.FC<FullScreenScannerModalProps> = ({
  visible,
  selectedDate,
  activeProfile,
  targets,
  onClose,
  onAddEntries,
  onSaveProgressPhoto,
}) => {
  const styles = useThemeStyles(createScannerStyles);
  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const isWideDesktop = Platform.OS === 'web' && width > 500;
  const frameH = isWideDesktop ? Math.min(height - 24, 884) : height;
  const frameW = isWideDesktop
    ? Math.max(380, Math.min(430, Math.round((frameH * 9) / 16)))
    : width;
  const androidStatusH = Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 0;
  const topHudH = Platform.OS === 'ios' ? 100 : androidStatusH + 64;
  const bottomDockH = Platform.OS === 'ios' ? 174 : 158;
  const freeH = Math.max(170, frameH - topHudH - bottomDockH);
  const foodSqSize = Math.round(Math.min(frameW, freeH) * 0.8);
  const barcodeW = Math.round(Math.min(frameW * 0.84, 420));
  const barcodeH = Math.round(Math.max(100, Math.min(freeH * 0.34, 138)));
  const freeCenterYRatio = (topHudH + freeH / 2) / Math.max(1, frameH);

  // Core scanner state
  const [scannerMode, setScannerMode] = useState<ScannerMode>('food');
  const [selectedPoseId, setSelectedPoseId] = useState<string>(WEEKLY_FORM_POSES[0].id);
  const [showPosePicker, setShowPosePicker] = useState(false);
  const [selectedPastPhotoId, setSelectedPastPhotoId] = useState<string | null>(null);
  const [topHudBottom, setTopHudBottom] = useState<number>(0);
  const [selectedMeal, setSelectedMeal] = useState<MealType>(inferMealByTime());
  const [showMealPicker, setShowMealPicker] = useState(false);
  const [showGrid, setShowGrid] = useState(false);

  // Settings & AI credentials
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState<GeminiModelId>('auto');
  const [customPrompt, setCustomPrompt] = useState(DEFAULT_FOOD_PROMPT);

  // Camera hardware & compact tools menu (Timer + Zoom + Note + Ghost)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [flashOn, setFlashOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [flashBurst, setFlashBurst] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [smoothPresetAnim, setSmoothPresetAnim] = useState(false);
  const [timerSec, setTimerSec] = useState<TimerSeconds>(0);
  const [countdown, setCountdown] = useState<number>(0);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [showGhostOverlay, setShowGhostOverlay] = useState(false);
  const [userNote, setUserNote] = useState('');
  const [hudToast, setHudToast] = useState<string | null>(null);

  // Barcode manual entry & auto-detect
  const [showManualBarcode, setShowManualBarcode] = useState(false);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const autoScanLockRef = useRef(false);

  // Post-capture preview & review states (never lose photo on error!)
  const [pendingPhoto, setPendingPhoto] = useState<CapturedPhoto | null>(null);
  const [queuedPhotos, setQueuedPhotos] = useState<CapturedPhoto[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedScan[]>([]);

  useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem(OFFLINE_SCAN_QUEUE_KEY)
      .then((raw) => {
        if (!raw) { setOfflineQueue([]); return; }
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setOfflineQueue(parsed);
      })
      .catch(() => {});
  }, [visible]);

  const handleSaveToOfflineQueue = async () => {
    if (!pendingPhoto) return;
    const payloadSize = (pendingPhoto.base64?.length || 0) + (pendingPhoto.uri?.length || 0);
    if (payloadSize > 1_600_000) {
      showHudToast('Снимок слишком тяжёлый для офлайн-очереди');
      return;
    }
    const item: OfflineQueuedScan = {
      id: `off_${Date.now()}`,
      mode: scannerMode,
      photo: pendingPhoto,
      savedAt: new Date().toISOString(),
    };
    const next = [...offlineQueue, item].slice(-4);
    try {
      await AsyncStorage.setItem(OFFLINE_SCAN_QUEUE_KEY, JSON.stringify(next));
      setOfflineQueue(next);
      setErrorState(null);
      setPendingPhoto(null);
      showHudToast('Сохранено в офлайн-очередь');
    } catch {
      showHudToast('Недостаточно места в локальном хранилище');
    }
  };

  useEffect(() => {
    return () => {
      if (techIntervalRef.current) { clearInterval(techIntervalRef.current); techIntervalRef.current = null; }
      if (techClockRef.current) { clearInterval(techClockRef.current); techClockRef.current = null; }
    };
  }, []);

  const handleResumeOfflineQueue = async () => {
    if (!offlineQueue.length) return;
    const [first, ...rest] = offlineQueue;
    setOfflineQueue(rest);
    try {
      if (rest.length) await AsyncStorage.setItem(OFFLINE_SCAN_QUEUE_KEY, JSON.stringify(rest));
      else await AsyncStorage.removeItem(OFFLINE_SCAN_QUEUE_KEY);
    } catch {}
    setScannerMode(first.mode);
    setPendingPhoto(first.photo);
    setErrorState(null);
    showHudToast('Загружено фото из очереди — нажмите «Готово»');
  };
  const [formSavedNotice, setFormSavedNotice] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzingSec, setAnalyzingSec] = useState('0.0');
  const [humanStageIdx, setHumanStageIdx] = useState(0);
  const [reviewItems, setReviewItems] = useState<ReviewItem[] | null>(null);
  const [reviewSummary, setReviewSummary] = useState('');
  const [reviewFridge, setReviewFridge] = useState<FridgeAnalysisResult | null>(null);
  const [formSubMode, setFormSubMode] = useState<'report' | 'ai' | 'video'>('report');
  const [reviewFormAi, setReviewFormAi] = useState<FormCheckResult | null>(null);
  const [showDetailedFormAi, setShowDetailedFormAi] = useState(false);
  const [showForecastModal, setShowForecastModal] = useState(false);
  const [reviewTechnique, setReviewTechnique] = useState<TechniqueVideoResult | null>(null);
  const [showDetailedTechnique, setShowDetailedTechnique] = useState(false);
  const [techniqueExerciseInput, setTechniqueExerciseInput] = useState('');
  const [isRecordingTechnique, setIsRecordingTechnique] = useState(false);
  const [recordedFramesCount, setRecordedFramesCount] = useState(0);
  const [recordingSec, setRecordingSec] = useState(0);
  const techFramesRef = useRef<Array<{ base64: string; mimeType: string; uri?: string }>>([]);
  const techIntervalRef = useRef<any>(null);
  const techClockRef = useRef<any>(null);
  const [addedFridgeIds, setAddedFridgeIds] = useState<Record<string, boolean>>({});
  const [errorState, setErrorState] = useState<{
    kind: 'camera' | 'offline' | 'ai' | 'barcode_not_found';
    message: string;
  } | null>(null);

  // Web camera refs
  const webVideoRef = useRef<any>(null);
  const nativeCameraRef = useRef<NativeCameraHandle | null>(null);
  const webStreamRef = useRef<any>(null);
  const [webCamReady, setWebCamReady] = useState(false);
  const [webCamError, setWebCamError] = useState<string | null>(null);
  const cameraDevicesRef = useRef<string[]>([]);
  const activeDeviceIdxRef = useRef(0);
  const scanAbortRef = useRef<AbortController | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const sliderTrackWidthRef = useRef<number>(210);
  const toastTimerRef = useRef<any>(null);
  const countdownTimerRef = useRef<any>(null);
  const scanLineAnim = useRef(new Animated.Value(0)).current;
  const shutterScaleAnim = useRef(new Animated.Value(1)).current;
  const captureFlashAnim = useRef(new Animated.Value(0)).current;

  const playShutterPulse = () => {
    if (reduceMotion) return;
    shutterScaleAnim.stopAnimation();
    captureFlashAnim.stopAnimation();
    Animated.sequence([
      Animated.timing(shutterScaleAnim, { toValue: 0.86, duration: 75, useNativeDriver: true }),
      Animated.spring(shutterScaleAnim, { toValue: 1, friction: 6, tension: 180, useNativeDriver: true }),
    ]).start();
    captureFlashAnim.setValue(0.32);
    Animated.timing(captureFlashAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start();
  };

  // Refs for fresh closures
  const scannerModeRef = useRef<ScannerMode>(scannerMode);
  scannerModeRef.current = scannerMode;
  const apiKeyRef = useRef(apiKey);
  apiKeyRef.current = apiKey;

  const activePose = WEEKLY_FORM_POSES.find((p) => p.id === selectedPoseId) || WEEKLY_FORM_POSES[0];
  const todayTakenPoseIds = new Set(
    (activeProfile.progressPhotos || [])
      .filter((p) => p.date === selectedDate && p.poseId)
      .map((p) => p.poseId as string)
  );
  const allProgressPhotosSorted = (activeProfile.progressPhotos || [])
    .slice()
    .sort((a, b) => {
      const aMatch = a.poseId === selectedPoseId ? 1 : 0;
      const bMatch = b.poseId === selectedPoseId ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
  const matchingPosePrevPhoto =
    (selectedPastPhotoId ? allProgressPhotosSorted.find((p) => p.id === selectedPastPhotoId) : null) ||
    allProgressPhotosSorted.find((p) => p.poseId === selectedPoseId && p.date !== selectedDate) ||
    allProgressPhotosSorted[0] ||
    null;
  const latestProgressPhotoUri = matchingPosePrevPhoto?.dataUri || null;
  const isSplitCompareActive =
    scannerMode === 'form' &&
    showGhostOverlay &&
    !pendingPhoto &&
    !reviewItems &&
    !reviewFridge &&
    !reviewFormAi &&
    !!matchingPosePrevPhoto;
  const activeModeMeta = SCANNER_MODES.find((m) => m.id === scannerMode) || SCANNER_MODES[0];
  const activeMealLabel = MEAL_OPTIONS.find((m) => m.id === selectedMeal)?.label || 'Приём';
  const showMealSelector = scannerMode === 'food' || scannerMode === 'barcode';

  const showHudToast = (msg: string) => {
    setHudToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setHudToast(null), 1600);
  };

  useEffect(() => {
    if (!visible) return;
    setSelectedMeal(inferMealByTime());
    setErrorState(null);
    setFormSavedNotice(false);
    Promise.all([loadGeminiApiKey(), loadGeminiModel(), loadGeminiFoodPrompt()])
      .then(([k, m, p]) => {
        setApiKey(k);
        setModelId(m);
        setCustomPrompt(p || DEFAULT_FOOD_PROMPT);
      })
      .catch(() => {});
  }, [visible]);

  // Laser animation for barcode mode or active analysis
  useEffect(() => {
    const shouldAnimate = isAnalyzing || (visible && !pendingPhoto && scannerMode === 'barcode');
    if (!shouldAnimate) {
      scanLineAnim.stopAnimation();
      scanLineAnim.setValue(0);
      return;
    }
    let secTicker: any = null;
    if (isAnalyzing) {
      setAnalyzingSec('0.0');
      setHumanStageIdx(0);
      const startedMs = Date.now();
      secTicker = setInterval(() => {
        const elapsed = (Date.now() - startedMs) / 1000;
        setAnalyzingSec(elapsed.toFixed(1));
        if (elapsed < 1.2) setHumanStageIdx(0);
        else if (elapsed < 3.5) setHumanStageIdx(1);
        else if (elapsed < 6.5) setHumanStageIdx(2);
        else setHumanStageIdx(3);
      }, 250);
    }
    if (reduceMotion) {
      scanLineAnim.setValue(0.5);
      return () => {
        if (secTicker) clearInterval(secTicker);
      };
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 1350,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 1350,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      if (secTicker) clearInterval(secTicker);
      loop.stop();
    };
  }, [isAnalyzing, visible, pendingPhoto, scannerMode, reduceMotion]);

  const clampZoom = (z: number) => Math.max(0.6, Math.min(10, Math.round(z * 20) / 20));

  const applyCameraZoom = (nextZoom: number, isPresetTap = false) => {
    const z = clampZoom(nextZoom);
    setSmoothPresetAnim(isPresetTap);
    setZoomLevel(z);
    if (Platform.OS === 'web' && webStreamRef.current) {
      try {
        const track = webStreamRef.current.getVideoTracks?.()?.[0];
        const caps = typeof track?.getCapabilities === 'function' ? track.getCapabilities() : null;
        if (track && caps?.zoom && typeof track.applyConstraints === 'function' && z >= 1) {
          const hwMin = Number(caps.zoom.min ?? 1);
          const hwMax = Number(caps.zoom.max ?? 10);
          const clampedHw = Math.max(hwMin, Math.min(hwMax, z));
          void track.applyConstraints({ advanced: [{ zoom: clampedHw }] }).catch(() => {});
        }
      } catch {}
    }
  };

  const attachWebVideoRef = (node: any) => {
    webVideoRef.current = node;
    if (node && webStreamRef.current) {
      try {
        if (node.srcObject !== webStreamRef.current) node.srcObject = webStreamRef.current;
        void node.play?.().catch(() => {});
      } catch {}
    }
  };

  const stopWebCamera = () => {
    try {
      const stream = webStreamRef.current;
      if (stream && typeof stream.getTracks === 'function') {
        stream.getTracks().forEach((t: any) => t.stop());
      }
    } catch {}
    webStreamRef.current = null;
    if (webVideoRef.current) {
      try { webVideoRef.current.srcObject = null; } catch {}
    }
    setWebCamReady(false);
    setTorchSupported(false);
  };

  const applyWebTorch = async (stream: any, enable: boolean): Promise<boolean> => {
    try {
      const track = stream?.getVideoTracks?.()?.[0];
      const caps = typeof track?.getCapabilities === 'function' ? track.getCapabilities() : null;
      if (track && caps?.torch && typeof track.applyConstraints === 'function') {
        await track.applyConstraints({ advanced: [{ torch: enable }] });
        return true;
      }
    } catch {}
    return false;
  };

  const startWebCamera = async (targetFacing: 'environment' | 'user', targetDeviceId: string | null) => {
    if (Platform.OS !== 'web') return;
    try {
      const nav: any = typeof navigator !== 'undefined' ? navigator : null;
      if (!nav?.mediaDevices?.getUserMedia) {
        setWebCamError('Браузер не поддерживает прямой доступ к камере. Выбери фото из галереи.');
        return;
      }
      stopWebCamera();
      setWebCamError(null);
      let stream: any;
      try {
        const videoConstraints: Record<string, unknown> = targetDeviceId
          ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: targetFacing }, width: { ideal: 1280 }, height: { ideal: 720 } };
        stream = await nav.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      } catch {
        stream = await nav.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      webStreamRef.current = stream;
      try {
        const track = stream?.getVideoTracks?.()?.[0];
        const caps = typeof track?.getCapabilities === 'function' ? track.getCapabilities() : null;
        const hasTorch = Boolean(caps && caps.torch);
        setTorchSupported(hasTorch);
        if (!hasTorch && flashOn) setFlashOn(false);
        if (hasTorch && flashOn) void applyWebTorch(stream, true);
      } catch {
        setTorchSupported(false);
      }
      try {
        if (typeof nav.mediaDevices.enumerateDevices === 'function') {
          const devs = await nav.mediaDevices.enumerateDevices();
          cameraDevicesRef.current = devs
            .filter((d: any) => d.kind === 'videoinput' && d.deviceId)
            .map((d: any) => d.deviceId);
        }
      } catch {}
      if (webVideoRef.current) {
        webVideoRef.current.srcObject = stream;
        await webVideoRef.current.play?.().catch(() => {});
      }
      setWebCamReady(true);
    } catch (err: any) {
      setWebCamReady(false);
      const msg = String(err?.name || err?.message || '');
      if (msg.includes('NotAllowed') || msg.includes('Permission')) {
        setWebCamError('Нет доступа к камере. Разреши доступ в настройках браузера или выбери фото из галереи.');
      } else {
        setWebCamError('Камера не обнаружена. Подключи камеру или выбери готовое фото из галереи.');
      }
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const shouldRun = visible && !pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique && !reviewTechnique;
    if (!shouldRun) {
      stopWebCamera();
      return;
    }
    void startWebCamera(facingMode, activeDeviceId);
    return () => {
      stopWebCamera();
    };
  }, [visible, pendingPhoto, reviewItems, reviewFridge, reviewFormAi, facingMode, activeDeviceId]);



  const {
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
  } = useScannerAnalysis({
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
  });

  const { barcodeScanState, handleNativeBarcodeScanned } = useSmartBarcodeScanner({
    visible,
    scannerMode,
    webCamReady,
    pendingPhoto,
    isAnalyzing,
    showManualBarcode,
    hasReview: Boolean(reviewItems || reviewFridge || reviewFormAi || reviewTechnique),
    hasError: Boolean(errorState),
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
  });

  const launchAnim = useCameraLaunchAnim(visible, reduceMotion);
  const handleAnimatedClose = () => launchAnim.animateClose(onClose);

  if (!launchAnim.mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={handleAnimatedClose}>
      <Animated.View style={[styles.outerBackdrop, !isWideDesktop && { padding: 0 }, launchAnim.backdropStyle]}>
        <Animated.View style={[styles.fullFrame, containerStyle, launchAnim.frameStyle]}>
          {/* 1. LIVE CAMERA OR CAPTURED PREVIEW BACKGROUND */}
          <View
            style={
              isSplitCompareActive
                ? (isWideDesktop
                    ? {
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: 0,
                        width: '50%',
                        overflow: 'hidden',
                      }
                    : {
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: Math.round((frameH - bottomDockH) * 0.52),
                        overflow: 'hidden',
                      })
                : StyleSheet.absoluteFill
            }
            onTouchStart={(e: any) => {
              if (pendingPhoto) return;
              const touches = e?.nativeEvent?.touches;
              if (touches && touches.length === 2) {
                pinchStartDistRef.current = Math.hypot(
                  touches[0].pageX - touches[1].pageX,
                  touches[0].pageY - touches[1].pageY
                );
                pinchStartZoomRef.current = zoomLevel;
              }
            }}
            onTouchMove={(e: any) => {
              if (pendingPhoto) return;
              const touches = e?.nativeEvent?.touches;
              if (touches && touches.length === 2 && pinchStartDistRef.current) {
                const dist = Math.hypot(
                  touches[0].pageX - touches[1].pageX,
                  touches[0].pageY - touches[1].pageY
                );
                applyCameraZoom(pinchStartZoomRef.current * (dist / Math.max(10, pinchStartDistRef.current)), false);
              }
            }}
            onTouchEnd={() => {
              pinchStartDistRef.current = null;
            }}
            {...(Platform.OS === 'web'
              ? ({
                  onWheel: (e: any) => {
                    if (pendingPhoto || isAnalyzing || reviewItems || reviewFridge || reviewFormAi) return;
                    const dy = Number(e?.deltaY ?? e?.nativeEvent?.deltaY ?? 0);
                    if (!dy) return;
                    applyCameraZoom(zoomLevel * (dy < 0 ? 1.07 : 0.93), false);
                  },
                } as any)
              : {})}
          >
            {pendingPhoto ? (
              <Image
                source={{ uri: pendingPhoto.uri }}
                style={styles.cameraFill}
                resizeMode="contain"
              />
            ) : Platform.OS !== 'web' ? (
              <NativeCameraView
                ref={nativeCameraRef}
                facing={facingMode === 'user' ? 'front' : 'back'}
                enableTorch={flashOn}
                zoomLevel={zoomLevel}
                barcodeScanningEnabled={
                  scannerMode === 'barcode' && !isAnalyzing && !showManualBarcode && !reviewItems && !errorState
                }
                onBarcodeScanned={handleNativeBarcodeScanned}
                onOpenGallery={() => void handleGalleryPress()}
              />
            ) : Platform.OS === 'web' && !webCamError ? (
              <View style={styles.cameraFill}>
                {React.createElement('video', {
                  ref: attachWebVideoRef,
                  autoPlay: true,
                  playsInline: true,
                  muted: true,
                  onLoadedMetadata: () => setWebCamReady(true),
                  onCanPlay: () => setWebCamReady(true),
                  style: {
                    width: '100%',
                    height: '100%',
                    objectFit: zoomLevel < 1 ? 'contain' : 'cover',
                    display: 'block',
                    backgroundColor: MARBLE_BG,
                    transition: smoothPresetAnim && !reduceMotion ? 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
                    willChange: 'transform',
                    transform: `scale(${zoomLevel > 1 ? zoomLevel : 1})`,
                  },
                })}
                <CameraDotsLoader
                  active={visible && !webCamReady && !webCamError && !pendingPhoto}
                  reduceMotion={reduceMotion}
                  color={COLORS.neon}
                />
              </View>
            ) : (
              <View style={styles.camCenterPrompt}>
                <View style={styles.camCenterIconRing}>
                  <Camera size={30} color={COLORS.neon} />
                </View>
                <Text style={styles.camPromptTitle}>{activeModeMeta.label}</Text>
                <Text style={styles.camPromptSub}>
                  {webCamError || 'Нажми кнопку съёмки или выбери фото из галереи.'}
                </Text>
                <View style={styles.camFallbackActions}>
                  {Platform.OS === 'web' && (
                    <TouchableOpacity
                      style={styles.bronzeOutlineBtn}
                      onPress={() => void startWebCamera(facingMode, activeDeviceId)}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.bronzeOutlineText}>Повторить</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.bronzeSolidBtn} onPress={() => void handleGalleryPress()} activeOpacity={0.82}>
                    <ImageIcon size={15} color={MARBLE_BG} />
                    <Text style={styles.bronzeSolidText}>Галерея</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          <ScannerTopAndOverlays
            ctx={{
              styles,
              onClose: handleAnimatedClose,
              scannerMode,
              setScannerMode,
              formSubMode,
              pendingPhoto,
              setPendingPhoto,
              reviewItems,
              reviewFridge,
              reviewFormAi,
              reviewTechnique,
              flashBurst,
              flashOn,
              torchSupported,
              handleToggleFlash,
              setShowGrid,
              barcodeW,
              barcodeH,
              barcodeScanState,
              frameW,
              frameH,
              topHudH,
              bottomDockH,
              freeH,
              scanLineAnim,
              isSplitCompareActive,
              isWideDesktop,
              allProgressPhotosSorted,
              latestProgressPhotoUri,
              matchingPosePrevPhoto,
              setSelectedPastPhotoId,
              showGhostOverlay,
              setShowGhostOverlay,
              countdown,
              topHudBottom,
              setTopHudBottom,
              showMealSelector,
              showMealPicker,
              setShowMealPicker,
              selectedMeal,
              setSelectedMeal,
              activeMealLabel,
              showPosePicker,
              setShowPosePicker,
              selectedPoseId,
              setSelectedPoseId,
              activePose,
              todayTakenPoseIds,
              showToolsMenu,
              setShowToolsMenu,
              timerSec,
              setTimerSec,
              zoomLevel,
              applyCameraZoom,
              sliderTrackWidthRef,
              userNote,
              setUserNote,
              hudToast,
              errorState,
              setErrorState,
              resetToCamera,
              handleGalleryPress,
              handleSaveToOfflineQueue,
              runAnalysisOnPendingPhoto,
              setShowManualBarcode,
              showGrid,
            }}
          />

          <ScannerBottomDock
            ctx={{
              styles,
              scannerMode,
              setScannerMode,
              activeModeMeta,
              formSubMode,
              setFormSubMode,
              pendingPhoto,
              setPendingPhoto,
              queuedPhotos,
              setQueuedPhotos,
              reviewItems,
              reviewFridge,
              reviewFormAi,
              reviewTechnique,
              isAnalyzing,
              setIsAnalyzing,
              analyzingSec,
              humanStageIdx,
              scanAbortRef,
              isRecordingTechnique,
              recordingSec,
              recordedFramesCount,
              offlineQueue,
              handleResumeOfflineQueue,
              showManualBarcode,
              setShowManualBarcode,
              manualBarcodeInput,
              setManualBarcodeInput,
              runBarcodeLookup,
              latestProgressPhotoUri,
              showGhostOverlay,
              setShowGhostOverlay,
              formSavedNotice,
              zoomLevel,
              applyCameraZoom,
              shutterScaleAnim,
              handleGalleryPress,
              handlePickVideoGallery,
              handleShutterPress,
              handleFlipCamera,
              flashOn,
              handleToggleFlash,
              timerSec,
              setTimerSec,
              showToolsMenu,
              setShowToolsMenu,
              showGrid,
              setShowGrid,
              errorState,
              setErrorState,
              showMealPicker,
              setShowMealPicker,
              showPosePicker,
              setShowPosePicker,
              userNote,
              setUserNote,
              showHudToast,
              runAnalysisOnPendingPhoto,
              resetToCamera,
              techniqueExerciseInput,
              setTechniqueExerciseInput,
              stopAndAnalyzeTechniqueRecording,
            }}
          />

          <ScannerReviewSheets
            ctx={{
              styles,
              activeMealLabel,
              activePose,
              addedFridgeIds,
              formSavedNotice,
              setFormSavedNotice,
              handleAddFridgeRecipe,
              handleConfirmSaveReview,
              handleEditReviewGrams,
              handleToggleReviewItem,
              onSaveProgressPhoto,
              pendingPhoto,
              resetToCamera,
              reviewFormAi,
              reviewFridge,
              reviewItems,
              reviewSummary,
              reviewTechnique,
              showDetailedFormAi,
              setShowDetailedFormAi,
              showDetailedTechnique,
              setShowDetailedTechnique,
              setShowForecastModal,
              showHudToast,
            }}
          />
        </Animated.View>
      </Animated.View>
    
      <FormForecastModal
        visible={showForecastModal}
        onClose={() => setShowForecastModal(false)}
        profile={activeProfile}
        initialBodyFatPct={(() => {
          const m = String(reviewFormAi?.bodyFatEstimate || '').match(/\d+/);
          return m ? Number(m[0]) : undefined;
        })()}
        strengths={reviewFormAi?.strengths}
        focusAreas={reviewFormAi?.focusAreas}
      />
    </Modal>
  );
};

export default FullScreenScannerModal;
