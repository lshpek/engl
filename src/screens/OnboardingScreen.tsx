import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { UserProfile, GoalType, GenderType } from '../types';
import {
  COLORS,
  FONTS,
  GOAL_LABELS,
  DEFAULT_PREFERENCES,
  useThemeStyles,
} from '../constants/theme';
import { localIsoDate } from '../utils/week';
import { hapticSelect } from '../utils/haptics';
import { UserPlus, ArrowRight, Check, X } from 'lucide-react-native';

interface Props {
  defaultEmail: string;
  defaultName: string;
  isAddingAdditional?: boolean;
  onSaveProfile: (profile: UserProfile) => void;
  onCancel?: () => void;
}

const AVATAR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#38BDF8', label: 'Небесный' },
  { hex: '#06B6D4', label: 'Бирюза' },
  { hex: '#3B82F6', label: 'Сапфир' },
  { hex: '#818CF8', label: 'Индиго' },
  { hex: '#10B981', label: 'Изумруд' },
  { hex: '#F59E0B', label: 'Янтарь' },
];

const GOAL_ACCENTS: Record<GoalType, string> = {
  mass: '#38BDF8',
  recomp: '#10B981',
  strength: '#F59E0B',
  maintenance: '#06B6D4',
  cut: '#818CF8',
};

