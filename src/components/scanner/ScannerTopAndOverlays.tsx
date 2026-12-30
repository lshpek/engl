import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Eye,
  EyeOff,
  Grid,
  Moon,
  MoreVertical,
  Sun,
  Sunrise,
  User,
  X,
  Zap,
} from 'lucide-react-native';
import { COLORS, getIconCircleStyle, getSelectedContour } from '../../constants/theme';
import { WEEKLY_FORM_POSES } from '../../constants/formPoses';
import { BarcodeViewfinderOverlay } from '../BarcodeViewfinderOverlay';
import { AnimatedCheckMark, PILL_EASE } from '../MotionPrimitives';
import { hapticLight } from '../../utils/haptics';
import { MARBLE_BG, MARBLE_TEXT, MEAL_OPTIONS, TimerSeconds } from './types';

export const ScannerTopAndOverlays: React.FC<{ ctx: any }> = React.memo(({ ctx }) => {
  const {
    styles,
    onClose,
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
    setShowGrid,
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
  } = ctx;

  const [quickToolsOpen, setQuickToolsOpen] = useState(false);
  const quickToolsAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(quickToolsAnim, {
      toValue: quickToolsOpen ? 1 : 0,
      duration: 180,
      easing: PILL_EASE,
      useNativeDriver: true,
    }).start();
  }, [quickToolsOpen, quickToolsAnim]);
  const isMealMenuOpen = Boolean(showMealPicker && showMealSelector);
  const isPoseMenuOpen = Boolean(showPosePicker && scannerMode === 'form' && formSubMode !== 'video' && !pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique);
  const [poseMenuMounted, setPoseMenuMounted] = useState(isPoseMenuOpen);
  const poseMenuAnim = useRef(new Animated.Value(isPoseMenuOpen ? 1 : 0)).current;
  useEffect(() => {
    if (isPoseMenuOpen) {
      setPoseMenuMounted(true);
      Animated.timing(poseMenuAnim, {
        toValue: 1,
        duration: 180,
        easing: PILL_EASE,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(poseMenuAnim, {
        toValue: 0,
        duration: 150,
        easing: PILL_EASE,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setPoseMenuMounted(false);
      });
    }
  }, [isPoseMenuOpen, poseMenuAnim]);
  const [mealMenuMounted, setMealMenuMounted] = useState(isMealMenuOpen);
  const mealMenuAnim = useRef(new Animated.Value(isMealMenuOpen ? 1 : 0)).current;
  const mealRowAnims = useRef(MEAL_OPTIONS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (isMealMenuOpen) {
      setMealMenuMounted(true);
      mealRowAnims.forEach((a) => a.setValue(0));
      Animated.parallel([
        Animated.spring(mealMenuAnim, {
          toValue: 1,
          tension: 310,
          friction: 24,
          useNativeDriver: true,
        }),
        Animated.stagger(
          28,
          mealRowAnims.map((a) =>
            Animated.spring(a, {
              toValue: 1,
              tension: 290,
              friction: 22,
              useNativeDriver: true,
            })
          )
        ),
      ]).start();
    } else {
      Animated.timing(mealMenuAnim, {
        toValue: 0,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMealMenuMounted(false);
      });
    }
  }, [isMealMenuOpen, mealMenuAnim, mealRowAnims]);

  const chevronRotate = mealMenuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });
  const pillOpacity = mealMenuAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [1, 0, 0],
  });
  const pillScale = mealMenuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.88],
  });
  const menuScaleX = mealMenuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.64, 1],
  });
  const menuScaleY = mealMenuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.30, 1],
  });
  const menuTranslateY = mealMenuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-34, 0],
  });

  const isGridVisible = Boolean(
    showGrid && !pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique
  );
  const gridOpacityAnim = useRef(new Animated.Value(isGridVisible ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(gridOpacityAnim, {
      toValue: isGridVisible ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isGridVisible, gridOpacityAnim]);

  const MEAL_META: Record<string, { icon: any; time: string }> = {
    breakfast: { icon: Sunrise, time: '07:00 – 11:00' },
    lunch: { icon: Sun, time: '12:00 – 16:00' },
    dinner: { icon: Moon, time: '18:00 – 22:00' },
    snack: { icon: Coffee, time: 'В любое время' },
  };

  const errorCardAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    errorCardAnim.stopAnimation();
    if (errorState) {
      errorCardAnim.setValue(0);
      Animated.spring(errorCardAnim, {
        toValue: 1,
        stiffness: 360,
        damping: 26,
        mass: 0.72,
        useNativeDriver: true,
      }).start();
    } else {
      errorCardAnim.setValue(0);
    }
  }, [errorState, errorCardAnim]);

  const hudToastAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    hudToastAnim.stopAnimation();
    if (hudToast) {
      hudToastAnim.setValue(0);
      Animated.spring(hudToastAnim, {
        toValue: 1,
        stiffness: 400,
        damping: 26,
        mass: 0.65,
        useNativeDriver: true,
      }).start();
    } else {
      hudToastAnim.setValue(0);
    }
  }, [hudToast, hudToastAnim]);

  return (
    <>
          {/* FLASH BURST FILL */}
          {flashBurst && <View pointerEvents="none" style={styles.flashBurstOverlay} />}

          {/* HALIDE / LEICA 3x3 OPTICAL COMPOSITION GRID */}
          <Animated.View
            pointerEvents="none"
            style={[styles.halideGridOverlay, { opacity: gridOpacityAnim }]}
          >
            <View style={[styles.halideGridV, { left: '33.33%' }]} />
            <View style={[styles.halideGridV, { left: '66.66%' }]} />
            <View style={[styles.halideGridH, { top: '33.33%' }]} />
            <View style={[styles.halideGridH, { top: '66.66%' }]} />

          </Animated.View>

          {/* 2. MODE-SPECIFIC LIVE VIEWFINDER OVERLAYS */}
          {!pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique && !reviewTechnique && (
            <>
              {/* FOOD: Pure full-frame unobstructed viewfinder (no square crop!) */}

              {/* BARCODE: Precision SVG Mask OLED cutout (extracted to BarcodeViewfinderOverlay) */}
              {scannerMode === 'barcode' && (
                <BarcodeViewfinderOverlay
                  frameW={frameW}
                  frameH={frameH}
                  topHudH={topHudH}
                  freeH={freeH}
                  barcodeW={barcodeW}
                  barcodeH={barcodeH}
                  scanLineAnim={scanLineAnim}
                  scanState={barcodeScanState}
                />
              )}

              {/* FORM SPLIT COMPARE: Phone = Live Top / Past Bottom; PC Web = Live Left / Past Right + Date Picker */}
              {isSplitCompareActive && matchingPosePrevPhoto && (() => {
                const splitH = Math.round((frameH - bottomDockH) * 0.52);
                const pastDateLabel = (matchingPosePrevPhoto.date || '').split('-').reverse().join('.');
                return (
                  <>
                    {/* Live "СЕЙЧАС" badge */}
                    <View
                      pointerEvents="none"
                      style={[
                        styles.splitNowBadge,
                        { top: (topHudBottom > 0 ? topHudBottom : topHudH) + 6, left: 12 },
                      ]}
                    >
                      <Text style={styles.splitBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Сейчас</Text>
                    </View>

                    {/* Past photo half */}
                    <View
                      style={
                        isWideDesktop
                          ? {
                              position: 'absolute',
                              top: 0,
                              bottom: 0,
                              right: 0,
                              width: '50%',
                              backgroundColor: MARBLE_BG,
                              borderLeftWidth: 1.5,
                              borderLeftColor: COLORS.neon,
                              overflow: 'hidden',
                              zIndex: 8,
                            }
                          : {
                              position: 'absolute',
                              top: splitH,
                              bottom: bottomDockH,
                              left: 0,
                              right: 0,
                              backgroundColor: MARBLE_BG,
                              borderTopWidth: 1.5,
                              borderTopColor: COLORS.neon,
                              overflow: 'hidden',
                              zIndex: 8,
                            }
                      }
                    >
                      <Image
                        source={{ uri: matchingPosePrevPhoto.dataUri }}
                        style={styles.splitPastImage}
                        resizeMode="cover"
                      />

                      <View
                        style={[
                          styles.splitPastTopBar,
                          isWideDesktop && { top: (topHudBottom > 0 ? topHudBottom : topHudH) + 6 },
                        ]}
                      >
                        <View style={styles.splitPastBadge}>
                          <Text style={styles.splitBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                            Прошлое: {pastDateLabel} ({matchingPosePrevPhoto.weight} кг)
                          </Text>
                        </View>
                      </View>

                      {allProgressPhotosSorted.length > 1 && (
                        <View
                          style={[
                            styles.splitDateStripWrap,
                            isWideDesktop && { bottom: bottomDockH + 54 },
                          ]}
                        >
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.splitDateStripContent}
                           keyboardShouldPersistTaps="handled">
                            {allProgressPhotosSorted.map((ph: any) => {
                              const active = ph.id === matchingPosePrevPhoto.id;
                              const shortDate = (ph.date || '').split('-').slice(1).reverse().join('.');
                              return (
                                <TouchableOpacity
                                  key={ph.id}
                                  style={[styles.splitDateChip, active && styles.splitDateChipActive]}
                                  onPress={() => setSelectedPastPhotoId(ph.id)}
                                  activeOpacity={0.82}
                                >
                                  <Text style={[styles.splitDateChipText, active && styles.splitDateChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                                    {shortDate}{ph.poseLabel ? ` — ${ph.poseLabel.split(' ')[0]}` : ''}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                  </>
                );
              })()}

              {/* FRIDGE: Full unobstructed frame (no overlay) */}
            </>
          )}

          {/* COUNTDOWN DISPLAY */}
          {countdown > 0 && (
            <View pointerEvents="none" style={styles.countdownWrap}>
              <Text style={styles.countdownText}>{countdown}</Text>
            </View>
          )}

          {/* 3. TOP BAR: Close | Meal or Pose selector | Tools menu + Flash */}
          <View
            style={styles.topHud}
            onLayout={(e) => {
              const b = Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
              if (b > 0 && b !== topHudBottom) setTopHudBottom(b);
            }}
          >
            <TouchableOpacity
              style={[styles.hudBtn, { width: 40, height: 40, borderRadius: 20, zIndex: 3 }]}
              onPress={pendingPhoto || reviewItems || reviewFridge || reviewFormAi ? resetToCamera : onClose}
              activeOpacity={0.8}
              accessibilityLabel="Закрыть"
            >
              <X size={20} color={MARBLE_TEXT} />
            </TouchableOpacity>

            <View
              pointerEvents="box-none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
              }}
            >
              {showMealSelector ? (
                <Animated.View style={{ opacity: pillOpacity, transform: [{ scale: pillScale }] }} pointerEvents={isMealMenuOpen ? 'none' : 'auto'}>
                  <TouchableOpacity
                    style={styles.mealTriggerPill}
                    onPress={() => {
                      hapticLight();
                      setShowToolsMenu(false);
                      setShowManualBarcode(false);
                      setShowPosePicker(false);
                      setShowMealPicker((v: boolean) => !v);
                    }}
                    activeOpacity={0.82}
                  >
                    {(() => {
                      const ActiveMealIcon = (MEAL_META[selectedMeal] || { icon: Sun }).icon;
                      return (
                        <View style={styles.mealTriggerIconBox}>
                          <ActiveMealIcon size={13} color="#EFECE6" strokeWidth={2.2} />
                        </View>
                      );
                    })()}
                    <Text style={styles.mealTriggerText} numberOfLines={1}>{activeMealLabel}</Text>
                    <Animated.View style={{ transform: [{ rotate: chevronRotate }] }}>
                      <ChevronDown size={13} color="#EFECE6" strokeWidth={2.4} />
                    </Animated.View>
                  </TouchableOpacity>
                </Animated.View>
              ) : scannerMode === 'form' && formSubMode !== 'video' && !pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique ? (
                <TouchableOpacity
                  style={styles.mealTriggerPill}
                  onPress={() => {
                    setShowToolsMenu(false);
                    setShowMealPicker(false);
                    setShowPosePicker((v: boolean) => !v);
                  }}
                  activeOpacity={0.82}
                >
                  <Text style={styles.mealTriggerText} numberOfLines={1}>
                    {formSubMode === 'ai'
                      ? `Оценка · ${activePose.shortLabel}`
                      : `${activePose.shortLabel} (${todayTakenPoseIds.size}/${WEEKLY_FORM_POSES.length})`}
                  </Text>
                  <ChevronDown size={14} color="#EFECE6" />
                </TouchableOpacity>
              ) : null}
            </View>

            {!pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique ? (
              <View style={{ position: 'relative', zIndex: 4, alignItems: 'flex-end' }}>
                <TouchableOpacity
                  style={[
                    styles.topToolsToggleBtn,
                    (quickToolsOpen || flashOn || showGrid || timerSec > 0) && styles.topToolsToggleBtnActive,
                  ]}
                  onPress={() => {
                    hapticLight();
                    setShowMealPicker(false);
                    setShowPosePicker(false);
                    setQuickToolsOpen((v) => !v);
                  }}
                  activeOpacity={0.82}
                  accessibilityLabel="Инструменты камеры"
                >
                  <MoreVertical size={17} color="#EFECE6" strokeWidth={2.1} />
                  {(flashOn || showGrid || timerSec > 0) && !quickToolsOpen && (
                    <View style={styles.topToolsDot} />
                  )}
                </TouchableOpacity>

                <Animated.View
                  pointerEvents={quickToolsOpen ? 'auto' : 'none'}
                  style={[
                    styles.topToolsTray,
                    {
                      opacity: quickToolsAnim,
                      transform: [
                        { translateY: quickToolsAnim.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) },
                        { scale: quickToolsAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
                      ],
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={[styles.thumbToolBtn, flashOn && styles.thumbToolBtnActive]}
                    onPress={() => { hapticLight(); handleToggleFlash(); }}
                    activeOpacity={0.8}
                    accessibilityLabel="Вспышка"
                  >
                    <Zap size={15} color={flashOn ? '#0A0B0D' : '#EFECE6'} strokeWidth={2} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.thumbToolBtn, showGrid && styles.thumbToolBtnActive]}
                    onPress={() => { hapticLight(); setShowGrid((v: boolean) => !v); }}
                    activeOpacity={0.8}
                    accessibilityLabel="Сетка 3×3"
                  >
                    <Grid size={14} color={showGrid ? '#0A0B0D' : '#EFECE6'} strokeWidth={2} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.thumbToolBtn, timerSec > 0 && styles.thumbToolBtnActive]}
                    onPress={() => {
                      hapticLight();
                      const cycle: TimerSeconds[] = [0, 3, 5, 10];
                      setTimerSec(cycle[(cycle.indexOf(timerSec) + 1) % cycle.length]);
                    }}
                    activeOpacity={0.8}
                    accessibilityLabel="Таймер"
                  >
                    {timerSec > 0 ? (
                      <Text style={{ color: '#0A0B0D', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{timerSec}с</Text>
                    ) : (
                      <Clock size={14} color="#EFECE6" strokeWidth={2} />
                    )}
                  </TouchableOpacity>
                </Animated.View>
              </View>
            ) : (
              <View style={{ width: 40, height: 40 }} />
            )}
          </View>

          {/* COMPACT MEAL DROPDOWN STRICTLY BELOW TOP BUTTON */}
          {mealMenuMounted && (
            <View style={styles.dropdownBackdropWrap} pointerEvents={isMealMenuOpen ? 'auto' : 'none'}>
              <Animated.View style={[styles.mealMenuScrim, { opacity: mealMenuAnim }]}>
                <TouchableOpacity
                  style={StyleSheet.absoluteFill}
                  activeOpacity={1}
                  onPress={() => {
                    hapticLight();
                    setShowMealPicker(false);
                  }}
                />
              </Animated.View>
              <Animated.View
                style={[
                  styles.compactMealMenu,
                  {
                    top: Math.max(8, (topHudBottom > 0 ? topHudBottom : topHudH) - 42),
                    opacity: mealMenuAnim,
                    transform: [{ translateY: menuTranslateY }, { scaleX: menuScaleX }, { scaleY: menuScaleY }],
                  },
                ]}
              >
                {MEAL_OPTIONS.map((m, idx) => {
                  const active = selectedMeal === m.id;
                  const meta = MEAL_META[m.id] || { icon: Sun, time: '' };
                  const MealIcon = meta.icon;
                  const rowAnim = mealRowAnims[idx] || mealMenuAnim;
                  const rowTranslateY = rowAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-6, 0],
                  });
                  return (
                    <Animated.View
                      key={m.id}
                      style={{ opacity: rowAnim, transform: [{ translateY: rowTranslateY }] }}
                    >
                      <TouchableOpacity
                        style={[
                          styles.compactMealRow,
                          active && styles.compactMealRowActive,
                        ]}
                        onPress={() => {
                          hapticLight();
                          setSelectedMeal(m.id);
                          setShowMealPicker(false);
                          setShowPosePicker(false);
                        }}
                        activeOpacity={0.78}
                      >
                        <View style={styles.compactMealLeft}>
                          <View style={[styles.compactMealIconBox, active && styles.compactMealIconBoxActive]}>
                            <MealIcon size={14} color={active ? '#EFECE6' : '#8E8E93'} strokeWidth={2.1} />
                          </View>
                          <View>
                            <Text style={[styles.compactMealText, active && styles.compactMealTextActive]}>
                              {m.label}
                            </Text>
                            <Text style={styles.compactMealTime}>{meta.time}</Text>
                          </View>
                        </View>
                        {active && (
                          <View style={styles.compactMealCheckPill}>
                            <AnimatedCheckMark size={13} color="#0A0B0D" strokeWidth={2.8} />
                          </View>
                        )}
                      </TouchableOpacity>
                    </Animated.View>
                  );
                })}
              </Animated.View>
            </View>
          )}

          {/* COMPACT POSE DROPDOWN STRICTLY BELOW TOP BUTTON (1-TO-1 WITH MEAL MENU) */}
          {poseMenuMounted && (
            <View style={styles.dropdownBackdropWrap} pointerEvents={isPoseMenuOpen ? 'auto' : 'none'}>
              <Animated.View style={[styles.mealMenuScrim, { opacity: poseMenuAnim }]}>
                <TouchableOpacity
                  style={StyleSheet.absoluteFill}
                  activeOpacity={1}
                  onPress={() => {
                    hapticLight();
                    setShowPosePicker(false);
                  }}
                />
              </Animated.View>
              <Animated.View
                style={[
                  styles.compactPoseMenu,
                  {
                    top: Math.max(8, (topHudBottom > 0 ? topHudBottom : topHudH) - 4),
                    maxHeight: Math.max(240, freeH - 20),
                    opacity: poseMenuAnim,
                    transform: [
                      { translateY: poseMenuAnim.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) },
                      { scale: poseMenuAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
                    ],
                  },
                ]}
              >
                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.compactPoseScrollContent}>
                  {WEEKLY_FORM_POSES.map((pose) => {
                    const active = selectedPoseId === pose.id;
                    const doneToday = todayTakenPoseIds.has(pose.id);
                    const shortCue = (pose.cue || '').split(/[.,—]/)[0].trim();
                    return (
                      <TouchableOpacity
                        key={pose.id}
                        style={[
                          styles.compactPoseRow,
                          active && styles.compactMealRowActive,
                        ]}
                        onPress={() => {
                          hapticLight();
                          setSelectedPoseId(pose.id);
                          setSelectedPastPhotoId(null);
                          setShowPosePicker(false);
                        }}
                        activeOpacity={0.82}
                      >
                        <View style={styles.compactMealLeft}>
                          <View style={[styles.compactPoseIconBox, active && styles.compactMealIconBoxActive]}>
                            <User size={15} color={active ? '#EFECE6' : '#8D95A5'} strokeWidth={2} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                            <Text style={[styles.compactMealText, active && styles.compactMealTextActive]} numberOfLines={1}>
                              {pose.label}
                            </Text>
                            <Text style={[styles.compactPoseCue, active && styles.compactPoseCueActive]} numberOfLines={1}>
                              {shortCue}
                            </Text>
                          </View>
                        </View>
                        {active ? (
                          <View style={styles.compactMealCheckPill}>
                            <AnimatedCheckMark size={13} color="#0A0B0D" strokeWidth={2.8} />
                          </View>
                        ) : doneToday ? (
                          <View style={styles.compactPoseDonePill}>
                            <Check size={12} color="#EFECE6" strokeWidth={2.5} />
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </Animated.View>
            </View>
          )}

          {/* COMPACT TOOLS MENU ANCHORED CLEANLY BELOW TOP BAR (FLASH + TIMER + ZOOM + NOTE) */}
          {showToolsMenu && !pendingPhoto && !reviewItems && !reviewFridge && !reviewFormAi && !reviewTechnique && !reviewTechnique && (
            <View style={styles.dropdownBackdropWrap}>
              <TouchableOpacity
                style={StyleSheet.absoluteFill}
                activeOpacity={1}
                onPress={() => setShowToolsMenu(false)}
              />
              <View
                style={[
                  styles.toolsPopover,
                  {
                    top: (topHudBottom > 0 ? topHudBottom : topHudH) - 2,
                    width: Math.min(frameW - 24, 340),
                  },
                ]}
              >
              <View style={styles.toolsRow}>
                <Text style={styles.toolsLabel}>Зум ({zoomLevel.toFixed(1).replace('.0', '')}×)</Text>
                <View style={styles.toolsPills}>
                  {([0.6, 1, 2, 5, 10] as number[]).map((z) => {
                    const active = Math.abs(zoomLevel - z) < 0.25;
                    return (
                      <TouchableOpacity
                        key={z}
                        style={[styles.toolChip, active && styles.toolChipActive]}
                        onPress={() => applyCameraZoom(z, true)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.toolChipText, active && styles.toolChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                          {z}×
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View
                style={styles.zoomSliderTrack}
                onLayout={(e) => {
                  sliderTrackWidthRef.current = Math.max(140, e.nativeEvent.layout.width);
                }}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={(e) => {
                  const r = Math.max(0, Math.min(1, e.nativeEvent.locationX / sliderTrackWidthRef.current));
                  applyCameraZoom(0.6 + r * 9.4, false);
                }}
                onResponderMove={(e) => {
                  const r = Math.max(0, Math.min(1, e.nativeEvent.locationX / sliderTrackWidthRef.current));
                  applyCameraZoom(0.6 + r * 9.4, false);
                }}
              >
                <View style={styles.zoomSliderBg} />
                <View
                  style={[
                    styles.zoomSliderFill,
                    { width: `${Math.round(((zoomLevel - 0.6) / 9.4) * 100)}%` },
                  ]}
                />
                <View
                  style={[
                    styles.zoomSliderThumb,
                    { left: `${Math.round(((zoomLevel - 0.6) / 9.4) * 100)}%` },
                  ]}
                />
              </View>

              {scannerMode === 'form' && latestProgressPhotoUri && (
                <TouchableOpacity
                  style={styles.ghostToggleRow}
                  onPress={() => setShowGhostOverlay((v: boolean) => !v)}
                  activeOpacity={0.8}
                >
                  {showGhostOverlay ? <Eye size={16} color={COLORS.neon} /> : <EyeOff size={16} color="#94A3B8" />}
                  <Text style={styles.ghostToggleText}>
                    {showGhostOverlay ? 'Прошлое фото поверх: ВКЛ' : 'Наложить прошлое фото для ракурса'}
                  </Text>
                </TouchableOpacity>
              )}

              <TextInput
                style={styles.noteInput}
                value={userNote}
                onChangeText={setUserNote}
                placeholder={scannerMode === 'form' ? 'Заметка к фото формы…' : 'Уточнение (вес, масло, состав)…'}
                placeholderTextColor="#86837A"
              />
              </View>
            </View>
          )}

          {/* HUD TOAST */}
          {hudToast && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.hudToastWrap,
                {
                  top: (topHudBottom > 0 ? topHudBottom : topHudH) + 8,
                  opacity: hudToastAnim,
                  transform: [
                    { translateY: hudToastAnim.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) },
                    { scale: hudToastAnim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
                  ],
                },
              ]}
            >
              <View style={styles.hudToastPill}>
                <Text style={styles.hudToastText}>{hudToast}</Text>
              </View>
            </Animated.View>
          )}

          {/* ERROR BANNER (TOP-ANCHORED GLASS ALERT WITH X DISMISS — NEVER BLOCKS FACE) */}
          {errorState && (
            <Animated.View
              style={[
                styles.errorCard,
                {
                  top: (topHudBottom > 0 ? topHudBottom : topHudH) + 12,
                  opacity: errorCardAnim,
                  transform: [
                    { translateY: errorCardAnim.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
                    { scale: errorCardAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
                  ],
                },
              ]}
            >
              <View style={styles.errorHeaderRow}>
                <View style={styles.errorIconBadge}>
                  <AlertCircle size={14} color="#FF6B6B" />
                </View>
                <Text style={styles.errorText} numberOfLines={2}>
                  {String(errorState.message || '').replace(/^Ошибка AI:\s*/i, '')}
                </Text>
                <TouchableOpacity
                  style={styles.errorCloseBtn}
                  onPress={() => {
                    hapticLight();
                    setErrorState(null);
                  }}
                  hitSlop={8}
                  activeOpacity={0.75}
                  accessibilityLabel="Закрыть уведомление"
                >
                  <X size={14} color="rgba(255,255,255,0.78)" />
                </TouchableOpacity>
              </View>
              <View style={styles.errorActionsRow}>
                {errorState.kind === 'barcode_not_found' && (
                  <>
                    <TouchableOpacity
                      style={styles.errorOutlineBtn}
                      onPress={() => {
                        setErrorState(null);
                        setPendingPhoto(null);
                        setShowManualBarcode(true);
                      }}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.errorOutlineText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>Ввести код</Text>
                    </TouchableOpacity>
                    {pendingPhoto && (
                      <TouchableOpacity
                        style={styles.errorSolidBtn}
                        onPress={() => {
                          setScannerMode('food');
                          setErrorState(null);
                          void runAnalysisOnPendingPhoto('food');
                        }}
                        activeOpacity={0.84}
                      >
                        <Text style={styles.errorSolidText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>Снять как блюдо</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
                {(errorState.kind === 'offline' || errorState.kind === 'ai') && pendingPhoto && (
                  <>
                    <TouchableOpacity style={styles.errorOutlineBtn} onPress={resetToCamera} activeOpacity={0.82}>
                      <Text style={styles.errorOutlineText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.74}>Переснять</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.errorSolidBtn}
                      onPress={() => void runAnalysisOnPendingPhoto()}
                      activeOpacity={0.84}
                    >
                      <Text style={styles.errorSolidText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.74}>Повторить</Text>
                    </TouchableOpacity>
                  </>
                )}
                {errorState.kind === 'camera' && (
                  <TouchableOpacity style={styles.errorSolidBtn} onPress={() => void handleGalleryPress()} activeOpacity={0.84}>
                    <Text style={styles.errorSolidText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Выбрать из галереи</Text>
                  </TouchableOpacity>
                )}
              </View>
            </Animated.View>
          )}

    </>
  );
});
