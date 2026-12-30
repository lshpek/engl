import React, { useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSheetAnimation } from './ScreenReveal';
import { Check, Plus, Settings, Trash2, User, Users, X } from 'lucide-react-native';
import {COLORS, FONTS, getIconCircleStyle, getSheetContour, getSheetGrabberStyle, useThemeStyles, getSelectedContour } from '../constants/theme';
import { UserProfile } from '../types';

const AVATAR_SOURCES: Record<string, any> = {
  av1: require('../../assets/avatars/avatar_1.jpg'),
  av2: require('../../assets/avatars/avatar_2.jpg'),
  av3: require('../../assets/avatars/avatar_3.jpg'),
  av4: require('../../assets/avatars/avatar_4.jpg'),
  av5: require('../../assets/avatars/avatar_5.jpg'),
  av6: require('../../assets/avatars/avatar_6.jpg'),
};

const GOAL_SHORT: Record<string, string> = {
  mass: 'Масса',
  strength: 'Сила',
  recomp: 'Рекомп',
  maintenance: 'Поддержка',
  cut: 'Сушка',
};

interface Props {
  visible: boolean;
  profiles: UserProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onCreateNewProfile: () => void;
  onDeleteProfile: (id: string) => void;
  onOpenProfileTab: () => void;
  onClose: () => void;
}

export const ProfileManagerModal: React.FC<Props> = ({
  visible,
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateNewProfile,
  onDeleteProfile,
  onOpenProfileTab,
  onClose,
}) => {
  const styles = useThemeStyles(createStyles);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const sheetAnim = useSheetAnimation(visible, { slideOffset: 36, onDismiss: onClose });

  if (!sheetAnim.mounted) return null;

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
              <Users size={16} color={COLORS.neon} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Профили атлетов</Text>
              <Text style={styles.sub}>
                Переключение, создание и управление ({profiles.length})
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.75}>
              <X size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.listBox}>
              {profiles.map((prof, idx) => {
                const isActive = prof.id === activeProfileId;
                const artSrc = prof.brandIconId ? AVATAR_SOURCES[prof.brandIconId] : null;
                const isDeleting = confirmDeleteId === prof.id;

                return (
                  <View
                    key={prof.id}
                    style={[
                      styles.profileRow,
                      isActive && styles.profileRowActive,
                      idx < profiles.length - 1 && styles.profileRowBorder,
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.profileMain}
                      activeOpacity={0.8}
                      onPress={() => {
                        onSelectProfile(prof.id);
                        setConfirmDeleteId(null);
                        onClose();
                      }}
                    >
                      <View style={[styles.avatarWrap, isActive && styles.avatarWrapActive]}>
                        {prof.avatarUri ? (
                          <Image source={{ uri: prof.avatarUri }} style={styles.avatarImg} resizeMode="cover" />
                        ) : artSrc ? (
                          <Image source={artSrc} style={styles.avatarImg} resizeMode="cover" />
                        ) : (
                          <User size={18} color={isActive ? COLORS.neon : '#8896AE'} />
                        )}
                      </View>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.nameLine}>
                          <Text style={styles.profName} numberOfLines={1}>
                            {prof.name}
                          </Text>
                          {isActive && (
                            <View style={styles.activeBadge}>
                              <Check size={10} color={COLORS.onAccent} />
                              <Text style={styles.activeBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Активен</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.profMeta} numberOfLines={1}>
                          {prof.weight} кг, {prof.height} см — {GOAL_SHORT[prof.goal] || 'Цель'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {profiles.length > 1 && !isActive && (
                      isDeleting ? (
                        <View style={styles.confirmRow}>
                          <TouchableOpacity
                            style={styles.confirmDelBtn}
                            onPress={() => {
                              onDeleteProfile(prof.id);
                              setConfirmDeleteId(null);
                            }}
                          >
                            <Text style={styles.confirmDelTxt}>Удалить</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.confirmCancelBtn}
                            onPress={() => setConfirmDeleteId(null)}
                          >
                            <X size={13} color={COLORS.textSecondary} />
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.delIconBtn}
                          onPress={() => setConfirmDeleteId(prof.id)}
                          activeOpacity={0.75}
                        >
                          <Trash2 size={14} color={COLORS.danger} />
                        </TouchableOpacity>
                      )
                    )}
                  </View>
                );
              })}
            </View>

            <View style={styles.actionsCol}>
              <TouchableOpacity
                style={styles.createBtn}
                activeOpacity={0.85}
                onPress={() => {
                  onClose();
                  onCreateNewProfile();
                }}
              >
                <Plus size={16} color={COLORS.onAccent} />
                <Text style={styles.createBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Создать новый профиль</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.settingsBtn}
                activeOpacity={0.82}
                onPress={() => {
                  onClose();
                  onOpenProfileTab();
                }}
              >
                <Settings size={15} color={COLORS.textPrimary} />
                <Text style={styles.settingsBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Открыть вкладку «Профиль»</Text>
              </TouchableOpacity>
            </View>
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
      maxHeight: '82%',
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
      backgroundColor: 'rgba(14, 165, 233, 0.14)',
      borderWidth: 1,
      borderColor: COLORS.border,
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
    listBox: {
      backgroundColor: solidCardBg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      overflow: 'hidden',
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 11,
      gap: 10,
    },
    profileRowActive: {
      backgroundColor: 'rgba(14, 165, 233, 0.08)',
    },
    profileRowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    profileMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    avatarWrap: {
      width: 42,
      height: 42,
      borderRadius: 13,
      backgroundColor: solidInputBg,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarWrapActive: {
      ...getSelectedContour()
    },
    avatarImg: {
      width: '100%',
      height: '100%',
    },
    nameLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    profName: {
      color: COLORS.textPrimary,
      fontSize: 14,
      fontWeight: '700',
      flexShrink: 1,
    },
    activeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.neon,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    activeBadgeText: {
      color: COLORS.onAccent,
      fontSize: 10.5,
      fontWeight: '600',
    },
    profMeta: {
      color: '#8896AE',
      fontSize: 11.5,
      fontWeight: '600',
      marginTop: 2,
    },
    delIconBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: 'rgba(239, 68, 68, 0.12)',
      borderWidth: 1,
      borderColor: 'rgba(239, 68, 68, 0.25)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    confirmDelBtn: {
      backgroundColor: COLORS.danger,
      borderRadius: 9,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    confirmDelTxt: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '600',
    },
    confirmCancelBtn: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: solidInputBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionsCol: {
      gap: 8,
    },
    createBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: COLORS.neon,
      borderRadius: 14,
      minHeight: 46,
    },
    createBtnText: {
      color: COLORS.onAccent,
      fontSize: 13.5,
      fontWeight: '700',
    },
    settingsBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: solidCardBg,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      borderRadius: 14,
      minHeight: 44,
    },
    settingsBtnText: {
      color: COLORS.textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
  });
};
