import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Plus,
  RotateCcw,
  ScanEye,
  Send,
  Sliders,
  Target,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  COLORS,
  getSelectedContour,
  useThemeStyles,
} from '../constants/theme';
import { useSheetAnimation } from './ScreenReveal';
import { UserProfile } from '../types';
import {
  AI_IMAGE_PROFILES,
  prepareDataUrlForAi,
} from '../utils/imagePrep';
import {
  analyzePhysiqueFormWithGemini,
  askScannerFollowUpWithGemini,
  DEFAULT_FORM_CHECK_PROMPT,
  FormCheckResult,
  humanizeAiError,
  loadGeminiApiKey,
  loadGeminiModel,
} from '../utils/geminiNutrition';
import { createFormCheckStyles } from './formCheck/styles';

const MAX_FORM_PHOTOS = 10;

const QUICK_TASK_PRESETS = [
  'V-конус и верх',
  'Оценка % жира',
  'Симметрия',
  'Отстающие зоны',
];

interface PickedFormPhoto {
  id: string;
  uri: string;
  base64: string;
  mimeType: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  profile: UserProfile;
}

function makePhotoId(): string {
  return `fp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export default function FormCheckModal({ visible, onClose, profile }: Props) {
  const styles = useThemeStyles(createFormCheckStyles);
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const sheetAnim = useSheetAnimation(visible, { slideOffset: 28, onDismiss: onClose });

  const [photos, setPhotos] = useState<PickedFormPhoto[]>([]);
  const [userNote, setUserNote] = useState('');
  const [customPrompt, setCustomPrompt] = useState(DEFAULT_FORM_CHECK_PROMPT);
  const [showPromptBox, setShowPromptBox] = useState(false);

  const [loading, setLoading] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<FormCheckResult | null>(null);
  const [viewMode, setViewMode] = useState<'compact' | 'detailed'>('compact');

  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpAnswer, setFollowUpAnswer] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const webInputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setLoading(false);
    }
  }, [visible]);

  if (!sheetAnim.mounted) return null;

  const isWideViewport = winWidth >= 520;
  const responsiveSheetStyle = isWideViewport
    ? {
        width: Math.min(430, winWidth - 28),
        maxHeight: Math.min(780, winHeight - 40),
        borderRadius: 26,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: COLORS.borderStrong,
      }
    : {
        width: '100%' as const,
        maxHeight: Math.round(winHeight * 0.9),
      };

  const handlePickWebFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_FORM_PHOTOS - photos.length;
    if (remaining <= 0) return;
    const files = Array.from(fileList).slice(0, remaining);
    const added: PickedFormPhoto[] = [];
    for (const file of files) {
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read error'));
          reader.readAsDataURL(file);
        });
        if (!dataUrl) continue;
        const prep = await prepareDataUrlForAi(
          dataUrl,
          AI_IMAGE_PROFILES.form.maxLongEdge,
          AI_IMAGE_PROFILES.form.quality
        );
        added.push({
          id: makePhotoId(),
          uri: prep.uri,
          base64: prep.base64,
          mimeType: prep.mimeType || 'image/jpeg',
        });
      } catch {}
    }
    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added].slice(0, MAX_FORM_PHOTOS));
      setErrorMsg('');
    }
  };

  const handlePickGallery = async () => {
    const remaining = MAX_FORM_PHOTOS - photos.length;
    if (remaining <= 0) {
      setErrorMsg(`Максимум ${MAX_FORM_PHOTOS} фото за одну оценку.`);
      return;
    }
    setErrorMsg('');
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = true;
        input.onchange = () => {
          void handlePickWebFiles(input.files);
        };
        webInputRef.current = input;
        input.click();
      }
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg('Нет доступа к галерее. Разреши доступ в настройках телефона.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: (ImagePicker as any).MediaType?.Images
          ? ['images']
          : (ImagePicker as any).MediaTypeOptions?.Images,
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.82,
        base64: true,
      });
      if (!res.canceled && Array.isArray(res.assets) && res.assets.length > 0) {
        const added: PickedFormPhoto[] = [];
        for (const asset of res.assets.slice(0, remaining)) {
          let b64 = asset.base64 || '';
          if (!b64 && asset.uri) {
            b64 = await FileSystem.readAsStringAsync(asset.uri, {
              encoding: FileSystem.EncodingType.Base64,
            });
          }
          if (b64) {
            added.push({
              id: makePhotoId(),
              uri: asset.uri,
              base64: b64,
              mimeType: asset.mimeType || 'image/jpeg',
            });
          }
        }
        if (added.length > 0) {
          setPhotos((prev) => [...prev, ...added].slice(0, MAX_FORM_PHOTOS));
        }
      }
    } catch (err: any) {
      setErrorMsg(humanizeAiError(err?.message || 'Не удалось выбрать фото'));
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleTogglePreset = (preset: string) => {
    setUserNote((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return preset;
      if (trimmed.toLowerCase().includes(preset.toLowerCase())) return trimmed;
      return `${trimmed}, ${preset.toLowerCase()}`;
    });
  };

  const handleRunAnalysis = async () => {
    if (loading) {
      abortRef.current?.abort();
      abortRef.current = null;
      setLoading(false);
      setProgressMsg('');
      return;
    }
    if (photos.length === 0) {
      setErrorMsg('Выбери хотя бы 1 фото из галереи.');
      return;
    }
    setErrorMsg('');
    setFollowUpAnswer('');
    setLoading(true);
    setProgressMsg('Подготовка фото…');
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    abortRef.current = ctrl;
    try {
      const [apiKey, model] = await Promise.all([loadGeminiApiKey(), loadGeminiModel()]);
      const first = photos[0];
      const extras = photos.slice(1, MAX_FORM_PHOTOS).map((p) => ({
        base64: p.base64,
        mimeType: p.mimeType,
      }));
      const res = await analyzePhysiqueFormWithGemini({
        apiKey,
        preferredModel: model,
        imageBase64: first.base64,
        imageMimeType: first.mimeType,
        extraImages: extras.length > 0 ? extras : undefined,
        userNote: userNote.trim() || undefined,
        customPrompt: customPrompt.trim() || DEFAULT_FORM_CHECK_PROMPT,
        profile: {
          weight: profile.weight || 75,
          height: profile.height || 178,
          goal: profile.goal || 'recomp',
        },
        signal: ctrl?.signal,
        onProgress: (msg) => setProgressMsg(msg),
      });
      setResult(res);
    } catch (err: any) {
      setErrorMsg(humanizeAiError(err?.message || 'Ошибка анализа формы'));
    } finally {
      abortRef.current = null;
      setLoading(false);
      setProgressMsg('');
    }
  };

  const handleSendFollowUp = async () => {
    const q = followUpInput.trim();
    if (!q || !result || followUpLoading) return;
    setFollowUpLoading(true);
    setErrorMsg('');
    try {
      const [apiKey, model] = await Promise.all([loadGeminiApiKey(), loadGeminiModel()]);
      const ctx = [
        `Оценка: ${result.score}/100, жир: ${result.bodyFatEstimate}.`,
        `Вердикт: ${result.verdictTitle}.`,
        `Сильные зоны: ${result.strengths.join(', ')}.`,
        `Приоритеты: ${result.focusAreas.join(', ')}.`,
        result.detailedBreakdown ? `Детали: ${result.detailedBreakdown}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      const resp = await askScannerFollowUpWithGemini({
        apiKey,
        preferredModel: model,
        mode: 'form',
        scanContext: ctx,
        question: q,
      });
      setFollowUpAnswer(resp.answer);
      setFollowUpInput('');
    } catch (err: any) {
      setErrorMsg(humanizeAiError(err?.message || 'Не удалось получить ответ'));
    } finally {
      setFollowUpLoading(false);
    }
  };

  const renderMetricBar = (label: string, val: number, tint: string) => {
    const pct = Math.max(10, Math.min(100, val * 10));
    return (
      <View style={styles.metricRow} key={label}>
        <View style={styles.metricTopRow}>
          <Text style={styles.metricLabel}>{label}</Text>
          <Text style={[styles.metricVal, { color: tint }]}>{val}/10</Text>
        </View>
        <View style={styles.metricTrack}>
          <View style={[styles.metricFill, { width: `${pct}%`, backgroundColor: tint }]} />
        </View>
      </View>
    );
  };

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1 }, sheetAnim.backdropStyle]}>
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

          <Animated.View style={[styles.sheet, responsiveSheetStyle, sheetAnim.sheetStyle]}>
            <View style={styles.grabberWrap} {...sheetAnim.dragHandleHandlers}>
              <View style={styles.grabber} />
            </View>

            <View style={styles.header}>
              <View style={styles.headerIcon}>
                <ScanEye size={16} color={COLORS.neon} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Оценка формы
                </Text>
                <Text style={styles.headerSub} numberOfLines={1}>
                  {profile.weight}{'\u00A0'}кг · {profile.height}{'\u00A0'}см · до {MAX_FORM_PHOTOS} фото из галереи
                </Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* GALLERY-ONLY UPLOAD CARD */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.sectionLabel}>ФОТОГРАФИИ ИЗ ГАЛЕРЕИ</Text>
                  <View style={styles.cardHeaderRight}>
                    {photos.length > 0 && (
                      <TouchableOpacity
                        style={styles.clearMiniBtn}
                        onPress={() => setPhotos([])}
                        activeOpacity={0.8}
                        hitSlop={6}
                      >
                        <Trash2 size={12} color={COLORS.danger} />
                      </TouchableOpacity>
                    )}

                  </View>
                </View>

                {photos.length === 0 ? (
                  <TouchableOpacity
                    style={styles.dropzone}
                    onPress={handlePickGallery}
                    activeOpacity={0.82}
                  >
                    <View style={styles.dropzoneIcon}>
                      <ImagePlus size={18} color={COLORS.neon} />
                    </View>
                    <Text
                      style={styles.dropzoneTitle}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.88}
                    >
                      Выбрать фото из галереи
                    </Text>
                    <Text style={styles.dropzoneSub}>
                      Анфас, спина, профиль, позирование
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.thumbStrip}
                  >
                    {photos.map((p, idx) => (
                      <View key={p.id} style={styles.thumbWrap}>
                        <Image source={{ uri: p.uri }} style={styles.thumbImg} />
                        <View style={styles.thumbIdxBadge}>
                          <Text style={styles.thumbIdxText}>#{idx + 1}</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.thumbRemoveBtn}
                          onPress={() => handleRemovePhoto(p.id)}
                          hitSlop={6}
                        >
                          <X size={11} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    ))}

                    {photos.length < MAX_FORM_PHOTOS && (
                      <TouchableOpacity
                        style={styles.addMoreTile}
                        onPress={handlePickGallery}
                        activeOpacity={0.8}
                      >
                        <Plus size={18} color={COLORS.neon} />
                        <Text style={styles.addMoreText} numberOfLines={1}>
                          Ещё
                        </Text>
                      </TouchableOpacity>
                    )}
                  </ScrollView>
                )}
              </View>

              {/* TASK / CONTEXT + QUICK PRESETS + PROMPT */}
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>ЗАДАЧА ИЛИ КОНТЕКСТ</Text>
                <View style={styles.presetWrap}>
                  {QUICK_TASK_PRESETS.map((preset) => {
                    const active = userNote.toLowerCase().includes(preset.toLowerCase());
                    return (
                      <TouchableOpacity
                        key={preset}
                        style={[styles.presetChip, active && [styles.presetChipActive, getSelectedContour()]]}
                        onPress={() => handleTogglePreset(preset)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[styles.presetChipText, active && styles.presetChipTextActive]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                        >
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TextInput
                  style={styles.noteInput}
                  value={userNote}
                  onChangeText={setUserNote}
                  placeholder="Например: после зала, свет сверху, оцени верх груди и дельты..."
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                />

                <TouchableOpacity
                  style={styles.promptToggleRow}
                  onPress={() => setShowPromptBox((v) => !v)}
                  activeOpacity={0.8}
                >
                  <Sliders size={13} color={COLORS.cyan} />
                  <Text style={styles.promptToggleText} numberOfLines={1}>
                    {showPromptBox ? 'Скрыть промпт оценки' : 'Промпт оценки (под любые задачи)'}
                  </Text>
                  {showPromptBox ? (
                    <ChevronUp size={14} color={COLORS.textSecondary} />
                  ) : (
                    <ChevronDown size={14} color={COLORS.textSecondary} />
                  )}
                </TouchableOpacity>

                {showPromptBox && (
                  <View style={styles.promptBox}>
                    <TextInput
                      style={styles.promptInput}
                      value={customPrompt}
                      onChangeText={setCustomPrompt}
                      multiline
                      placeholderTextColor={COLORS.textMuted}
                    />
                    <TouchableOpacity
                      style={styles.resetPromptBtn}
                      onPress={() => setCustomPrompt(DEFAULT_FORM_CHECK_PROMPT)}
                      activeOpacity={0.8}
                    >
                      <RotateCcw size={12} color={COLORS.cyan} />
                      <Text style={styles.resetPromptText} numberOfLines={1}>
                        Сбросить на эталонный
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* SINGLE PRIMARY CTA */}
              <TouchableOpacity
                style={[
                  styles.runBtn,
                  loading && styles.runBtnCancel,
                  photos.length === 0 && !loading && styles.runBtnIdle,
                ]}
                onPress={handleRunAnalysis}
                activeOpacity={0.85}
              >
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color={COLORS.danger} />
                    <Text
                      style={[styles.runBtnText, { color: COLORS.danger }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {progressMsg ? `Отменить · ${progressMsg}` : 'Отменить анализ'}
                    </Text>
                  </>
                ) : (
                  <>
                    <Target size={15} color={COLORS.onAccent} />
                    <Text
                      style={styles.runBtnText}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {photos.length > 0
                        ? `Оценить форму (${photos.length}\u00A0фото)`
                        : 'Оценить форму'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {!!errorMsg && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              )}

              {/* RESULT WITH COMPACT / DETAILED TOGGLE */}
              {result && (
                <View style={styles.resultWrap}>
                  <View style={styles.modeSwitchRow}>
                    <TouchableOpacity
                      style={[
                        styles.modeTab,
                        viewMode === 'compact' && [styles.modeTabActive, getSelectedContour()],
                      ]}
                      onPress={() => setViewMode('compact')}
                      activeOpacity={0.82}
                    >
                      <Text
                        style={[
                          styles.modeTabText,
                          viewMode === 'compact' && styles.modeTabTextActive,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        Свёрнутый
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.modeTab,
                        viewMode === 'detailed' && [styles.modeTabActive, getSelectedContour()],
                      ]}
                      onPress={() => setViewMode('detailed')}
                      activeOpacity={0.82}
                    >
                      <Text
                        style={[
                          styles.modeTabText,
                          viewMode === 'detailed' && styles.modeTabTextActive,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        Развёрнутый
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                      <View style={styles.scoreBadge}>
                        <Text style={styles.scoreValue}>{result.score}</Text>
                        <Text style={styles.scoreDenom}>/100</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.verdictTitle}>{result.verdictTitle}</Text>
                        <View style={styles.metaPillsRow}>
                          <View style={styles.metaPill}>
                            <Text
                              style={styles.metaPillText}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.84}
                            >
                              Жир ~{result.bodyFatEstimate}
                            </Text>
                          </View>
                          <View style={styles.metaPill}>
                            <Text style={styles.metaPillText} numberOfLines={1}>
                              {result.modelUsed}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={styles.metricsBox}>
                      {renderMetricBar('V-конус и пропорции', result.vTaperScore, COLORS.neon)}
                      {renderMetricBar('Симметрия и баланс', result.symmetryScore, COLORS.cyan)}
                      {renderMetricBar('Рельеф и плотность', result.definitionScore, COLORS.success)}
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.sectionMiniTitle}>Сильные стороны</Text>
                    <View style={styles.chipWrap}>
                      {result.strengths.map((s, idx) => (
                        <View key={`s_${idx}`} style={styles.chipGood}>
                          <CheckCircle2 size={12} color={COLORS.success} />
                          <Text style={styles.chipGoodText}>{s}</Text>
                        </View>
                      ))}
                    </View>

                    <Text style={[styles.sectionMiniTitle, { marginTop: 8 }]}>Приоритеты роста</Text>
                    <View style={styles.chipWrap}>
                      {result.focusAreas.map((f, idx) => (
                        <View key={`f_${idx}`} style={styles.chipFocus}>
                          <Target size={12} color={COLORS.neon} />
                          <Text style={styles.chipFocusText}>{f}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.sectionMiniTitle}>Короткий план действий</Text>
                    <View style={styles.tipItem}>
                      <Text style={styles.tipTag}>СОХРАНИТЬ</Text>
                      <Text style={styles.tipBody}>{result.keepTip}</Text>
                    </View>
                    <View style={styles.tipItem}>
                      <Text style={[styles.tipTag, { color: COLORS.neon }]}>УЛУЧШИТЬ</Text>
                      <Text style={styles.tipBody}>{result.improveTip}</Text>
                    </View>
                    <View style={[styles.tipItem, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                      <Text style={[styles.tipTag, { color: COLORS.cyan }]}>ПИТАНИЕ</Text>
                      <Text style={styles.tipBody}>{result.nutritionTip}</Text>
                    </View>
                  </View>

                  {viewMode === 'detailed' && (
                    <>
                      {Array.isArray(result.zoneRatings) && result.zoneRatings.length > 0 && (
                        <View style={styles.card}>
                          <Text style={styles.sectionMiniTitle}>Оценка по видимым зонам</Text>
                          {result.zoneRatings.map((z, idx) => (
                            <View
                              key={`${z.zone}_${idx}`}
                              style={[
                                styles.zoneRow,
                                idx === (result.zoneRatings?.length || 1) - 1 && {
                                  borderBottomWidth: 0,
                                  paddingBottom: 0,
                                },
                              ]}
                            >
                              <View style={styles.zoneHeadRow}>
                                <Text style={styles.zoneName}>{z.zone}</Text>
                                <View style={styles.zoneScorePill}>
                                  <Text style={styles.zoneScoreText}>{z.score}/10</Text>
                                </View>
                              </View>
                              <Text style={styles.zoneComment}>{z.comment}</Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {!!result.detailedBreakdown && (
                        <View style={styles.card}>
                          <Text style={styles.sectionMiniTitle}>Полный разбор тренера</Text>
                          <Text style={styles.detailedText}>{result.detailedBreakdown}</Text>
                        </View>
                      )}

                      <View style={styles.card}>
                        <Text style={styles.sectionMiniTitle}>Уточнить по этому разбору</Text>
                        <View style={styles.followUpRow}>
                          <TextInput
                            style={styles.followUpInput}
                            value={followUpInput}
                            onChangeText={setFollowUpInput}
                            placeholder="Например: сколько подходов добавить на верх груди?"
                            placeholderTextColor={COLORS.textMuted}
                          />
                          <TouchableOpacity
                            style={styles.followUpBtn}
                            onPress={handleSendFollowUp}
                            disabled={followUpLoading || !followUpInput.trim()}
                            activeOpacity={0.82}
                          >
                            {followUpLoading ? (
                              <ActivityIndicator size="small" color={COLORS.onAccent} />
                            ) : (
                              <Send size={14} color={COLORS.onAccent} />
                            )}
                          </TouchableOpacity>
                        </View>
                        {!!followUpAnswer && (
                          <View style={styles.followUpAnswerBox}>
                            <Text style={styles.detailedText}>{followUpAnswer}</Text>
                          </View>
                        )}
                      </View>
                    </>
                  )}
                </View>
              )}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}
