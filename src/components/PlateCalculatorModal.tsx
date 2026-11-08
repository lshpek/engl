import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { COLORS } from '../constants/theme';
import { calculateBarbellPlates } from '../utils/calculations';
import { Disc, X, Check } from 'lucide-react-native';

interface Props {
  initialWeight: number;
  onApplyWeight: (weight: string) => void;
  onClose: () => void;
}

const PLATE_COLORS: Record<number, string> = {
  25: '#EF4444',   // Красный
  20: '#3B82F6',   // Синий
  15: '#F59E0B',   // Желтый
  10: '#10B981',   // Зеленый
  5: '#F8FAFC',    // Белый
  2.5: '#64748B',  // Стальной
  1.25: '#94A3B8', // Малый хром
};

export const PlateCalculatorModal: React.FC<Props> = ({
  initialWeight,
  onApplyWeight,
  onClose,
}) => {
  const [weightStr, setWeightStr] = useState(String(initialWeight || 60));
  const [barWeight, setBarWeight] = useState(20);

  const totalW = parseFloat(weightStr.replace(',', '.')) || 0;
  const { perSide } = calculateBarbellPlates(totalW, barWeight);

  return (
    <View style={styles.overlay}>
      <View style={styles.modalCard}>
        <View style={styles.topRow}>
          <View style={styles.titleRow}>
            <Disc size={18} color={COLORS.neon} />
            <Text style={styles.title}>КАЛЬКУЛЯТОР БЛИНОВ НА ШТАНГУ</Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <X size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.inputRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Общий вес штанги (кг)</Text>
            <TextInput
              style={styles.input}
              value={weightStr}
              onChangeText={setWeightStr}
              keyboardType="numeric"
            />
          </View>
          <View style={{ width: 120 }}>
            <Text style={styles.label}>Вес грифа</Text>
            <View style={styles.barSwitch}>
              {[20, 15, 10].map((bw) => (
                <TouchableOpacity
                  key={bw}
                  style={[
                    styles.barChip,
                    barWeight === bw && styles.barChipActive,
                  ]}
                  onPress={() => setBarWeight(bw)}
                >
                  <Text
                    style={[
                      styles.barChipText,
                      barWeight === bw && { color: '#060B16' },
                    ]}
                  >
                    {bw}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        <Text style={styles.sideTitle}>
          НА КАЖДУЮ СТОРОНУ ГРИФА ({Math.max(0, (totalW - barWeight) / 2)} КГ):
        </Text>

        {/* Визуализация втулки штанги */}
        <View style={styles.barbellVisual}>
          <View style={styles.barShaft}>
            <Text style={styles.barShaftText}>{barWeight} кг</Text>
          </View>
          <View style={styles.barCollar} />
          <View style={styles.platesStack}>
            {perSide.length === 0 ? (
              <Text style={styles.emptyPlates}>Пустой гриф без блинов</Text>
            ) : (
              perSide.map((p, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.plateBlock,
                    {
                      backgroundColor: PLATE_COLORS[p] || COLORS.neon,
                      height: Math.max(36, Math.min(74, 32 + p * 1.6)),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.plateText,
                      p === 5 && { color: '#060B16' },
                    ]}
                  >
                    {p}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>

        <View style={styles.QuickPresets}>
          {[40, 60, 80, 100, 120, 140].map((preset) => (
            <TouchableOpacity
              key={preset}
              style={styles.presetChip}
              onPress={() => setWeightStr(String(preset))}
            >
              <Text style={styles.presetText}>{preset} кг</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.applyBtn}
          onPress={() => {
            onApplyWeight(weightStr);
            onClose();
          }}
        >
          <Check size={16} color="#060B16" />
          <Text style={styles.applyText}>Подставить {totalW} кг в подход</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(2, 5, 10, 0.85)',
    justifyContent: 'center',
    padding: 16,
    zIndex: 100,
  },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    padding: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
  },
  input: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    height: 42,
    paddingHorizontal: 12,
    color: COLORS.neon,
    fontSize: 17,
    fontWeight: '900',
  },
  barSwitch: {
    flexDirection: 'row',
    gap: 4,
    height: 42,
  },
  barChip: {
    flex: 1,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barChipActive: {
    backgroundColor: COLORS.neon,
    borderColor: COLORS.neon,
  },
  barChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
  sideTitle: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  barbellVisual: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgDeep,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 96,
    marginBottom: 12,
  },
  barShaft: {
    width: 48,
    height: 16,
    backgroundColor: '#475569',
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barShaftText: {
    color: '#F8FAFC',
    fontSize: 9,
    fontWeight: '900',
  },
  barCollar: {
    width: 8,
    height: 30,
    backgroundColor: '#94A3B8',
    marginRight: 4,
  },
  platesStack: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    flex: 1,
  },
  plateBlock: {
    minWidth: 24,
    paddingHorizontal: 5,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  emptyPlates: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginLeft: 8,
  },
  QuickPresets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  presetChip: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  presetText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  applyBtn: {
    backgroundColor: COLORS.neon,
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  applyText: {
    color: '#060B16',
    fontSize: 13,
    fontWeight: '900',
  },
});
