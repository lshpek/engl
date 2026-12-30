import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check, Image as ImageIcon } from 'lucide-react-native';
import {
  BASIC_THEME_LIST,
  COLORS,
  HIT_SLOP_SM,
  THEME_LIST,
  ThemeId,
  ThemePreset,
  useThemeStyles,
} from '../../constants/theme';
import { hapticSelect } from '../../utils/haptics';

interface ThemePickerSectionProps {
  activeThemeId: ThemeId;
  onSelectTheme?: (themeId: ThemeId) => void;
  wallpaperActive?: boolean;
  onToggleWallpaper?: () => void;
}

export const ThemePickerSection: React.FC<ThemePickerSectionProps> = React.memo(({
  activeThemeId,
  onSelectTheme,
  wallpaperActive = false,
  onToggleWallpaper,
}) => {
  const styles = useThemeStyles(createStyles);

  const handlePick = (id: ThemeId) => {
    hapticSelect();
    onSelectTheme?.(id);
  };

  return (
    <View style={styles.root}>
      {/* Separate top section: Pure Black & Pure White high-contrast themes */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionEyebrow}>Чистый контраст</Text>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>Базовые</Text>
        </View>
      </View>

      <View style={styles.basicGrid}>
        {BASIC_THEME_LIST.map((preset: ThemePreset) => {
          const isSelected = preset.id === activeThemeId;
          const isWhiteCard = preset.id === 'pure_white';
          return (
            <TouchableOpacity
              key={preset.id}
              hitSlop={HIT_SLOP_SM}
              activeOpacity={0.84}
              onPress={() => handlePick(preset.id)}
              style={[
                styles.basicCard,
                {
                  backgroundColor: preset.colors.bgDeep,
                  borderColor: isSelected ? preset.previewAccent : preset.colors.borderStrong,
                  borderWidth: isSelected ? 1.8 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={styles.basicTopRow}>
                <View
                  style={[
                    styles.basicPreviewCard,
                    {
                      backgroundColor: preset.colors.bgCard,
                      borderColor: preset.colors.border,
                    },
                  ]}
                >
                  <View style={styles.basicPreviewHeader}>
                    <View style={[styles.basicPreviewDot, { backgroundColor: preset.previewAccent }]} />
                    <View
                      style={[
                        styles.basicPreviewLine,
                        { backgroundColor: preset.colors.textPrimary, opacity: 0.85 },
                      ]}
                    />
                  </View>
                  <View style={styles.basicPreviewBars}>
                    <View
                      style={[
                        styles.basicPreviewBarPrimary,
                        { backgroundColor: preset.previewAccent },
                      ]}
                    />
                    <View
                      style={[
                        styles.basicPreviewBarMuted,
                        { backgroundColor: preset.colors.bgElevated },
                      ]}
                    />
                  </View>
                </View>

                {isSelected ? (
                  <View style={[styles.checkCircle, { backgroundColor: preset.previewAccent }]}>
                    <Check size={13} color={preset.colors.onAccent} strokeWidth={2.8} />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.checkIdle,
                      {
                        borderColor: isWhiteCard
                          ? 'rgba(17, 17, 19, 0.25)'
                          : 'rgba(255, 255, 255, 0.25)',
                      },
                    ]}
                  />
                )}
              </View>

              <View style={styles.basicLabelCol}>
                <Text
                  style={[styles.basicName, { color: preset.colors.textPrimary }]}
                  numberOfLines={1}
                >
                  {preset.name}
                </Text>
                <Text
                  style={[styles.basicSub, { color: preset.colors.textSecondary }]}
                  numberOfLines={1}
                >
                  {preset.subtitle}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {onToggleWallpaper && (
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onToggleWallpaper}
          style={[
            styles.wallpaperToggleRow,
            wallpaperActive && {
              borderColor: COLORS.borderActive,
              backgroundColor: COLORS.neonDim,
            },
          ]}
        >
          <View style={styles.wallpaperToggleLeft}>
            <View style={styles.wallpaperToggleIcon}>
              <ImageIcon size={15} color={wallpaperActive ? COLORS.neon : COLORS.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.wallpaperToggleTitle} numberOfLines={1}>
                Задний фон (обои)
              </Text>
              <Text style={styles.wallpaperToggleSub} numberOfLines={1}>
                {wallpaperActive ? 'Включён для текущей темы' : 'Отключён · чистый фон темы'}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.wallpaperSwitchTrack,
              wallpaperActive && { backgroundColor: COLORS.neon },
            ]}
          >
            <View
              style={[
                styles.wallpaperSwitchThumb,
                wallpaperActive && {
                  transform: [{ translateX: 18 }],
                  backgroundColor: COLORS.onAccent,
                },
              ]}
            />
          </View>
        </TouchableOpacity>
      )}

      {/* Curated collection below */}
      <View style={[styles.sectionHeaderRow, styles.collectionHeader]}>
        <Text style={styles.sectionEyebrow}>Коллекция тем</Text>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{THEME_LIST.length} стилей</Text>
        </View>
      </View>

      <View style={styles.themesList}>
        {THEME_LIST.map((preset) => {
          const isSelected = preset.id === activeThemeId;
          return (
            <TouchableOpacity
              hitSlop={HIT_SLOP_SM}
              key={preset.id}
              style={[
                styles.themeRow,
                isSelected && {
                  backgroundColor: COLORS.neonDim,
                  borderColor: COLORS.borderActive,
                },
              ]}
              activeOpacity={0.82}
              onPress={() => handlePick(preset.id)}
            >
              <View
                style={[
                  styles.themeMiniPreview,
                  {
                    backgroundColor: preset.colors.bgDeep,
                    borderColor: isSelected ? preset.previewAccent : preset.colors.borderStrong,
                  },
                ]}
              >
                <View style={styles.themeMiniTopBar}>
                  <View style={[styles.themeMiniDot, { backgroundColor: preset.previewAccent }]} />
                  <View
                    style={[
                      styles.themeMiniLine,
                      { backgroundColor: preset.colors.textPrimary, opacity: 0.75 },
                    ]}
                  />
                </View>
                <View
                  style={[
                    styles.themeMiniCard,
                    {
                      backgroundColor: preset.colors.bgCard,
                      borderColor: preset.colors.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.themeMiniBarRow}>
                    <View style={[styles.themeMiniPill, { backgroundColor: preset.previewAccent }]} />
                    <View style={[styles.themeMiniChip, { backgroundColor: preset.colors.bgElevated }]} />
                  </View>
                  <View
                    style={[
                      styles.themeMiniLineShort,
                      { backgroundColor: preset.colors.textSecondary, opacity: 0.45 },
                    ]}
                  />
                </View>
              </View>

              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <View style={styles.themeTitleRow}>
                  <Text style={styles.themeName} numberOfLines={1}>{preset.name}</Text>
                  <View style={styles.themeSwatchesRow}>
                    <View
                      style={[
                        styles.themeSwatchDot,
                        { backgroundColor: preset.colors.bgCard, borderColor: preset.colors.borderStrong },
                      ]}
                    />
                    <View
                      style={[
                        styles.themeSwatchDot,
                        { backgroundColor: preset.colors.bgElevated, borderColor: preset.colors.borderStrong },
                      ]}
                    />
                    <View
                      style={[
                        styles.themeSwatchDot,
                        { backgroundColor: preset.previewAccent, borderColor: preset.previewAccent },
                      ]}
                    />
                  </View>
                </View>
                <Text style={styles.themeSub} numberOfLines={1}>{preset.subtitle}</Text>
              </View>

              {isSelected ? (
                <View style={[styles.checkCircle, { backgroundColor: preset.previewAccent }]}>
                  <Check size={13} color={preset.colors.onAccent} strokeWidth={2.8} />
                </View>
              ) : (
                <View style={styles.checkIdleDefault} />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
});

const createStyles = () =>
  StyleSheet.create({
    root: {
      marginBottom: 4,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    collectionHeader: {
      marginTop: 14,
    },
    sectionEyebrow: {
      color: COLORS.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 0.2,
    },
    countPill: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: COLORS.bgElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderSubtle,
    },
    countPillText: {
      color: COLORS.textSecondary,
      fontSize: 10.5,
      fontWeight: '600',
    },
    basicGrid: {
      flexDirection: 'row',
      gap: 10,
    },
    basicCard: {
      flex: 1,
      borderRadius: 18,
      padding: 12,
      gap: 10,
    },
    basicTopRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    basicPreviewCard: {
      flex: 1,
      borderRadius: 11,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 8,
      gap: 6,
    },
    basicPreviewHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    basicPreviewDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    basicPreviewLine: {
      height: 4,
      flex: 1,
      borderRadius: 2,
    },
    basicPreviewBars: {
      flexDirection: 'row',
      gap: 4,
    },
    basicPreviewBarPrimary: {
      height: 6,
      flex: 1.2,
      borderRadius: 3,
    },
    basicPreviewBarMuted: {
      height: 6,
      flex: 1,
      borderRadius: 3,
    },
    basicLabelCol: {
      gap: 2,
    },
    basicName: {
      fontSize: 13.5,
      fontWeight: '700',
      letterSpacing: -0.2,
    },
    basicSub: {
      fontSize: 10.5,
      fontWeight: '500',
    },
    themesList: {
      gap: 8,
    },
    themeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      padding: 10,
      borderRadius: 16,
      backgroundColor: COLORS.bgCard,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderSubtle,
    },
    themeMiniPreview: {
      width: 56,
      height: 44,
      borderRadius: 11,
      borderWidth: 1,
      padding: 5,
      justifyContent: 'space-between',
      flexShrink: 0,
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
      flex: 1,
      height: 3,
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
      gap: 3,
    },
    themeMiniPill: {
      width: 14,
      height: 4,
      borderRadius: 2,
    },
    themeMiniChip: {
      flex: 1,
      height: 4,
      borderRadius: 2,
    },
    themeMiniLineShort: {
      width: '65%',
      height: 2.5,
      borderRadius: 2,
    },
    themeTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    themeName: {
      color: COLORS.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
      flex: 1,
    },
    themeSwatchesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    themeSwatchDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
      borderWidth: StyleSheet.hairlineWidth,
    },
    themeSub: {
      color: COLORS.textSecondary,
      fontSize: 11,
    },
    checkCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    checkIdle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.2,
      flexShrink: 0,
    },
    checkIdleDefault: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.2,
      borderColor: COLORS.borderStrong,
      flexShrink: 0,
    },
    wallpaperToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: COLORS.bgCard,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  wallpaperToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  wallpaperToggleIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wallpaperToggleTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  wallpaperToggleSub: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    marginTop: 1,
  },
  wallpaperSwitchTrack: {
    width: 42,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    padding: 2,
    justifyContent: 'center',
  },
  wallpaperSwitchThumb: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.textSecondary,
  },
});
