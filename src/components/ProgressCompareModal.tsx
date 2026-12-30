import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ArrowLeftRight, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { COLORS, FONTS, getIconCircleStyle, getSheetContour, getSheetGrabberStyle, useThemeStyles } from '../constants/theme';
import { useSheetAnimation } from './ScreenReveal';
import { FadeInImage } from './FadeInImage';
import { BodyMeasurementsEntry, ProgressPhotoEntry } from '../types';

interface Props {
  visible: boolean;
  photos: ProgressPhotoEntry[];
  measurementsHistory?: BodyMeasurementsEntry[];
  onClose: () => void;
}

function findClosestMeasurement(
  list: BodyMeasurementsEntry[],
  targetDate: string
): BodyMeasurementsEntry | null {
  if (!list.length) return null;
  const targetMs = new Date(`${targetDate}T12:00:00`).getTime();
  let best = list[0];
  let bestDiff = Math.abs(new Date(`${list[0].date}T12:00:00`).getTime() - targetMs);
  for (const item of list) {
    const diff = Math.abs(new Date(`${item.date}T12:00:00`).getTime() - targetMs);
    if (diff < bestDiff) {
      best = item;
      bestDiff = diff;
    }
  }
  // Only match within 21 days so we never show unrelated stale numbers
  return bestDiff <= 21 * 86400000 ? best : null;
}

