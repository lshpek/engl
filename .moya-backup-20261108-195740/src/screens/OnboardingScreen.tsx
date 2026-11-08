import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { COLORS, GOAL_LABELS, AVATAR_COLORS } from '../constants/theme';
import { GenderType, GoalType, UserProfile } from '../types';
import { UserPlus, Check, ArrowRight, X } from 'lucide-react-native';

interface Props {
  defaultEmail: string;
  defaultName?: string;
  isAddingAdditional?: boolean;
  onSaveProfile: (profile: UserProfile) => void;
  onCancel?: () => void;
}

export const OnboardingScreen: React.FC<Props> = ({
  defaultEmail,
  defaultName = '',
  isAddingAdditional = false,
  onSaveProfile,
  onCancel,
}) => {
  const [name, setName] = useState(defaultName || 'Атлет #1');
  const [gender, setGender] = useState<GenderType>('male');
  const [age, setAge] = useState('16');
  const [weight, setWeight] = useState('72');
  const [height, setHeight] = useState('175');
  const [goal, setGoal] = useState<GoalType>('mass');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);

  const handleSubmit = () => {
    const parsedWeight = parseFloat(weight.replace(',', '.')) || 72;
    const parsedHeight = parseFloat(height.replace(',', '.')) || 175;
    const parsedAge = parseInt(age, 10) || 16;

    const now = new Date().toISOString();
    const newProfile: UserProfile = {
      id: 'prof_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      name: name.trim() || 'Атлет',
      email: defaultEmail,
      avatarColor,
      gender,
      age: parsedAge,
      weight: parsedWeight,
      height: parsedHeight,
      goal,
      weightHistory: [{ date: now.split('T')[0], weight: parsedWeight }],
      createdAt: now,
    };

    onSaveProfile(newProfile);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <UserPlus size={22} color={COLORS.neon} />
            <Text style={styles.title}>
              {isAddingAdditional ? 'НОВЫЙ ПРОФИЛЬ АТЛЕТА' : 'СТАРТОВЫЙ ПРОФИЛЬ'}
            </Text>
          </View>
          {isAddingAdditional && onCancel && (
            <TouchableOpacity style={styles.closeBtn} onPress={onCancel}>
              <X size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.subtitle}>
          Настрой антропометрию и главную цель. На один Google-аккаунт можно создавать бесконечное число независимых профилей.
        </Text>

        <Text style={styles.sectionLabel}>ИМЯ ПРОФИЛЯ И ЦВЕТ МЕТКИ</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Например: Основной / Набор / Друг"
          placeholderTextColor={COLORS.textMuted}
        />

        <View style={styles.colorRow}>
          {AVATAR_COLORS.map((c) => (
            <TouchableOpacity
              key={c}
              style={[
                styles.colorSwatch,
                { backgroundColor: c },
                avatarColor === c && styles.colorSwatchActive,
              ]}
              onPress={() => setAvatarColor(c)}
            >
              {avatarColor === c && <Check size={14} color="#07090E" />}
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionLabel}>ПОЛ</Text>
        <View style={styles.row2}>
          <TouchableOpacity
            style={[styles.toggleBtn, gender === 'male' && styles.toggleBtnActive]}
            onPress={() => setGender('male')}
          >
            <Text
              style={[
                styles.toggleBtnText,
                gender === 'male' && styles.toggleBtnTextActive,
              ]}
            >
              Мужской
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, gender === 'female' && styles.toggleBtnActive]}
            onPress={() => setGender('female')}
          >
            <Text
              style={[
                styles.toggleBtnText,
                gender === 'female' && styles.toggleBtnTextActive,
              ]}
            >
              Женский
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>АНТРОПОМЕТРИЯ</Text>
        <View style={styles.metricsRow}>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Возраст (лет)</Text>
            <TextInput
              style={styles.metricInput}
              value={age}
              onChangeText={setAge}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Вес тела (кг)</Text>
            <TextInput
              style={styles.metricInput}
              value={weight}
              onChangeText={setWeight}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Рост (см)</Text>
            <TextInput
              style={styles.metricInput}
              value={height}
              onChangeText={setHeight}
              keyboardType="numeric"
            />
          </View>
        </View>

        <Text style={styles.sectionLabel}>ГЛАВНАЯ ЦЕЛЬ ТРЕНИРОВОК</Text>
        <View style={styles.goalsList}>
          {(['mass', 'strength', 'recomp', ...(Number.parseInt(age, 10) >= 18 ? ['cut' as GoalType] : [])] as GoalType[]).map((gKey) => {
            const info = GOAL_LABELS[gKey];
            const active = goal === gKey;
            return (
              <TouchableOpacity
                key={gKey}
                style={[styles.goalCard, active && styles.goalCardActive]}
                onPress={() => setGoal(gKey)}
                activeOpacity={0.85}
              >
                <View style={styles.goalHeader}>
                  <Text style={[styles.goalTitle, active && { color: COLORS.neon }]}>
                    {info.title}
                  </Text>
                  <View
                    style={[
                      styles.goalTag,
                      active && { backgroundColor: COLORS.neon },
                    ]}
                  >
                    <Text
                      style={[
                        styles.goalTagText,
                        active && { color: '#07090E' },
                      ]}
                    >
                      {info.tag}
                    </Text>
                  </View>
                </View>
                <Text style={styles.goalDesc}>{info.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleSubmit}
          activeOpacity={0.85}
        >
          <Text style={styles.submitButtonText}>
            {isAddingAdditional ? 'СОХРАНИТЬ И АКТИВИРОВАТЬ ПРОФИЛЬ' : 'ЗАПУСТИТЬ IRON FORGE'}
          </Text>
          <ArrowRight size={18} color="#07090E" />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.bgDeep,
    padding: 16,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 18,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 8,
  },
  input: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    color: COLORS.textPrimary,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  colorRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  toggleBtn: {
    flex: 1,
    height: 46,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnActive: {
    backgroundColor: COLORS.neonDim,
    borderColor: COLORS.neon,
  },
  toggleBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
  toggleBtnTextActive: {
    color: COLORS.neon,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  metricCol: {
    flex: 1,
  },
  metricLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  metricInput: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    height: 48,
    textAlign: 'center',
    color: COLORS.neon,
    fontSize: 18,
    fontWeight: '900',
  },
  goalsList: {
    gap: 10,
    marginBottom: 20,
  },
  goalCard: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
  },
  goalCardActive: {
    borderColor: COLORS.neon,
    backgroundColor: COLORS.neonDim,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  goalTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  goalTag: {
    backgroundColor: COLORS.bgInput,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  goalTagText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '900',
  },
  goalDesc: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  submitButton: {
    backgroundColor: COLORS.neon,
    height: 54,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  submitButtonText: {
    color: '#07090E',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
