import React from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ArrowLeftRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Ruler,
  Trash2,
  X,
} from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { FORM_PHOTO_GUIDE_NOTE, WEEKLY_FORM_POSES } from '../../constants/formPoses';
import { FadeInImage } from '../../components/FadeInImage';
import { BodyMeasurementsEntry, ProgressPhotoEntry, UserProfile } from '../../types';
import { MEAS_FIELDS, MeasKey } from './helpers';

export interface BodyTabSectionProps {
  activeProfile: UserProfile;
  styles: any;
  latestMeas: BodyMeasurementsEntry | undefined;
  prevMeas: BodyMeasurementsEntry | undefined;
  sortedMeasurements: { m: BodyMeasurementsEntry; idx: number }[];
  editingMeasKey: MeasKey | null;
  editingMeasVal: string;
  setEditingMeasKey: (key: MeasKey | null) => void;
  setEditingMeasVal: (val: string) => void;
  handleOpenMeasTile: (key: MeasKey) => void;
  handleSaveSingleMeasurement: () => void;
  showMeasHistory: boolean;
  setShowMeasHistory: React.Dispatch<React.SetStateAction<boolean>>;
  setConfirmDeleteMeas: (val: { index: number; date: string } | null) => void;
  selectedUploadPoseId: string;
  setSelectedUploadPoseId: (id: string) => void;
  handleUploadFormPhoto: () => void;
  setShowPhotoCompare: (v: boolean) => void;
  groupedPhotosByDate: { date: string; displayDate: string; weight: number; photos: ProgressPhotoEntry[]; poseCount: number }[];
  collapsedPhotoDates: Record<string, boolean>;
  setCollapsedPhotoDates: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setPreviewPhoto: (p: ProgressPhotoEntry | null) => void;
  setConfirmDeletePhotoId: (id: string | null) => void;
}