function formatDateRu(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0].slice(2)}` : iso;
}

export const ProgressCompareModal: React.FC<Props> = ({
  visible,
  photos,
  measurementsHistory = [],
  onClose,
}) => {
  const styles = useThemeStyles(createStyles);

  // Chronological oldest -> newest
  const sortedPhotos = useMemo(
    () => [...photos].sort((a, b) => a.date.localeCompare(b.date)),
    [photos]
  );

  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(Math.max(0, sortedPhotos.length - 1));

  useEffect(() => {
    if (visible && sortedPhotos.length >= 2) {
      setLeftIdx(0);
      setRightIdx(sortedPhotos.length - 1);
    }
  }, [visible, sortedPhotos.length]);

  const leftPhoto = sortedPhotos[leftIdx] || sortedPhotos[0];
  const rightPhoto = sortedPhotos[rightIdx] || sortedPhotos[sortedPhotos.length - 1];

  const deltas = useMemo(() => {
    if (!leftPhoto || !rightPhoto) return null;
    const daysDiff = Math.round(
      (new Date(`${rightPhoto.date}T12:00:00`).getTime() -
        new Date(`${leftPhoto.date}T12:00:00`).getTime()) /
        86400000
    );
    const weightDelta = Number(((rightPhoto.weight || 0) - (leftPhoto.weight || 0)).toFixed(1));
    const mLeft = findClosestMeasurement(measurementsHistory, leftPhoto.date);
    const mRight = findClosestMeasurement(measurementsHistory, rightPhoto.date);

    const metricRows: { label: string; before: number; after: number; delta: number; unit: string }[] = [
      {
        label: 'Вес тела',
        before: leftPhoto.weight,
        after: rightPhoto.weight,
        delta: weightDelta,
        unit: 'кг',
      },
    ];

    if (mLeft && mRight) {
      const pairs: [keyof BodyMeasurementsEntry, string][] = [
        ['waist', 'Талия'],
        ['chest', 'Грудь'],
        ['shoulders', 'Плечи'],
        ['biceps', 'Бицепс'],
      ];
      pairs.forEach(([key, label]) => {
        const vL = Number(mLeft[key]);
        const vR = Number(mRight[key]);
        if (Number.isFinite(vL) && Number.isFinite(vR) && vL > 0 && vR > 0) {
          metricRows.push({
            label,
            before: vL,
            after: vR,
            delta: Number((vR - vL).toFixed(1)),
            unit: 'см',
          });
        }
      });
    }

    return { daysDiff, weightDelta, metricRows };
  }, [leftPhoto, rightPhoto, measurementsHistory]);

  const sheetAnim = useSheetAnimation(visible && sortedPhotos.length >= 2 && !!leftPhoto && !!rightPhoto, { slideOffset: 28, onDismiss: onClose });
  if (!sheetAnim.mounted || sortedPhotos.length < 2 || !leftPhoto || !rightPhoto) return null;

  return (
    <Modal statusBarTranslucent visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, sheetAnim.backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, sheetAnim.sheetStyle]}>
          <View style={{ paddingTop: 6, paddingBottom: 4 }} {...sheetAnim.dragHandleHandlers}>
            <View style={styles.grabber} />
          </View>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <ArrowLeftRight size={16} color={COLORS.gold} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Сравнение До / После</Text>
              <Text style={styles.sub}>
                {deltas ? `Интервал: ${Math.abs(deltas.daysDiff)} дн.` : 'Выбери две даты для сравнения'}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.75}>
              <X size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Side-by-Side Frames */}
            <View style={styles.compareRow}>
              {/* LEFT (BEFORE) */}
              <View style={styles.photoCol}>
                <View style={styles.frameWrap}>
                  <FadeInImage source={{ uri: leftPhoto.dataUri }} style={styles.photoImg} resizeMode="cover" />
                  <View style={styles.tagPill}>
                    <Text style={styles.tagPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>ДО</Text>
                  </View>
                </View>
                <View style={styles.dateNav}>
                  <TouchableOpacity
                    style={[styles.navBtn, leftIdx <= 0 && styles.navBtnDisabled]}
                    disabled={leftIdx <= 0}
                    onPress={() => setLeftIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={14} color={COLORS.textPrimary} />
                  </TouchableOpacity>
                  <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={styles.dateTxt}>{formatDateRu(leftPhoto.date)}</Text>
                    <Text style={styles.weightTxt}>{leftPhoto.weight} кг</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.navBtn, leftIdx >= sortedPhotos.length - 1 && styles.navBtnDisabled]}
                    disabled={leftIdx >= sortedPhotos.length - 1}
                    onPress={() => setLeftIdx((i) => Math.min(sortedPhotos.length - 1, i + 1))}
                  >
                    <ChevronRight size={14} color={COLORS.textPrimary} />
                  </TouchableOpacity>
                </View>
                {leftPhoto.note ? (
                  <Text style={styles.noteTxt} numberOfLines={1}>
                    {leftPhoto.note}
                  </Text>
                ) : null}
              </View>

              {/* RIGHT (AFTER) */}
              <View style={styles.photoCol}>
                <View style={[styles.frameWrap, styles.frameWrapAfter]}>
                  <FadeInImage source={{ uri: rightPhoto.dataUri }} style={styles.photoImg} resizeMode="cover" />
                  <View style={[styles.tagPill, styles.tagPillAfter]}>
                    <Text style={[styles.tagPillText, { color: COLORS.gold }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>После</Text>
                  </View>
                </View>
                <View style={styles.dateNav}>
                  <TouchableOpacity
                    style={[styles.navBtn, rightIdx <= 0 && styles.navBtnDisabled]}
                    disabled={rightIdx <= 0}
                    onPress={() => setRightIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={14} color={COLORS.textPrimary} />
                  </TouchableOpacity>
                  <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={styles.dateTxt}>{formatDateRu(rightPhoto.date)}</Text>
                    <Text style={[styles.weightTxt, { color: COLORS.gold }]}>{rightPhoto.weight} кг</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.navBtn, rightIdx >= sortedPhotos.length - 1 && styles.navBtnDisabled]}
                    disabled={rightIdx >= sortedPhotos.length - 1}
                    onPress={() => setRightIdx((i) => Math.min(sortedPhotos.length - 1, i + 1))}
                  >
                    <ChevronRight size={14} color={COLORS.textPrimary} />
                  </TouchableOpacity>
                </View>
                {rightPhoto.note ? (
                  <Text style={styles.noteTxt} numberOfLines={1}>
                    {rightPhoto.note}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Delta Telemetry Table */}
            {deltas && (
              <View style={styles.deltaBox}>
                <Text style={styles.deltaEyebrow}>Изменения за период</Text>
                {deltas.metricRows.map((row, idx) => (
                  <View
                    key={row.label}
                    style={[styles.deltaRow, idx < deltas.metricRows.length - 1 && styles.deltaRowBorder]}
                  >
                    <Text style={styles.deltaName}>{row.label}</Text>
                    <Text style={styles.deltaValues}>
                      {row.before} → {row.after} {row.unit}
                    </Text>
                    <View
                      style={[
                        styles.deltaChip,
                        {
                          backgroundColor:
                            row.delta === 0
                              ? 'rgba(148,163,184,0.12)'
                              : row.delta > 0
                              ? 'rgba(16,185,129,0.14)'
                              : COLORS.neonDim,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.deltaChipText,
                          {
                            color:
                              row.delta === 0
                                ? '#94A3B8'
                                : row.delta > 0
                                ? COLORS.success
                                : COLORS.cyan,
                          },
                        ]}
                      >
                        {row.delta > 0 ? `+${row.delta}` : row.delta} {row.unit}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const createStyles = () => {
  const isLightTheme =
    String(COLORS.bgDeep || '').toLowerCase().startsWith('#f') ||
    String(COLORS.bgDeep || '').toLowerCase().startsWith('#e');
  const solidSheetBg = COLORS.bgSheet;
  const solidCardBg = COLORS.bgCard;
  const solidInputBg = COLORS.bgInput;

  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlay,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    sheet: {
      width: '100%',
      maxWidth: 392,
      maxHeight: '88%',
      backgroundColor: solidSheetBg,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      ...getSheetContour(false),
      overflow: 'hidden',
    },
    grabber: {
      ...getSheetGrabberStyle(),
      marginTop: 10,
      marginBottom: 4,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    headerIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: 'rgba(229, 192, 123, 0.14)',
      borderWidth: 1,
      borderColor: 'rgba(229, 192, 123, 0.30)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      color: COLORS.textPrimary,
      fontSize: 16,
      fontWeight: '700',
      fontFamily: FONTS.sans,
    },
    sub: {
      color: '#8896AE',
      fontSize: 11,
      marginTop: 1,
    },
    closeBtn: {
      ...getIconCircleStyle(36),
    },
    body: {
      padding: 16,
      paddingBottom: 28,
      gap: 14,
    },
    compareRow: {
      flexDirection: 'row',
      gap: 10,
    },
    photoCol: {
      flex: 1,
      gap: 6,
    },
    frameWrap: {
      aspectRatio: 3 / 4,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: solidCardBg,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    frameWrapAfter: {
      borderColor: 'rgba(229, 192, 123, 0.36)',
    },
    photoImg: {
      width: '100%',
      height: '100%',
    },
    tagPill: {
      position: 'absolute',
      top: 8,
      left: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: COLORS.bgInput,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    tagPillAfter: {
      borderColor: 'rgba(229, 192, 123, 0.45)',
    },
    tagPillText: {
      color: COLORS.textPrimary,
      fontSize: 10.5,
      fontWeight: '600',
      letterSpacing: 0.7,
    },
    dateNav: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: solidCardBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      padding: 4,
    },
    navBtn: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: solidInputBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navBtnDisabled: {
      opacity: 0.3,
    },
    dateTxt: {
      color: COLORS.textPrimary,
      fontSize: 11.5,
      fontWeight: '600',
    },
    weightTxt: {
      color: COLORS.cyan,
      fontSize: 10.5,
      fontWeight: '600',
    },
    noteTxt: {
      color: COLORS.textMuted,
      fontSize: 10.5,
      textAlign: 'center',
    },
    deltaBox: {
      backgroundColor: solidCardBg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      overflow: 'hidden',
    },
    deltaEyebrow: {
      color: COLORS.textMuted,
      fontSize: 10,
      fontWeight: '600',
      letterSpacing: 0.8,
      paddingHorizontal: 13,
      paddingTop: 11,
      paddingBottom: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    deltaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 13,
      paddingVertical: 10,
      gap: 8,
    },
    deltaRowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    deltaName: {
      flex: 1,
      color: COLORS.textPrimary,
      fontSize: 12.5,
      fontWeight: '600',
    },
    deltaValues: {
      color: '#8896AE',
      fontSize: 11.5,
      fontWeight: '600',
    },
    deltaChip: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    deltaChipText: {
      fontSize: 11,
      fontWeight: '600',
    },
  });
};
