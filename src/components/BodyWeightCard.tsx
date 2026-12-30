import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Scale, Plus, Trash2 } from 'lucide-react-native';
import { COLORS, FONTS, useThemeStyles, GLASS_SURFACE, HIT_SLOP_SM } from '../constants/theme';

export interface BodyWeightHistoryItem {
  date: string;
  weight: number;
  loggedAt?: string;
  sourceIndex: number;
}

interface BodyWeightCardProps {
  currentWeight: number;
  weightInput: string;
  onChangeWeightInput: (value: string) => void;
  onSaveWeight: () => void;
  entries: BodyWeightHistoryItem[];
  onDeleteEntry: (sourceIndex: number, date: string) => void;
}

export const BodyWeightCard: React.FC<BodyWeightCardProps> = ({
  currentWeight,
  weightInput,
  onChangeWeightInput,
  onSaveWeight,
  entries,
  onDeleteEntry,
}) => {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.iconBadge}>
            <Scale size={14} color={COLORS.neon} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title} numberOfLines={1}>Замер веса тела</Text>
            <Text style={styles.subtitle} numberOfLines={1}>Сохраняется в историю динамики</Text>
          </View>
        </View>
        <View style={styles.currentBadge}>
          <Text style={styles.currentBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
            {currentWeight}{'\u00A0'}кг
          </Text>
        </View>
      </View>

      <View style={styles.inputRow}>
        <View style={styles.fieldWrap}>
          <TextInput
            style={styles.input}
            value={weightInput}
            onChangeText={onChangeWeightInput}
            keyboardType="numeric"
            placeholder="72.0"
            placeholderTextColor={COLORS.textMuted}
          />
          <Text style={styles.unitSuffix}>кг</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.saveBtn}
          onPress={onSaveWeight}
        >
          <Plus size={14} color={COLORS.onAccent} strokeWidth={2.6} />
          <Text style={styles.saveText}>Записать</Text>
        </TouchableOpacity>
      </View>

      {entries.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          style={styles.historyScroller}
          contentContainerStyle={styles.historyChips}
         keyboardShouldPersistTaps="handled">
          {entries.map((entry) => (
            <View
              key={`${entry.date}_${entry.loggedAt || entry.sourceIndex}_${entry.sourceIndex}`}
              style={styles.historyChip}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.historyWeight}>{entry.weight}{'\u00A0'}кг</Text>
                <Text style={styles.historyDate}>
                  {entry.date.split('-').reverse().join('.')}
                  {entry.loggedAt
                    ? ` · ${new Date(entry.loggedAt).toLocaleTimeString('ru-RU', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => onDeleteEntry(entry.sourceIndex, entry.date)}
                hitSlop={HIT_SLOP_SM}
                style={styles.deleteBtn}
                accessibilityLabel="Удалить замер"
              >
                <Trash2 size={12.5} color="#94A3B8" />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
};

const createStyles = () => StyleSheet.create({
  card: {
    ...GLASS_SURFACE,
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.glassEdgeTop,
    padding: 15,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.neonDim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${COLORS.neon}4D`,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    letterSpacing: -0.2,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 1.5,
  },
  currentBadge: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.neonDim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${COLORS.neon}55`,
  },
  currentBadgeText: {
    color: COLORS.neon,
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    fontVariant: ['tabular-nums'],
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  fieldWrap: {
    flex: 1,
    minWidth: 0,
    height: 44,
    backgroundColor: COLORS.bgInput,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 42,
    color: COLORS.textPrimary,
    fontSize: 16.5,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
  unitSuffix: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: COLORS.neon,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    flexShrink: 0,
  },
  saveText: {
    color: COLORS.onAccent,
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: FONTS.bold,
  },
  historyScroller: {
    flexGrow: 0,
    flexShrink: 0,
    marginTop: 10,
  },
  historyChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingRight: 10,
  },
  historyChip: {
    backgroundColor: COLORS.bgInput,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 124,
  },
  historyWeight: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONTS.mono,
    fontVariant: ['tabular-nums'],
  },
  historyDate: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  deleteBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
  },
});
