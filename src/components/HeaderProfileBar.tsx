import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { UserProfile, GoogleAccountSession } from '../types';
import { COLORS, GOAL_LABELS } from '../constants/theme';
import { Users, ChevronDown } from 'lucide-react-native';

interface Props {
  activeProfile: UserProfile | null;
  profilesCount: number;
  googleAccount: GoogleAccountSession | null;
  onOpenProfilesModal: () => void;
}

export const HeaderProfileBar: React.FC<Props> = ({
  activeProfile,
  profilesCount,
  onOpenProfilesModal,
}) => {
  if (!activeProfile) return null;

  return (
    <View style={styles.container}>
      <View style={styles.brandRow}>
        <View style={styles.brandIndicator} />
        <Text style={styles.brandText}>IRON</Text>
        <Text style={styles.brandAccent}>FORGE</Text>
      </View>

      <TouchableOpacity
        style={styles.profileSwitchBtn}
        onPress={onOpenProfilesModal}
        activeOpacity={0.8}
      >
        <View
          style={[
            styles.avatarCircle,
            { backgroundColor: activeProfile.avatarColor || COLORS.neon },
          ]}
        >
          <Text style={styles.avatarLetter}>
            {activeProfile.name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.profileMeta}>
          <Text style={styles.profileName} numberOfLines={1}>
            {activeProfile.name}
          </Text>
          <Text style={styles.profileSub}>
            {activeProfile.weight} кг • {GOAL_LABELS[activeProfile.goal]?.tag}
          </Text>
        </View>
        <View style={styles.countBadge}>
          <Users size={10} color={COLORS.neon} />
          <Text style={styles.countText}>{profilesCount}</Text>
        </View>
        <ChevronDown size={14} color={COLORS.textSecondary} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandIndicator: {
    width: 4,
    height: 16,
    borderRadius: 2,
    backgroundColor: COLORS.neon,
    marginRight: 7,
  },
  brandText: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  brandAccent: {
    color: COLORS.neon,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginLeft: 3,
  },
  profileSwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 7,
  },
  avatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#060B16',
    fontWeight: '900',
    fontSize: 12,
  },
  profileMeta: {
    maxWidth: 115,
  },
  profileName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  profileSub: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    gap: 3,
  },
  countText: {
    color: COLORS.neon,
    fontSize: 10,
    fontWeight: '800',
  },
});
