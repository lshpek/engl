import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Check,
  Image as ImageIcon,
  Clock,
  Grid,
  PenLine,
  Package,
  Plus,
  RotateCcw,
  ScanBarcode,
  UserCheck,
  Utensils,
  X,
  Zap,
} from 'lucide-react-native';
import { COLORS, getIconCircleStyle } from '../../constants/theme';
import { AiOrbBadge } from '../AiOrbBadge';
import { AnimatedCheckMark, PILL_EASE, ScalePressable } from '../MotionPrimitives';
import { hapticLight, hapticMedium, hapticSelect } from '../../utils/haptics';
import { CapturedPhoto, HUMAN_STAGES_BY_MODE, MARBLE_BG, MARBLE_TEXT, SCANNER_MODES, ScannerMode } from './types';
import { FormSubModeBar } from './FormSubModeBar';

export const ScannerBottomDock: React.FC<{ ctx: any }> = React.memo(({ ctx }) => {
  const {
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
  } = ctx;

  const modeLayoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const [modeTrackReady, setModeTrackReady] = useState(false);
  const modePillX = useRef(new Animated.Value(0)).current;
  const modePillW = useRef(new Animated.Value(0)).current;
  const modePillScale = useRef(new Animated.Value(1)).current;
  const modeInitRef = useRef(false);

  const syncModeIndicator = (modeId: string, animated: boolean) => {
    const layout = modeLayoutsRef.current[modeId];
    if (!layout || layout.width <= 0) return;
    if (!animated || !modeInitRef.current) {
      modePillX.setValue(layout.x);
      modePillW.setValue(layout.width);
      modeInitRef.current = true;
      setModeTrackReady(true);
      return;
    }
    Animated.parallel([
      Animated.timing(modePillX, {
        toValue: layout.x,
        duration: 200,
        easing: PILL_EASE,
        useNativeDriver: false,
      }),
      Animated.timing(modePillW, {
        toValue: layout.width,
        duration: 200,
        easing: PILL_EASE,
        useNativeDriver: false,
      }),
    ]).start();
  };

  useEffect(() => {
    syncModeIndicator(scannerMode, true);
  }, [scannerMode]);

  const previewDockAnim = useRef(new Animated.Value(0)).current;
  const showPreviewDock = Boolean(
    pendingPhoto && !errorState && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique
  );
  useEffect(() => {
    previewDockAnim.stopAnimation();
    if (showPreviewDock) {
      previewDockAnim.setValue(0);
      Animated.spring(previewDockAnim, {
        toValue: 1,
        stiffness: 350,
        damping: 28,
        mass: 0.72,
        useNativeDriver: true,
      }).start();
    } else {
      previewDockAnim.setValue(0);
    }
  }, [showPreviewDock, previewDockAnim]);

  return (
    <>
          {/* 4. BOTTOM AREA PINNED TO BOTTOM (Contextual pill strip + Dock) */}
          {!pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique && !reviewTechnique && (
            <View style={styles.bottomAreaWrap} pointerEvents="box-none">
              {!showMealPicker && !showPosePicker && (
                <View style={styles.hintAndManualWrap}>
              {false && null}


              {scannerMode === 'barcode' && showManualBarcode && (
                <View style={styles.manualBarcodeWrap}>
                  <View style={styles.manualBarcodeBox}>
                    <View style={styles.manualBarcodeIconWrap}>
                      <ScanBarcode size={16} color="#EFECE6" />
                    </View>
                    <TextInput
                      style={styles.manualBarcodeInput}
                      value={manualBarcodeInput}
                      onChangeText={setManualBarcodeInput}
                      placeholder="Штрихкод (8–13 цифр)"
                      placeholderTextColor="rgba(255,255,255,0.46)"
                      keyboardType="numeric"
                      returnKeyType="search"
                      maxLength={18}
                      onSubmitEditing={() => {
                        const digits = manualBarcodeInput.replace(/\D/g, '');
                        if (digits.length >= 8) void runBarcodeLookup(digits, null);
                        else showHudToast('Введи минимум 8 цифр');
                      }}
                    />
                    <TouchableOpacity
                      style={[
                        styles.manualBarcodeGo,
                        manualBarcodeInput.replace(/\D/g, '').length < 8 && styles.manualBarcodeGoMuted,
                      ]}
                      activeOpacity={0.82}
                      onPress={() => {
                        hapticSelect();
                        const digits = manualBarcodeInput.replace(/\D/g, '');
                        if (digits.length >= 8) void runBarcodeLookup(digits, null);
                        else showHudToast('Введи минимум 8 цифр');
                      }}
                    >
                      <Text
                        style={[
                          styles.manualBarcodeGoText,
                          manualBarcodeInput.replace(/\D/g, '').length < 8 && styles.manualBarcodeGoTextMuted,
                        ]}
                      >
                        Найти
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.manualBarcodeClose}
                      onPress={() => {
                        hapticSelect();
                        setShowManualBarcode(false);
                      }}
                      activeOpacity={0.8}
                      accessibilityLabel="Закрыть ввод штрихкода"
                    >
                      <X size={14} color="rgba(255,255,255,0.85)" strokeWidth={2.3} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
                </View>
              )}

              {/* HALIDE VIEWFINDER BOTTOM STRIP: Mode controls · Mode Badge */}
              <View style={styles.halidePreviewHudWrap}>
                <View style={styles.halidePreviewHudRow}>
                  <View style={{ width: 44 }} />

                  <View style={styles.halidePreviewCenterSlot}>
                    {scannerMode === 'barcode' && !showManualBarcode && (
                      <TouchableOpacity
                        style={styles.manualBarcodeTrigger}
                        onPress={() => { hapticSelect(); setShowManualBarcode(true); }}
                        activeOpacity={0.82}
                      >
                        <ScanBarcode size={13} color="#EFECE6" />
                        <Text style={styles.manualBarcodeTriggerText}>Ввести вручную</Text>
                      </TouchableOpacity>
                    )}

                    {scannerMode === 'form' && (
                      <FormSubModeBar
                        formSubMode={formSubMode}
                        setFormSubMode={setFormSubMode}
                        showGhostOverlay={showGhostOverlay}
                        setShowGhostOverlay={setShowGhostOverlay}
                        latestProgressPhotoUri={latestProgressPhotoUri}
                        showHudToast={showHudToast}
                      />
                    )}
                  </View>

                  <View style={{ width: 24 }} />
                </View>
              </View>

              <View style={styles.bottomControlsGlass}>
              {(scannerMode !== 'barcode' && !(scannerMode === 'form' && formSubMode === 'video')) && queuedPhotos.length > 0 && (
                <View style={styles.batchBarWrap}>
                  <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.batchScrollContent}>
                    {queuedPhotos.map((qp: CapturedPhoto, idx: number) => (
                      <View key={`q_${idx}`} style={styles.batchThumbWrap}>
                        <Image source={{ uri: qp.uri }} style={styles.batchThumbImg} resizeMode="cover" />
                        <TouchableOpacity
                          style={styles.batchThumbDel}
                          onPress={() => setQueuedPhotos((prev: CapturedPhoto[]) => prev.filter((_: CapturedPhoto, i: number) => i !== idx))}
                        >
                          <X size={10} color={MARBLE_TEXT} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                  <TouchableOpacity
                    style={styles.batchAnalyzeBtn}
                    onPress={() => {
                      const batch = [...queuedPhotos];
                      setPendingPhoto(batch[batch.length - 1] || null);
                      void runAnalysisOnPendingPhoto(scannerMode, batch);
                    }}
                    activeOpacity={0.85}
                  >
                    <Check size={14} color="#000000" />
                    <Text style={styles.batchAnalyzeText}>Готово ({queuedPhotos.length}/10)</Text>
                  </TouchableOpacity>
                </View>
              )}


              {offlineQueue.length > 0 && !pendingPhoto && !isAnalyzing && (
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#111113',
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    marginBottom: 8,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: 'rgba(255, 255, 255, 0.14)',
                  }}
                  onPress={() => void handleResumeOfflineQueue()}
                  activeOpacity={0.82}
                >
                  <Text style={{ color: MARBLE_TEXT, fontSize: 12, fontWeight: '600' }}>
                    В очереди {offlineQueue.length} фото — распознать сейчас
                  </Text>
                  <Text style={{ color: '#EFECE6', fontSize: 12, fontWeight: '600' }}>Открыть</Text>
                </TouchableOpacity>
              )}
              {/* HALIDE ROW 1: PURE WHITE 5-ICON BAR (Flip · Timer · Flash · Grid · ЗУМ) */}

              {/* HALIDE ROW 2: TACTILE TICK DIAL + YELLOW-RING MODE SELECTOR */}
              <View style={styles.halideDialRow}>
                <View style={styles.modesBar}>
                  {modeTrackReady && (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.modeActiveIndicator,
                        {
                          left: modePillX,
                          width: modePillW,
                          transform: [{ scale: modePillScale }],
                        },
                      ]}
                    />
                  )}
                  {SCANNER_MODES.map((m) => {
                    const active = scannerMode === m.id;
                    return (
                      <TouchableOpacity
                        key={m.id}
                        onLayout={(e) => {
                          const { x, width } = e.nativeEvent.layout;
                          modeLayoutsRef.current[m.id] = { x, width };
                          if (m.id === scannerMode) {
                            syncModeIndicator(m.id, false);
                          }
                        }}
                        style={[
                          styles.modeBtn,
                          { flex: m.id === 'fridge' ? 1.24 : m.id === 'barcode' ? 1.06 : 0.9 },
                          !modeTrackReady && active && styles.modeBtnActive,
                        ]}
                        onPress={() => {
                          hapticSelect();
                          setScannerMode(m.id);
                          setErrorState(null);
                          setShowMealPicker(false);
                          setShowPosePicker(false);
                          setShowManualBarcode(false);
                          setQueuedPhotos([]);
                        }}
                        activeOpacity={0.82}
                      >
                        <Text
                          style={[styles.modeBtnText, active && styles.modeBtnTextActive]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.76}
                        >
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {scannerMode === 'form' && formSubMode === 'video' && isRecordingTechnique && (
                <View style={styles.recStatusPill}>
                  <View style={styles.recDot} />
                  <Text style={styles.recStatusText}>
                    Запись 0:{String(recordingSec).padStart(2, '0')} ({recordedFramesCount}/6 кадров)
                  </Text>
                </View>
              )}

              {/* HALIDE ROW 3: GALLERY THUMB · METALLIC SHUTTER · CIRCULAR ZOOM */}
              <View style={styles.shutterRow}>
                <TouchableOpacity
                  style={styles.halideGalleryThumb}
                  onPress={() => void handleGalleryPress()}
                  activeOpacity={0.82}
                  accessibilityLabel="Галерея"
                >
                  {queuedPhotos.length > 0 ? (
                    <>
                      <Image source={{ uri: queuedPhotos[queuedPhotos.length - 1].uri }} style={styles.halideGalleryImg} resizeMode="cover" />
                      <View style={styles.halideGalleryBadge}>
                        <Text style={styles.halideGalleryBadgeText}>{queuedPhotos.length}</Text>
                      </View>
                    </>
                  ) : (
                    <ImageIcon size={20} color="#FFFFFF" strokeWidth={1.8} />
                  )}
                </TouchableOpacity>

                <ScalePressable
                  contentStyle={[styles.halideShutterOuter, isRecordingTechnique && { borderColor: '#EF4444' }]}
                  onPress={() => { hapticMedium(); handleShutterPress(); }}
                  scaleTo={0.97}
                  accessibilityLabel={isRecordingTechnique ? 'Остановить запись' : 'Сделать снимок'}
                >
                  {isRecordingTechnique ? (
                    <View style={styles.shutterRecStop} />
                  ) : scannerMode === 'form' && formSubMode === 'video' ? (
                    <View style={styles.shutterRecReady} />
                  ) : (
                    <Animated.View style={[styles.halideShutterInner, { transform: [{ scale: shutterScaleAnim }] }]} />
                  )}
                </ScalePressable>

                <TouchableOpacity
                  style={styles.halideZoomCircle}
                  onPress={() => { hapticLight(); handleFlipCamera(); }}
                  activeOpacity={0.82}
                  accessibilityLabel="Перевернуть камеру"
                >
                  <RotateCcw size={19} color="#EFECE6" strokeWidth={2} />
                </TouchableOpacity>
              </View>
              </View>
            </View>
          )}

          {/* 4B. POST-CAPTURE PREVIEW BAR ("Переснять" / "Использовать") OR ANALYZING PROGRESS */}
          {showPreviewDock && (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.previewKavWrap}>
            <Animated.View
              style={[
                styles.previewGlassDock,
                {
                  opacity: previewDockAnim,
                  transform: [
                    { translateY: previewDockAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
                    { scale: previewDockAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
                  ],
                },
              ]}
            >
              {isAnalyzing ? (() => {
                const stages = HUMAN_STAGES_BY_MODE[scannerMode as ScannerMode];
                const pct = Math.min(96, Math.max(12, Math.round(((humanStageIdx + 0.65) / Math.max(1, stages.length)) * 100)));
                return (
                  <View style={styles.analyzingCard}>
                    <View style={styles.analyzingHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
                        <AiOrbBadge size={38} pulse />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.analyzingTitle}>{activeModeMeta.analyzingTitle}</Text>
                          <Text style={styles.analyzingSub}>{analyzingSec} с</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={() => {
                          try { scanAbortRef.current?.abort(); } catch {}
                          setIsAnalyzing(false);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.cancelBtnText} numberOfLines={1}>Отменить</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.analyzeProgressTrack}>
                      <View style={[styles.analyzeProgressFill, { width: `${pct}%` as any }]} />
                    </View>

                    <View style={{ gap: 7 }}>
                      {stages.map((st: string, idx: number) => {
                        const done = idx < humanStageIdx;
                        const curr = idx === humanStageIdx;
                        const future = idx > humanStageIdx;
                        return (
                          <View key={st} style={[styles.stageRow, future && { opacity: 0.35 }]}>
                            <View style={{ width: 16, alignItems: 'center', justifyContent: 'center' }}>
                              {done ? (
                                <AnimatedCheckMark size={13} color="#EFECE6" strokeWidth={2.5} />
                              ) : curr ? (
                                <ActivityIndicator size="small" color="#EFECE6" style={{ transform: [{ scale: 0.68 }] }} />
                              ) : (
                                <View style={styles.stageDot} />
                              )}
                            </View>
                            <Text style={[styles.stageText, (curr || done) && styles.stageTextCurr]}>
                              {st}{curr ? '…' : ''}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })() : (
                <View style={{ gap: 10 }}>
                  {(scannerMode !== 'barcode' && !(scannerMode === 'form' && formSubMode === 'video')) && queuedPhotos.length > 0 && (
                    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.batchScrollContent}>
                      {queuedPhotos.map((qp: CapturedPhoto, idx: number) => (
                        <View key={`pq_${idx}`} style={styles.batchThumbWrap}>
                          <Image source={{ uri: qp.uri }} style={styles.batchThumbImg} resizeMode="cover" />
                          <TouchableOpacity
                            style={styles.batchThumbDel}
                            onPress={() => setQueuedPhotos((prev: CapturedPhoto[]) => prev.filter((_: CapturedPhoto, i: number) => i !== idx))}
                          >
                            <X size={10} color={MARBLE_TEXT} />
                          </TouchableOpacity>
                        </View>
                      ))}
                      {pendingPhoto && (
                        <View style={[styles.batchThumbWrap, styles.batchThumbCurrent]}>
                          <Image source={{ uri: pendingPhoto.uri }} style={styles.batchThumbImg} resizeMode="cover" />
                        </View>
                      )}
                    </ScrollView>
                  )}

                  {scannerMode !== 'barcode' && (
                    <View style={styles.previewNoteWrap}>
                      <PenLine size={14} color="rgba(255, 255, 255, 0.55)" strokeWidth={2} />
                      <TextInput
                        style={styles.previewNoteInput}
                        value={userNote}
                        onChangeText={setUserNote}
                        placeholder={
                          scannerMode === 'form'
                            ? 'Уточнение (напр: на пампе, акцент на руки/грудь)...'
                            : 'Уточнение (напр: вес, без масла, состав)...'
                        }
                        placeholderTextColor="rgba(226, 232, 240, 0.45)"
                        maxLength={180}
                      />
                      {userNote.length > 0 && (
                        <TouchableOpacity onPress={() => setUserNote('')} hitSlop={8}>
                          <X size={13} color="rgba(226, 232, 240, 0.55)" />
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {scannerMode !== 'barcode' && scannerMode !== 'form' && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={{ gap: 6, paddingVertical: 1 }}
                    >
                      {['Без масла', '~200 г', '~300 г', 'Соус отдельно', 'На молоке'].map((chip) => (
                        <TouchableOpacity
                          key={chip}
                          style={styles.quickNoteChip}
                          activeOpacity={0.8}
                          onPress={() => {
                            hapticSelect();
                            setUserNote((prev: string) => {
                              const trimmed = prev.trim();
                              if (!trimmed) return chip;
                              if (trimmed.toLowerCase().includes(chip.toLowerCase())) return trimmed;
                              return `${trimmed}, ${chip}`;
                            });
                          }}
                        >
                          <Text style={styles.quickNoteChipText}>{chip}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}

                  <View style={styles.previewConfirmRow}>
                    <TouchableOpacity
                      style={styles.retakeBtn}
                      onPress={() => {
                        hapticLight();
                        setPendingPhoto(null);
                        setErrorState(null);
                      }}
                      activeOpacity={0.82}
                      accessibilityLabel="Переснять"
                    >
                      <RotateCcw size={18} color="#EFECE6" strokeWidth={2} />
                    </TouchableOpacity>

                    {(scannerMode !== 'barcode' && !(scannerMode === 'form' && formSubMode === 'video')) && queuedPhotos.length + 1 < 10 && (
                      <TouchableOpacity
                        style={styles.addMorePhotoBtn}
                        onPress={() => {
                          if (!pendingPhoto) return;
                          hapticSelect();
                          setQueuedPhotos((prev: CapturedPhoto[]) => [...prev, pendingPhoto].slice(0, 9));
                          setPendingPhoto(null);
                          setErrorState(null);
                          showHudToast(`Фото ${queuedPhotos.length + 1}/10 добавлено — снимай следующее`);
                        }}
                        activeOpacity={0.82}
                      >
                        <Plus size={14} color="#EFECE6" />
                        <Text style={[styles.addMorePhotoText, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
                          Ещё ({queuedPhotos.length + 1}/10)
                        </Text>
                      </TouchableOpacity>
                    )}

                    <ScalePressable
                      style={{ flex: 1.4, height: 48, minHeight: 48, maxHeight: 48 }}
                      contentStyle={styles.usePhotoBtn}
                      onPress={() => void runAnalysisOnPendingPhoto()}
                      scaleTo={0.97}
                    >
                      <Check size={16} color="#0A0B0D" strokeWidth={2.4} />
                      <Text style={styles.usePhotoBtnText} numberOfLines={1}>
                        {formSavedNotice
                          ? 'Готово'
                          : scannerMode === 'form'
                          ? (formSubMode === 'ai'
                              ? (queuedPhotos.length > 0 ? `Оценить (${queuedPhotos.length + 1})` : 'Оценить AI')
                              : (queuedPhotos.length > 0 ? `В отчёт (${queuedPhotos.length + 1})` : 'В отчёт'))
                          : queuedPhotos.length > 0
                          ? `Готово (${queuedPhotos.length + 1})`
                          : 'Готово'}
                      </Text>
                    </ScalePressable>
                  </View>
                </View>
              )}
            </Animated.View>
            </KeyboardAvoidingView>
          )}

    </>
  );
});
