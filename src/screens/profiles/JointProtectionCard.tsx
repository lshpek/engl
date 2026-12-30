import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ShieldAlert } from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { JOINT_OPTIONS } from '../../utils/jointProtection';
import { JointFlagKey } from '../../types';

interface JointProtectionCardProps {
  styles: any;
  localJointFlags: JointFlagKey[];
  handleToggleJointFlag: (flag: JointFlagKey) => void;
}

export const JointProtectionCard: React.FC<JointProtectionCardProps> = React.memo(({
  styles,
  localJointFlags,
  handleToggleJointFlag,
}) => {
  return (
          <View style={styles.jointCard}>
            <View style={styles.jointHeaderRow}>
              <View style={styles.rowTitleInline}>
                <View style={styles.jointIconBadge}>
                  <ShieldAlert size={14} color={localJointFlags.length > 0 ? '#F59E0B' : COLORS.neon} />
                </View>
                <View>
                  <Text style={styles.editorTitle}>Защита суставов</Text>
                  <Text style={styles.jointSub}>Красные флаги для безопасных замен в зале</Text>
                </View>
              </View>
              {localJointFlags.length > 0 && (
                <View style={styles.jointActiveBadge}>
                  <Text style={styles.jointActiveBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{localJointFlags.length} акт.</Text>
                </View>
              )}
            </View>

            <View style={styles.jointChipsWrap}>
              {JOINT_OPTIONS.map((j) => {
                const active = localJointFlags.includes(j.id);
                return (
                  <TouchableOpacity
                    key={j.id}
                    style={[styles.jointChip, active && styles.jointChipActive]}
                    onPress={() => handleToggleJointFlag(j.id)}
                    activeOpacity={0.78}
                  >
                    <View style={[styles.jointDot, active && styles.jointDotActive]} />
                    <Text style={[styles.jointChipText, active && styles.jointChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                      {j.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.jointHint}>
              {localJointFlags.length > 0
                ? 'Во время тренировки опасные для отмеченных суставов упражнения будут подсвечены с безопасной заменой в 1 тап.'
                : 'Отметь сустав при дискомфорте для защиты в тренировке'}
            </Text>
          </View>

  );
});