export const BodyTabSection: React.FC<BodyTabSectionProps> = React.memo(({
  activeProfile,
  styles,
  latestMeas,
  prevMeas,
  sortedMeasurements,
  editingMeasKey,
  editingMeasVal,
  setEditingMeasKey,
  setEditingMeasVal,
  handleOpenMeasTile,
  handleSaveSingleMeasurement,
  showMeasHistory,
  setShowMeasHistory,
  setConfirmDeleteMeas,
  selectedUploadPoseId,
  setSelectedUploadPoseId,
  handleUploadFormPhoto,
  setShowPhotoCompare,
  groupedPhotosByDate,
  collapsedPhotoDates,
  setCollapsedPhotoDates,
  setPreviewPhoto,
  setConfirmDeletePhotoId,
}) => {
  return (
      <>
      {/* ЗАМЕРЫ ТЕЛА (ОБХВАТЫ) */}
      <View style={styles.blockCard}>
        <View style={styles.blockHeaderBetween}>
          <View style={styles.blockHeaderInline}>
            <View style={[styles.blockIconBadge, { backgroundColor: COLORS.neonDim }]}>
              <Ruler size={13} color={COLORS.cyan} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.blockTitle}>Замеры тела, см</Text>
              <Text style={styles.blockSubtitle}>
                {latestMeas ? `Последний: ${latestMeas.date.split('-').reverse().join('.')}` : 'Выбери зону для замера'}
              </Text>
            </View>
          </View>
          {sortedMeasurements.length > 0 && (
            <TouchableOpacity
              style={styles.smallToggleBtn}
              onPress={() => setShowMeasHistory((v) => !v)}
              activeOpacity={0.8}
            >
              <Text style={styles.smallToggleBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                {showMeasHistory ? 'Скрыть' : `История (${sortedMeasurements.length})`}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.measTileGrid}>
          {MEAS_FIELDS.map(({ key, label }) => {
            const val = latestMeas?.[key];
            const prevVal = prevMeas?.[key];
            const delta = typeof val === 'number' && typeof prevVal === 'number'
              ? Math.round((val - prevVal) * 10) / 10
              : null;
            const isEditing = editingMeasKey === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.measTile, isEditing && styles.measTileActive]}
                onPress={() => handleOpenMeasTile(key)}
                activeOpacity={0.8}
              >
                <Text style={styles.measTileLabel} numberOfLines={1}>{label}</Text>
                {typeof val === 'number' ? (
                  <View style={styles.measTileValRow}>
                    <Text style={styles.measTileVal}>{val}</Text>
                    <Text style={styles.measTileUnit}>см</Text>
                    {delta !== null && delta !== 0 && (
                      <Text style={[styles.measTileDelta, { color: delta > 0 ? COLORS.success : COLORS.gold }]}>
                        {delta > 0 ? `+${delta}` : delta}
                      </Text>
                    )}
                  </View>
                ) : (
                  <View style={styles.measEmptyRow}>
                    <Text style={styles.measEmptyDash}>—</Text>
                    <View style={styles.measEmptyPlus}>
                      <Plus size={11} color={COLORS.neon} />
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {editingMeasKey && (
          <View style={styles.measInlineEditor}>
            <Text style={styles.measInlineLabel}>
              {MEAS_FIELDS.find((f) => f.key === editingMeasKey)?.label} (см)
            </Text>
            <View style={styles.measInlineRow}>
              <TextInput
                style={styles.measInlineInput}
                value={editingMeasVal}
                onChangeText={setEditingMeasVal}
                keyboardType="decimal-pad"
                placeholder="Напр. 38.5"
                placeholderTextColor={COLORS.textMuted}
                autoFocus
                onSubmitEditing={handleSaveSingleMeasurement}
              />
              <TouchableOpacity style={styles.measSaveBtn} onPress={handleSaveSingleMeasurement} activeOpacity={0.85}>
                <Check size={14} color={COLORS.onAccent} />
                <Text style={styles.measSaveBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Сохранить</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.measCancelBtn} onPress={() => setEditingMeasKey(null)}>
                <X size={14} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {showMeasHistory && sortedMeasurements.length > 0 && (
          <View style={styles.measHistoryWrap}>
            {sortedMeasurements.slice(0, 10).map(({ m, idx }) => {
              const parts = MEAS_FIELDS
                .filter((f) => typeof m[f.key] === 'number')
                .map((f) => `${f.label} ${m[f.key]}`);
              return (
                <View key={`${m.date}_${idx}`} style={styles.measHistoryRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.measHistoryDate}>{m.date.split('-').reverse().join('.')}</Text>
                    <Text style={styles.measHistoryLine}>
                      {parts.length > 0 ? `${parts.join(', ')} см` : 'Нет данных'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.deleteSessionBtn}
                    onPress={() => setConfirmDeleteMeas({ index: idx, date: m.date })}
                  >
                    <Trash2 size={13} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* ЕЖЕНЕДЕЛЬНЫЕ ФОТООТЧЁТЫ ФОРМЫ (ПО ДАТАМ) */}
      <View style={styles.blockCard}>
        <View style={styles.blockHeaderBetween}>
          <View style={styles.blockHeaderInline}>
            <View style={[styles.blockIconBadge, { backgroundColor: COLORS.neonDim }]}>
              <Camera size={13} color={COLORS.neon} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.blockTitle} numberOfLines={1}>Фотоотчёты формы</Text>
              <Text style={styles.blockSubtitle} numberOfLines={1}>
                {groupedPhotosByDate.length > 0
                  ? `${groupedPhotosByDate.length} дн., ${(activeProfile.progressPhotos || []).length} фото`
                  : 'Камера «Форма» или галерея'}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {(activeProfile.progressPhotos || []).length >= 2 && (
              <TouchableOpacity
                style={styles.compareBtn}
                onPress={() => setShowPhotoCompare(true)}
                activeOpacity={0.82}
              >
                <ArrowLeftRight size={12} color={COLORS.neon} />
                <Text style={styles.compareBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>До / После</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.uploadPhotoBtn}
              onPress={handleUploadFormPhoto}
              activeOpacity={0.85}
            >
              <Plus size={12} color={COLORS.onAccent} />
              <Text style={styles.uploadPhotoBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Фото</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.formGuideFinePrint}>{FORM_PHOTO_GUIDE_NOTE}</Text>

        {/* Выбор позы при добавлении фото из галереи */}
        <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} style={styles.poseFilterScroll} contentContainerStyle={{ gap: 6 }}>
          {WEEKLY_FORM_POSES.map((pose) => {
            const active = selectedUploadPoseId === pose.id;
            return (
              <TouchableOpacity
                key={pose.id}
                style={[styles.poseChip, active && styles.poseChipActive]}
                onPress={() => setSelectedUploadPoseId(pose.id)}
                activeOpacity={0.8}
              >
                <Text style={[styles.poseChipText, active && styles.poseChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{pose.shortLabel}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {groupedPhotosByDate.length === 0 ? (
          <TouchableOpacity style={styles.emptyPhotoCard} onPress={handleUploadFormPhoto} activeOpacity={0.82}>
            <Camera size={18} color={COLORS.neon} />
            <Text style={styles.emptyPhotoText}>
              Сделай первый еженедельный отчёт (кнопка сканера внизу → «Форма» или загрузи фото отсюда)
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ gap: 10 }}>
            {groupedPhotosByDate.map((group, groupIdx) => {
              const isCollapsed = collapsedPhotoDates[group.date] ?? (groupIdx >= 2);
              return (
                <View key={group.date} style={styles.photoDateGroupCard}>
                  <TouchableOpacity
                    style={styles.photoDateGroupHeader}
                    onPress={() =>
                      setCollapsedPhotoDates((prev) => ({ ...prev, [group.date]: !isCollapsed }))
                    }
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={styles.photoDateTitle}>{group.displayDate}</Text>
                        <View style={styles.photoDateWeightPill}>
                          <Text style={styles.photoDateWeightText}>{group.weight} кг</Text>
                        </View>
                      </View>
                      <Text style={styles.photoDateMeta}>
                        {group.poseCount > 0
                          ? `${group.poseCount}/${WEEKLY_FORM_POSES.length} поз, ${group.photos.length} фото`
                          : `${group.photos.length} фото`}
                      </Text>
                    </View>
                    {isCollapsed ? (
                      <ChevronDown size={15} color={COLORS.textSecondary} />
                    ) : (
                      <ChevronUp size={15} color={COLORS.textSecondary} />
                    )}
                  </TouchableOpacity>

                  {!isCollapsed && (
                    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoStripRow}>
                      {group.photos.map((ph) => (
                        <View key={ph.id} style={styles.formPhotoTile}>
                          <TouchableOpacity activeOpacity={0.9} onPress={() => setPreviewPhoto(ph)}>
                            <FadeInImage source={{ uri: ph.dataUri }} style={styles.formPhotoImg} resizeMode="cover" />
                            <View style={styles.formPhotoPoseBadge}>
                              <Text style={styles.formPhotoPoseBadgeText} numberOfLines={1}>
                                {ph.poseLabel || ph.note || 'Форма'}
                              </Text>
                            </View>
                          </TouchableOpacity>
                          <View style={styles.formPhotoFooter}>
                            <Text style={styles.formPhotoWeight} numberOfLines={1}>
                              {ph.weight} кг
                            </Text>
                            <TouchableOpacity
                              style={styles.formPhotoDelBtn}
                              onPress={() => setConfirmDeletePhotoId(ph.id)}
                            >
                              <Trash2 size={12} color={COLORS.danger} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))}
                    </ScrollView>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      </>
  );
});