function getInitials(raw: string): string {
  const clean = raw.trim();
  if (!clean) return 'Ω';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export const OnboardingScreen: React.FC<Props> = ({
  defaultName,
  isAddingAdditional = false,
  onSaveProfile,
  onCancel,
}) => {
  const styles = useThemeStyles(createStyles);
  const [name, setName] = useState(defaultName);
  const [gender, setGender] = useState<GenderType>('male');
  const [age, setAge] = useState('16');
  const [weight, setWeight] = useState('70');
  const [height, setHeight] = useState('175');
  const [goal, setGoal] = useState<GoalType>('mass');
  const [avatarColor, setAvatarColor] = useState(AVATAR_SWATCHES[0].hex);

  const selectedSwatch = AVATAR_SWATCHES.find((s) => s.hex === avatarColor) || AVATAR_SWATCHES[0];
  const displayName = name.trim() || defaultName || 'Новый профиль';
  const goalInfo = GOAL_LABELS[goal];

  const handleSubmit = () => {
    const parsedWeight = parseFloat(weight.replace(',', '.')) || 70;
    const parsedHeight = parseFloat(height.replace(',', '.')) || 175;
    const parsedAge = parseInt(age, 10) || 16;
    const today = localIsoDate(new Date());

    const newProfile: UserProfile = {
      email: '',
      id: 'prof_' + Date.now(),
      name: name.trim() || defaultName || 'Атлет',
      gender,
      age: parsedAge,
      weight: parsedWeight,
      height: parsedHeight,
      goal,
      cardioEnabled: true,
      avatarColor,
      createdAt: new Date().toISOString(),
      weightHistory: [
        {
          date: today,
          loggedAt: new Date().toISOString(),
          weight: parsedWeight,
        },
      ],
      measurementsHistory: [],
      progressPhotos: [],
      pinnedExerciseNotes: {},
      preferences: { ...DEFAULT_PREFERENCES },
      foodLogs: [],
      customFoods: [],
    };

    onSaveProfile(newProfile);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <View style={[styles.headerIconBox, { backgroundColor: `${avatarColor}1E`, borderColor: `${avatarColor}55` }]}>
              <UserPlus size={16} color={avatarColor} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={1}>
                {isAddingAdditional ? 'Новый профиль' : 'Стартовый профиль'}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                Независимые данные, тренировки и рацион
              </Text>
            </View>
          </View>
          {isAddingAdditional && onCancel && (
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onCancel}
              hitSlop={10}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Закрыть"
            >
              <X size={16} color="#CBD5E1" />
            </TouchableOpacity>
          )}
        </View>

        {/* LIVE PROFILE PREVIEW — immediately shows chosen avatar color, name & goal */}
        <View style={[styles.previewCard, { borderColor: `${avatarColor}44` }]}>
          <View
            style={[
              styles.previewAvatar,
              { backgroundColor: `${avatarColor}22`, borderColor: avatarColor },
            ]}
          >
            <Text style={[styles.previewInitials, { color: avatarColor }]}>
              {getInitials(displayName)}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.previewName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.previewMeta} numberOfLines={1}>
              {gender === 'male' ? 'Муж.' : 'Жен.'} · {age || '16'} л · {weight || '70'} кг · {height || '175'} см
            </Text>
          </View>
          <View style={[styles.previewGoalPill, { backgroundColor: `${GOAL_ACCENTS[goal]}1F`, borderColor: `${GOAL_ACCENTS[goal]}55` }]}>
            <Text style={[styles.previewGoalText, { color: GOAL_ACCENTS[goal] }]} numberOfLines={1}>
              {goalInfo.tag}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Имя профиля</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Например: Основной / Набор / Друг"
          placeholderTextColor={COLORS.textMuted}
        />

        <View style={styles.colorHeaderRow}>
          <Text style={styles.sectionLabelInline}>Цвет аватара и бейджа</Text>
          <Text style={[styles.colorNameBadge, { color: avatarColor }]}>{selectedSwatch.label}</Text>
        </View>
        <View style={styles.colorRow}>
          {AVATAR_SWATCHES.map((sw) => {
            const active = avatarColor === sw.hex;
            return (
              <TouchableOpacity
                key={sw.hex}
                style={[
                  styles.colorOuterRing,
                  active && { borderColor: sw.hex, backgroundColor: `${sw.hex}20` },
                ]}
                onPress={() => {
                  hapticSelect();
                  setAvatarColor(sw.hex);
                }}
                activeOpacity={0.82}
                accessibilityLabel={`Цвет аватара ${sw.label}`}
              >
                <View style={[styles.colorDot, { backgroundColor: sw.hex }]}>
                  {active && <Check size={14} color="#060C18" strokeWidth={2.8} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Пол</Text>
        <View style={styles.genderTrack}>
          {(['male', 'female'] as GenderType[]).map((g) => {
            const active = gender === g;
            return (
              <TouchableOpacity
                key={g}
                style={[
                  styles.genderBtn,
                  active && {
                    backgroundColor: `${avatarColor}1E`,
                    borderColor: `${avatarColor}66`,
                  },
                ]}
                onPress={() => {
                  hapticSelect();
                  setGender(g);
                }}
                activeOpacity={0.82}
              >
                <Text style={[styles.genderText, active && { color: COLORS.textPrimary, fontWeight: '700' }]}>
                  {g === 'male' ? 'Мужской' : 'Женский'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Антропометрия</Text>
        <View style={styles.metricsRow}>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Возраст</Text>
            <View style={styles.metricField}>
              <TextInput
                style={styles.metricInput}
                value={age}
                onChangeText={setAge}
                keyboardType="numeric"
              />
              <Text style={styles.metricUnit}>лет</Text>
            </View>
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Вес</Text>
            <View style={styles.metricField}>
              <TextInput
                style={styles.metricInput}
                value={weight}
                onChangeText={setWeight}
                keyboardType="numeric"
              />
              <Text style={styles.metricUnit}>кг</Text>
            </View>
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Рост</Text>
            <View style={styles.metricField}>
              <TextInput
                style={styles.metricInput}
                value={height}
                onChangeText={setHeight}
                keyboardType="numeric"
              />
              <Text style={styles.metricUnit}>см</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Главная цель</Text>
        <View style={styles.goalsList}>
          {(['mass', 'recomp', 'strength', 'maintenance', 'cut'] as GoalType[]).map((gKey) => {
            const info = GOAL_LABELS[gKey];
            const accent = GOAL_ACCENTS[gKey];
            const isSelected = goal === gKey;
            return (
              <TouchableOpacity
                key={gKey}
                style={[
                  styles.goalCard,
                  isSelected && {
                    backgroundColor: `${accent}14`,
                    borderColor: `${accent}66`,
                    borderLeftWidth: 3,
                    borderLeftColor: accent,
                  },
                ]}
                onPress={() => {
                  hapticSelect();
                  setGoal(gKey);
                }}
                activeOpacity={0.82}
              >
                <View style={styles.goalHeader}>
                  <Text style={[styles.goalTitle, isSelected && { color: COLORS.textPrimary }]}>
                    {info.title}
                  </Text>
                  <View
                    style={[
                      styles.goalTag,
                      isSelected && { backgroundColor: `${accent}24`, borderColor: `${accent}66` },
                    ]}
                  >
                    <Text style={[styles.goalTagText, isSelected && { color: accent }]}>
                      {info.tag}
                    </Text>
                  </View>
                </View>
                <Text style={styles.goalDesc}>{info.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.offlineHintBox}>
          <Text style={styles.offlineHintText}>
            Тренировки, прогрессия и база еды работают офлайн сразу. Сканер и ассистент подключаются в «Профиль → Расширенные».
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.submitButton, { backgroundColor: avatarColor }]}
          onPress={handleSubmit}
          activeOpacity={0.85}
        >
          <Text style={styles.submitButtonText} numberOfLines={1}>
            {isAddingAdditional ? 'Сохранить профиль' : 'Запустить приложение'}
          </Text>
          <ArrowRight size={16} color="#060C18" strokeWidth={2.4} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const createStyles = () => StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.bgDeep,
    paddingHorizontal: 14,
    paddingVertical: 16,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: COLORS.bgSheet,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.glassEdgeTop,
    padding: 18,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 10,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  headerIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    letterSpacing: -0.2,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    marginBottom: 14,
  },
  previewAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  previewInitials: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: FONTS.bold,
    letterSpacing: 0.4,
  },
  previewName: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
    fontFamily: FONTS.bold,
  },
  previewMeta: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  previewGoalPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  previewGoalText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 7,
    marginTop: 8,
  },
  colorHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 8,
  },
  sectionLabelInline: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  colorNameBadge: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  input: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    color: COLORS.textPrimary,
    paddingHorizontal: 13,
    height: 44,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
  },
  colorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  colorOuterRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderTrack: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 13,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
    marginBottom: 10,
  },
  genderBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  metricCol: {
    flex: 1,
    minWidth: 0,
  },
  metricLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 5,
  },
  metricField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    height: 44,
    paddingHorizontal: 10,
    gap: 4,
  },
  metricInput: {
    flex: 1,
    minWidth: 0,
    color: COLORS.textPrimary,
    fontSize: 15.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
  metricUnit: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  goalsList: {
    gap: 7,
    marginBottom: 14,
  },
  goalCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
    gap: 8,
  },
  goalTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
    flex: 1,
  },
  goalTag: {
    backgroundColor: 'rgba(148, 163, 184, 0.10)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 7,
  },
  goalTagText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  goalDesc: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 16.5,
  },
  offlineHintBox: {
    backgroundColor: COLORS.bgInput,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  offlineHintText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  submitButton: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  submitButtonText: {
    color: COLORS.onAccent,
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
