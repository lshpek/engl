import React from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../constants/theme';
import { playUiFeedbackSound } from '../../utils/calculations';
import { UserPreferences, UserProfile } from '../../types';

export interface WorkoutAndSystemTabsProps {
  styles: any;
  settingsTab: 'ai' | 'workout' | 'system';
  activeProfile: UserProfile | undefined;
  prefs: UserPreferences;
  handleTogglePreference: (key: keyof UserPreferences) => void;
  handleToggleCardio: () => void;
}

export const WorkoutAndSystemTabs: React.FC<WorkoutAndSystemTabsProps> = React.memo(({
  styles,
  settingsTab,
  activeProfile,
  prefs,
  handleTogglePreference,
  handleToggleCardio,
}) => {
  return (
    <>
        {settingsTab === 'workout' && activeProfile && (
          <View style={styles.togglesList}>
            {(
              [
                ['showProgressionHints', 'Двойная прогрессия весов', 'Авторасчёт веса и повторов по подходам'],
                ['showWarmupBuilder', 'Генератор разминки', 'Кнопка +3 разминочных сета (50 / 70 / 85%)'],
                ['showPlateauWarnings', 'Детектор застоя (плато)', 'Предупреждает при застое 3 сессии подряд'],
                ['showRirSelector', 'Запас повторений (RIR)', 'Отметка RIR 0–3 для точного контроля нагрузки'],
                ['autoStartRestTimer', 'Автостарт таймера отдыха', 'Запускает хронограф сразу после подхода'],
              ] as [keyof UserPreferences, string, string][]
            ).map(([key, label, sub], idx) => {
              const enabled = prefs[key];
              return (
                <TouchableOpacity key={key} style={[styles.toggleRow, idx > 0 && styles.groupedRowDivider]} onPress={() => handleTogglePreference(key)} activeOpacity={0.8}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.toggleLabel}>{label}</Text>
                    <Text style={styles.toggleSub}>{sub}</Text>
                  </View>
                  <View style={[styles.switchPill, enabled && styles.switchPillOn]}>
                    <Text style={[styles.switchPillText, enabled && { color: COLORS.onAccent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{enabled ? 'Вкл' : 'Выкл'}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {settingsTab === 'system' && activeProfile && (
          <View style={styles.togglesList}>
            {(
              [
                ['soundEnabled', 'Отклик и вибрация (Haptics)', 'Тактильный отклик кнопок и сигнал таймера'],
                ['workoutRemindersEnabled', 'Напоминания о тренировках', 'Пн / Ср / Пт в 10:00 — короткий пуш в день зала'],
                ['sleepCheckinEnabled', 'Утренний чек-ин сна', 'Тихий пуш в 09:30 с кнопками 6 ч / 7.5 ч / 8.5 ч'],
                ['weeklyCheckinEnabled', 'Воскресный отчёт формы', 'Тихое напоминание в Вс 11:00 (вес и фото)'],
                ['nutritionCheckinEnabled', 'Вечерний чек-ин КБЖУ', 'Тихий пуш в 20:30, чтобы закрыть норму белка'],
                ['chuggerEnabled', 'Помощник «Хирон»', 'Плавающий качок-олимпиец справа внизу с подсказками и мемами'],
              ] as [keyof UserPreferences, string, string][]
            ).map(([key, label, sub], idx) => {
              const enabled = prefs[key];
              return (
                <TouchableOpacity key={key} style={[styles.toggleRow, idx > 0 && styles.groupedRowDivider]} onPress={() => handleTogglePreference(key)} activeOpacity={0.8}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.toggleLabel}>{label}</Text>
                    <Text style={styles.toggleSub}>{sub}</Text>
                  </View>
                  <View style={[styles.switchPill, enabled && styles.switchPillOn]}>
                    <Text style={[styles.switchPillText, enabled && { color: COLORS.onAccent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{enabled ? 'Вкл' : 'Выкл'}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={[styles.toggleRow, styles.groupedRowDivider]} onPress={handleToggleCardio} activeOpacity={0.8}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.toggleLabel}>Кардио после силовой</Text>
                <Text style={styles.toggleSub}>Добавляет расход кардио в дневную норму КБЖУ</Text>
              </View>
              <View style={[styles.switchPill, activeProfile.cardioEnabled !== false && styles.switchPillOn]}>
                <Text style={[styles.switchPillText, activeProfile.cardioEnabled !== false && { color: COLORS.onAccent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                  {activeProfile.cardioEnabled !== false ? 'Вкл' : 'Выкл'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        )}
    </>
  );
});
