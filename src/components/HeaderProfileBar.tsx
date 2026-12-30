import React, { useEffect, useState } from 'react';
import { AiOrbBadge } from './AiOrbBadge';
import {
  useWindowDimensions,
  Animated,
  View,
  Text,
  Image,
  StyleSheet,
  Modal,
  Pressable,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { UserProfile, GoogleAccountSession, WallpaperConfig, BrandIconId } from '../types';
import {
  COLORS,
  FONTS,
  GOAL_LABELS,
  ThemeId,
  isLightTheme,
  useThemeId,
  useThemeStyles,
  getSheetContour,
  getSelectedContour,
  HIT_SLOP_SM,
} from '../constants/theme';
import { hapticSelect } from '../utils/haptics';
import {
  ChevronRight,
  Camera,
  Landmark,
  Palette,
  Check,
  Users,
  X,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react-native';
import { AnimatedPressableCard } from './AnimatedPressableCard';
import { useSheetAnimation } from './ScreenReveal';
import { ThemePickerSection } from './header/ThemePickerSection';


const PRESET_AVATARS: { id: BrandIconId; source: any }[] = [
  { id: 'av1', source: require('../../assets/avatars/avatar_1.jpg') },
  { id: 'av2', source: require('../../assets/avatars/avatar_2.jpg') },
  { id: 'av3', source: require('../../assets/avatars/avatar_3.jpg') },
  { id: 'av4', source: require('../../assets/avatars/avatar_4.jpg') },
  { id: 'av5', source: require('../../assets/avatars/avatar_5.jpg') },
  { id: 'av6', source: require('../../assets/avatars/avatar_6.jpg') },
];

const getPresetAvatarSource = (id?: BrandIconId) => {
  const found = PRESET_AVATARS.find((a) => a.id === id);
  return found ? found.source : null;
};

interface Props {
  activeProfile: UserProfile | null;
  profilesCount: number;
  googleAccount: GoogleAccountSession | null;
  onOpenProfilesModal: () => void;
  onSelectTheme?: (themeId: ThemeId) => void;
  oledBlack?: boolean;
  onToggleOledBlack?: (enabled: boolean) => void;
  wallpaper?: WallpaperConfig | null;
  onUpdateWallpaper?: (next: WallpaperConfig | null) => void;
  onUpdateProfile?: (profile: UserProfile) => void;
  onOpenAiChat?: () => void;
  externalThemeModalOpen?: boolean;
  onCloseExternalThemeModal?: () => void;
}

export const HeaderProfileBar: React.FC<Props> = React.memo(({
  activeProfile,
  profilesCount,
  onOpenProfilesModal,
  onSelectTheme,
  oledBlack = true,
  onToggleOledBlack,
  wallpaper = null,
  onUpdateWallpaper,
  onUpdateProfile,
  onOpenAiChat,
  externalThemeModalOpen = false,
  onCloseExternalThemeModal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (externalThemeModalOpen) setMenuOpen(true);
  }, [externalThemeModalOpen]);
  const closeMenu = () => {
    setMenuOpen(false);
    onCloseExternalThemeModal?.();
  };
  const activeThemeId = useThemeId();
  const styles = useThemeStyles(createStyles);
  const menuSheetAnim = useSheetAnimation(menuOpen, { slideOffset: 34, onDismiss: closeMenu });
  const menuMounted = menuSheetAnim.mounted;
  const { height: winHeight } = useWindowDimensions();


  const wp: WallpaperConfig = wallpaper?.uri
    ? wallpaper
    : { uri: null, opacity: 0.7, dimOpacity: 0.4, blurRadius: 0, cardOpacity: 0.8 };

  const patchWp = (patch: Partial<WallpaperConfig>) => {
    if (!wp.uri && !patch.uri) return;
    onUpdateWallpaper?.({ ...wp, ...patch });
  };

  const handlePickAvatar = async () => {
    if (!activeProfile || !onUpdateProfile) return;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onUpdateProfile({ ...activeProfile, avatarUri: reader.result });
          }
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      const srcUri = res.assets[0].uri;
      const destUri = `${FileSystem.documentDirectory}moya_avatar_${Date.now()}.jpg`;
      await FileSystem.copyAsync({ from: srcUri, to: destUri });
      onUpdateProfile({ ...activeProfile, avatarUri: destUri });
    } catch {
      // ignore picker errors
    }
  };

  const handlePickWallpaper = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onUpdateWallpaper?.({
              uri: reader.result,
              opacity: wp.opacity ?? 0.7,
              dimOpacity: Math.max(0.55, Math.min(0.85, wp.dimOpacity ?? 0.70)),
              blurRadius: wp.blurRadius ?? 0,
              cardOpacity: wp.cardOpacity ?? 0.8,
            });
          }
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      let savedUri = asset.uri;
      if (FileSystem.documentDirectory) {
        const dest = `${FileSystem.documentDirectory}moya_wallpaper_${Date.now()}.jpg`;
        try {
          await FileSystem.copyAsync({ from: asset.uri, to: dest });
          savedUri = dest;
        } catch {}
      }
      onUpdateWallpaper?.({
        uri: savedUri,
        opacity: wp.opacity ?? 0.7,
        dimOpacity: Math.max(0.55, Math.min(0.85, wp.dimOpacity ?? 0.70)),
        blurRadius: wp.blurRadius ?? 0,
        cardOpacity: wp.cardOpacity ?? 0.8,
      });
    } catch {}
  };

  if (!activeProfile) return null;

  const initial = activeProfile.name.trim().charAt(0).toUpperCase() || 'I';
  const goalTag = GOAL_LABELS[activeProfile.goal]?.tag || 'Масса';
  const goalArrow = activeProfile.goal === 'cut' ? '↘' : activeProfile.goal === 'mass' || activeProfile.goal === 'strength' ? '↗' : '→';
  const weightFormatted = Number.isFinite(Number(activeProfile.weight)) ? Number(activeProfile.weight).toFixed(1) : String(activeProfile.weight);
  const avatarColor = activeProfile.avatarColor || COLORS.neon;

  return (
    <>
      <View style={styles.container}>
        <View pointerEvents="none" style={styles.topSheen} />
        <TouchableOpacity
          style={styles.brandRow}
          activeOpacity={0.82}
          onPress={() => {
            hapticSelect();
            onOpenAiChat?.();
          }}
          accessibilityLabel="Открыть AI-чат"
          accessibilityRole="button"
        >
          <View style={styles.crestWrap}>
            <View style={styles.crestRing}>
              <Image
                source={
                  activeProfile.avatarUri
                    ? { uri: activeProfile.avatarUri }
                    : getPresetAvatarSource(activeProfile.brandIconId) || require('../../assets/icon.png')
                }
                style={styles.crestImg}
                resizeMode="cover"
              />
            </View>

          </View>
          <View style={styles.brandTextCol}>
            <Text style={styles.brandTitle}>γυνή</Text>
            <Text style={styles.brandSubtitle}>φιλῶ Σόνιαν</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.telemetryCapsule} accessible accessibilityLabel={`Вес ${weightFormatted} кг, цель ${goalTag}`}>
          <Text style={styles.splitPillWeight} numberOfLines={1}>{weightFormatted} кг</Text>
          <View style={styles.splitPillDivider} />
          <Text style={styles.splitPillGoal} numberOfLines={1}>{goalTag.toUpperCase()} {goalArrow}</Text>
        </View>
      </View>

      {menuMounted && (
      <Modal
        visible
        transparent
        animationType="none"
        onRequestClose={closeMenu}
      >
        <Animated.View style={[styles.modalBackdrop, menuSheetAnim.backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} accessible={false} importantForAccessibility="no-hide-descendants" />
          <Animated.View
            style={[
              styles.modalCard,
              { height: Math.round(winHeight * 0.84) },
              menuSheetAnim.sheetStyle,
            ]}
          >
            <View {...menuSheetAnim.dragHandleHandlers}>
              <View style={styles.modalGrabber} />
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleRow}>
                  <Palette size={17} color={COLORS.neon} />
                  <Text style={styles.modalTitle}>Дизайн и профиль</Text>
                </View>
                <TouchableOpacity
                  style={styles.modalClose}
                  onPress={closeMenu}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Закрыть настройки"
                >
                  <X size={17} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={styles.modalBodyScroll} contentContainerStyle={styles.modalBodyContent} showsVerticalScrollIndicator={false} nestedScrollEnabled overScrollMode="always">
              <ThemePickerSection
                activeThemeId={activeThemeId}
                onSelectTheme={onSelectTheme}
                wallpaperActive={Boolean(wp.uri)}
                onToggleWallpaper={
                  onUpdateWallpaper
                    ? () => {
                        hapticSelect();
                        if (wp.uri) {
                          onUpdateWallpaper({ uri: null, opacity: 0, dimOpacity: 0, blurRadius: 0, cardOpacity: 0.96 });
                        } else {
                          onUpdateWallpaper({
                            uri: 'builtin:olymp',
                            opacity: 0.88,
                            dimOpacity: 0.28,
                            blurRadius: 0,
                            cardOpacity: 0.72,
                          });
                        }
                      }
                    : undefined
                }
              />

            {/* Аватарки (чистая сетка 3×2 без подписей + загрузка своего фото) */}
            {onUpdateProfile && (
              <View style={styles.avatarSection}>
                <View style={styles.avatarHeaderRow}>
                  <Text style={styles.sectionMiniLabel}>Аватар и иконка</Text>
                  <TouchableOpacity style={styles.avatarMiniUpload} onPress={handlePickAvatar} activeOpacity={0.8} hitSlop={8} accessibilityRole="button">
                    <Camera size={12} color={COLORS.neon} />
                    <Text style={styles.avatarMiniUploadText}>Своё фото</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.avatarArtGrid}>
                  {PRESET_AVATARS.map((opt, index) => {
                    const active = !activeProfile.avatarUri && activeProfile.brandIconId === opt.id;
                    return (
                      <TouchableOpacity
                        hitSlop={HIT_SLOP_SM}
                        key={opt.id}
                        style={[styles.avatarArtTile, active && styles.avatarArtTileActive]}
                        onPress={() => onUpdateProfile({ ...activeProfile, brandIconId: opt.id, avatarUri: undefined })}
                        activeOpacity={0.82}
                        accessibilityRole="button"
                        accessibilityLabel={`Выбрать аватар ${index + 1}`}
                        accessibilityState={{ selected: active }}
                      >
                        <Image source={opt.source} style={styles.avatarArtImg} resizeMode="cover" />
                        {active && (
                          <View style={styles.avatarArtCheck}>
                            <Check size={11} color={COLORS.onAccent} />
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={styles.wpSection}>
              <View style={styles.wpHeaderRow}>
                <Text style={styles.sectionEyebrow}>Задний фон приложения</Text>
                {wp.uri ? (
                  <TouchableOpacity
                    style={styles.wpClearBtn}
                    onPress={() => {
                      hapticSelect();
                      onUpdateWallpaper?.({ uri: null, opacity: 0, dimOpacity: 0.70, blurRadius: 0, cardOpacity: 0.90 });
                    }}
                    activeOpacity={0.8}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Trash2 size={12} color={COLORS.danger} />
                    <Text style={styles.wpClearText}>Сброс</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.wpActionRow}>
                <TouchableOpacity
                  style={[styles.wpOlympBtn, wp.uri === 'builtin:olymp' && styles.wpOlympBtnActive]}
                  onPress={() => {
                    hapticSelect();
                    onUpdateWallpaper?.({
                      uri: 'builtin:olymp',
                      opacity: 1,
                      dimOpacity: Math.max(0.55, Math.min(0.85, wp.dimOpacity ?? 0.70)),
                      blurRadius: 0,
                      cardOpacity: 0.90,
                    });
                  }}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityState={{ selected: wp.uri === 'builtin:olymp' }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Landmark size={14} color={COLORS.gold} strokeWidth={2} />
                    <Text style={[styles.wpOlympBtnText, wp.uri === 'builtin:olymp' && styles.wpOlympBtnTextActive]} numberOfLines={1}>
                      Скульптура
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.wpPickBtnHalf, Boolean(wp.uri && wp.uri !== 'builtin:olymp') && styles.wpOlympBtnActive]}
                  onPress={() => {
                    hapticSelect();
                    void handlePickWallpaper();
                  }}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                >
                  <ImageIcon size={14} color={COLORS.neon} />
                  <Text style={styles.wpPickText} numberOfLines={1}>
                    {wp.uri && wp.uri !== 'builtin:olymp' ? 'Заменить фото' : 'Своё фото'}
                  </Text>
                </TouchableOpacity>
              </View>

              {wp.uri ? (() => {
                const dimVal = Math.max(0.55, Math.min(0.85, wp.dimOpacity ?? 0.70));
                const dimPct = Math.round(dimVal * 100);
                return (
                  <View style={styles.wpSliders}>
                    <View style={styles.wpControlRow}>
                      <Text style={styles.wpControlLabel}>Затемнение фона (контраст)</Text>
                      <View style={styles.wpStepGroup}>
                        <TouchableOpacity
                          style={styles.wpStepBtn}
                          onPress={() => {
                            hapticSelect();
                            patchWp({ dimOpacity: Math.max(0.55, +(dimVal - 0.05).toFixed(2)) });
                          }}
                          accessibilityLabel="Уменьшить затемнение"
                          accessibilityRole="button"
                          hitSlop={8}
                        >
                          <Text style={styles.wpStepTxt}>−</Text>
                        </TouchableOpacity>
                        <Text style={[styles.wpStepVal, { fontVariant: ['tabular-nums'] }]}>{dimPct}%</Text>
                        <TouchableOpacity
                          style={styles.wpStepBtn}
                          onPress={() => {
                            hapticSelect();
                            patchWp({ dimOpacity: Math.min(0.85, +(dimVal + 0.05).toFixed(2)) });
                          }}
                          accessibilityLabel="Увеличить затемнение"
                          accessibilityRole="button"
                          hitSlop={8}
                        >
                          <Text style={styles.wpStepTxt}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[55, 65, 75, 85].map((pct) => {
                        const active = Math.abs(dimPct - pct) <= 2;
                        return (
                          <TouchableOpacity
                            key={pct}
                            style={[
                              styles.wpStepBtn,
                              { flex: 1, width: undefined, height: 34 },
                              active && styles.wpOlympBtnActive,
                            ]}
                            onPress={() => {
                              hapticSelect();
                              patchWp({ dimOpacity: pct / 100 });
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Затемнение фона ${pct}%`}
                            accessibilityState={{ selected: active }}
                          >
                            <Text style={[styles.wpStepVal, { fontSize: 12, fontVariant: ['tabular-nums'] }, active && { color: COLORS.neon }]}>
                              {pct}%
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })() : null}

              <TouchableOpacity
                style={[styles.wpOledBtn, oledBlack && styles.wpOlympBtnActive]}
                onPress={() => {
                  hapticSelect();
                  onToggleOledBlack?.(!oledBlack);
                }}
                activeOpacity={0.82}
                accessibilityRole="switch"
                accessibilityState={{ checked: oledBlack }}
              >
                <Text
                  style={[styles.wpOlympBtnText, oledBlack && styles.wpOlympBtnTextActive]}
                  numberOfLines={1}
                >
                  {oledBlack ? '● Глубокий тёмный OLED (#07080B): вкл' : '○ Глубокий тёмный OLED (#07080B): выкл'}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.profilesBtn}
              activeOpacity={0.82}
              onPress={() => {
                setMenuOpen(false);
                onOpenProfilesModal();
              }}
              accessibilityRole="button"
            >
              <View style={styles.profilesBtnIcon}>
                <Users size={15} color={COLORS.neon} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.profilesBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Управление профилями</Text>
                <Text style={styles.profilesBtnSub}>Переключение и создание аккаунтов</Text>
              </View>
              <View style={styles.profilesCountPill}>
                <Text style={styles.profilesCountText}>{profilesCount}</Text>
              </View>
              <ChevronRight size={15} color="#7E8DA6" />
            </TouchableOpacity>
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </Modal>
      )}
    </>
  );
});

const createStyles = () => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.bgRaised,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.glassEdgeTop,
    gap: 10,
  },
  topSheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 1,
    backgroundColor: COLORS.glassEdgeTop,
    opacity: 0.35,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  brandSubtitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  countBadge: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.neonDim,
  },
  countText: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.bgSheet,
    ...getSheetContour(false),
    borderTopLeftRadius: 26,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    maxHeight: '86%',
  },
  modalGrabber: {
    width: 38,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(148, 163, 184, 0.32)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionEyebrow: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  themeCountPill: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  themeCountPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  themesList: {
    marginBottom: 12,
    gap: 8,
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: 17,
    padding: 11,
  },
  themeRowActive: {
    ...getSelectedContour(),
  },
  themeMiniPreview: {
    width: 62,
    height: 46,
    borderRadius: 11,
    borderWidth: 1,
    padding: 5,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  themeMiniTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  themeMiniDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  themeMiniLine: {
    height: 3,
    flex: 1,
    borderRadius: 2,
  },
  themeMiniCard: {
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 3,
  },
  themeMiniBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  themeMiniPill: {
    width: 22,
    height: 4.5,
    borderRadius: 2.5,
  },
  themeMiniChip: {
    width: 12,
    height: 4.5,
    borderRadius: 2.5,
  },
  themeMiniLineShort: {
    width: '74%',
    height: 2.5,
    borderRadius: 2,
  },
  themeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  themeSwatchesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  themeSwatchDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  themeName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.15,
    flexShrink: 1,
  },
  themeSub: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
  },
  themeCheckCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeCheckIdle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  profilesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 10,
  },
  profilesBtnIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.neonDim,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profilesBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  profilesBtnSub: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    marginTop: 1,
  },
  profilesCountPill: {
    minWidth: 24,
    height: 22,
    borderRadius: 999,
    backgroundColor: COLORS.neonDim,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
  },
  profilesCountText: {
    color: COLORS.neon,
    fontSize: 11,
    fontWeight: '600',
  },
  wpSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    gap: 10,
    marginBottom: 10,
  },
  wpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wpClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.dangerDim,
  },
  wpClearText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '600',
  },
  wpPickText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  wpSliders: {
    gap: 6,
  },
  wpControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  wpControlLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  wpStepGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wpStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wpStepTxt: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  wpStepVal: {
    minWidth: 42,
    textAlign: 'center',
    color: COLORS.neon,
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FONTS.mono,
  },
  avatarSection: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border, gap: 8 },
  sectionMiniLabel: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '600', letterSpacing: 0.7 },
  modalBodyScroll: { flex: 1 },
  modalBodyContent: { paddingBottom: 34 },
  wpActionRow: { flexDirection: 'row', gap: 8 },
  wpOlympBtn: { flex: 1, height: 42, borderRadius: 12, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  wpOledBtn: { width: '100%', minHeight: 44, marginTop: 6, borderRadius: 12, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  wpOlympBtnActive: { ...getSelectedContour()},
  wpOlympBtnText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '600' },
  wpOlympBtnTextActive: { color: COLORS.neon },
  wpPickBtnHalf: { flex: 1, height: 40, borderRadius: 12, backgroundColor: COLORS.bgInput, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.borderStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  avatarHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avatarMiniUpload: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: COLORS.neonDim, borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border },
  avatarMiniUploadText: { color: COLORS.neon, fontSize: 11, fontWeight: '600' },
  avatarArtGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  avatarArtTile: { width: '31%', aspectRatio: 1, borderRadius: 15, overflow: 'hidden', borderWidth: 2, borderColor: COLORS.border, backgroundColor: COLORS.bgInput, position: 'relative' },
  avatarArtTileActive: { ...getSelectedContour()},
  avatarArtImg: { width: '100%', height: '100%' },
  avatarArtCheck: { position: 'absolute', top: 5, right: 5, width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.neon, alignItems: 'center', justifyContent: 'center' },
  statusWeightNum: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700', letterSpacing: 0.2 },
  statusWeightUnit: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  statusGoalTag: { color: COLORS.neon, fontSize: 10.5, fontWeight: '600', letterSpacing: 0.2, marginTop: -1 },
  crestWrap: {
    position: 'relative',
    width: 44,
    height: 44,
  },
  crestRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    padding: 2,
    borderWidth: 1.4,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgInput,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 7,
    elevation: 0,
  },
  aiCornerBadge: {
    position: 'absolute',
    bottom: -2,
    right: -4,
    height: 14,
    paddingHorizontal: 4.5,
    borderRadius: 7,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.neon,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.20,
    shadowRadius: 5,
    elevation: 0,
    zIndex: 4,
  },
  aiCornerBadgeText: {
    color: '#E0F2FE',
    fontSize: 7.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    lineHeight: 9,
  },
  crestImg: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  brandTextCol: {
    justifyContent: 'center',
    gap: 1,
  },
  telemetryCapsule: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: isLightTheme() ? 'rgba(17, 17, 19, 0.05)' : 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: isLightTheme() ? 'rgba(17, 17, 19, 0.12)' : 'rgba(255, 255, 255, 0.12)',
    gap: 8,
  },
  splitPillWeight: {
    color: isLightTheme() ? COLORS.textPrimary : '#F3F1EC',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  splitPillDivider: {
    width: 1,
    height: 14,
    backgroundColor: isLightTheme() ? 'rgba(17, 17, 19, 0.14)' : 'rgba(255, 255, 255, 0.14)',
  },
  splitPillGoal: {
    color: isLightTheme() ? COLORS.textSecondary : '#8D95A5',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  telemetryStack: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  telemetryWeightWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  telemetryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    backgroundColor: COLORS.borderStrong,
  },
  capsulePaletteOrb: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.neonDim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
