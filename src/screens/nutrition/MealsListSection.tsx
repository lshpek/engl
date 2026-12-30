import React from 'react';
import { AnimatedPressableCard } from '../../components/AnimatedPressableCard';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  ClipboardPaste,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  SendHorizontal,
  Trash2,
} from 'lucide-react-native';
import { AiOrbBadge } from '../../components/AiOrbBadge';
import { COLORS, HIT_SLOP_SM } from '../../constants/theme';
import { LoggedFoodEntry, MealType } from '../../types';
import { GeminiModalTab } from '../../components/GeminiNutritionModal';
import { mealForEntry, MEALS, round1, totalFor } from './helpers';

export interface MealsListSectionProps {
  styles: any;
  quickAiText: string;
  setQuickAiText: (s: string) => void;
  handleQuickAiSubmit: () => void;
  openGeminiModal: (tab: GeminiModalTab) => void;
  selectedDayLogs: LoggedFoodEntry[];
  yesterdayLogs: LoggedFoodEntry[];
  openFoodPicker: (meal: MealType) => void;
  handleRepeatYesterdayMeal: (meal: MealType) => void;
  handleRepeatYesterdayDay: () => void;
  openEntryEditor: (entry: LoggedFoodEntry) => void;
  handleDeleteEntry: (id: string) => void;
}

export const MealsListSection: React.FC<MealsListSectionProps> = React.memo(({
  styles,
  quickAiText,
  setQuickAiText,
  handleQuickAiSubmit,
  openGeminiModal,
  selectedDayLogs,
  yesterdayLogs,
  openFoodPicker,
  handleRepeatYesterdayMeal,
  handleRepeatYesterdayDay,
  openEntryEditor,
  handleDeleteEntry,
}) => {
  const canRepeatYesterdayDay = selectedDayLogs.length === 0 && yesterdayLogs.length > 0;
  return (
    <>
        <View style={styles.geminiComposerCard}>
          <View style={styles.geminiComposerRow}>
            <AiOrbBadge size={20} style={{ marginLeft: 4 }} />
            <TextInput
              style={styles.quickAiInput}
              value={quickAiText}
              onChangeText={setQuickAiText}
              placeholder="Опиши еду или спроси нутрициолога…"
              placeholderTextColor={COLORS.textMuted}
              returnKeyType="send"
              onSubmitEditing={handleQuickAiSubmit}
            />
            <TouchableOpacity
              style={styles.quickAiSendBtn}
              onPress={handleQuickAiSubmit}
              activeOpacity={0.82}
              hitSlop={HIT_SLOP_SM}
              accessibilityRole="button"
              accessibilityLabel="Отправить запрос AI"
            >
              <SendHorizontal size={16} strokeWidth={2.2} color={COLORS.neon} />
            </TouchableOpacity>
          </View>
          <View style={styles.geminiSubPills}>
            <TouchableOpacity style={styles.geminiSubPill} onPress={() => openGeminiModal('photo')} activeOpacity={0.8} accessibilityRole="button">
              <MessageSquare size={12} color={COLORS.neon} />
              <Text style={styles.geminiSubPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>Чат</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.geminiSubPill} onPress={() => openGeminiModal('clipboard')} activeOpacity={0.8} accessibilityRole="button">
              <ClipboardPaste size={12} color={COLORS.cyan} />
              <Text style={styles.geminiSubPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>Вставить</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.geminiSubPill} onPress={() => openGeminiModal('report')} activeOpacity={0.8} accessibilityRole="button">
              <FileText size={12} color={COLORS.gold} />
              <Text style={styles.geminiSubPillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>Отчёт .TXT</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Приёмы пищи</Text>
          {canRepeatYesterdayDay ? (
            <TouchableOpacity
              style={styles.repeatDayBtn}
              onPress={handleRepeatYesterdayDay}
              activeOpacity={0.78}
              hitSlop={HIT_SLOP_SM}
              accessibilityRole="button"
              accessibilityLabel={`Повторить вчерашний день: ${yesterdayLogs.length} поз.`}
            >
              <RotateCcw size={11} color={COLORS.cyan} />
              <Text style={styles.repeatDayText}>Как вчера · {yesterdayLogs.length}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.sectionMeta}>{selectedDayLogs.length} записей</Text>
          )}
        </View>
        {MEALS.map((meal) => {
          const entries = selectedDayLogs.filter((entry) => mealForEntry(entry) === meal.id);
          const prevMealCount = yesterdayLogs.filter((entry) => mealForEntry(entry) === meal.id).length;
          const total = totalFor(entries);
          return (
            <View key={meal.id} style={styles.mealCard}>
              <TouchableOpacity
                style={styles.mealHeader}
                activeOpacity={0.82}
                onPress={() => openFoodPicker(meal.id)}
                accessibilityRole="button"
                accessibilityHint="Открыть выбор продукта"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.mealTitleRow}>
                    <View
                      style={[
                        styles.mealDot,
                        {
                          backgroundColor:
                            meal.id === 'breakfast'
                              ? COLORS.gold
                              : meal.id === 'lunch'
                                ? COLORS.neon
                                : meal.id === 'dinner'
                                  ? '#A78BFA'
                                  : COLORS.success,
                        },
                      ]}
                    />
                    <Text style={styles.mealTitle}>{meal.title}</Text>
                  </View>
                  <Text style={styles.mealHint} numberOfLines={1}>
                    {entries.length
                      ? `Б ${round1(total.protein)}  Ж ${round1(total.fats)}  У ${round1(total.carbs)}`
                      : meal.hint}
                  </Text>
                </View>
                {prevMealCount > 0 && entries.length === 0 && (
                  <TouchableOpacity style={styles.repeatMealBtn} onPress={() => handleRepeatYesterdayMeal(meal.id)} activeOpacity={0.78} accessibilityRole="button">
                    <RotateCcw size={11} color={COLORS.cyan} />
                    <Text style={styles.repeatMealText}>Как вчера</Text>
                  </TouchableOpacity>
                )}
                <Text style={styles.mealKcal}>
                  {Math.round(total.kcal)} <Text style={styles.mealKcalUnit}>ккал</Text>
                </Text>
                <TouchableOpacity
                  style={styles.mealAddButton}
                  onPress={() => openFoodPicker(meal.id)}
                  activeOpacity={0.78}
                  accessibilityRole="button"
                  accessibilityLabel={`Добавить продукт в приём: ${meal.title}`}
                >
                  <Plus size={15} color={COLORS.neon} />
                </TouchableOpacity>
              </TouchableOpacity>
              {entries.map((entry) => (
                <View key={entry.id} style={styles.foodRow}>
                  <TouchableOpacity style={{ flex: 1, minWidth: 0 }} onPress={() => openEntryEditor(entry)} activeOpacity={0.75} accessibilityRole="button">
                    <Text style={styles.foodName} numberOfLines={1}>{entry.name}</Text>
                    <Text style={styles.foodDetail} numberOfLines={1}>
                      {entry.grams} г   Б {round1(entry.protein)}  Ж {round1(entry.fats)}  У {round1(entry.carbs)}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.foodKcal}>{Math.round(entry.kcal)}</Text>
                  <TouchableOpacity
                    style={styles.rowIconButton}
                    onPress={() => openEntryEditor(entry)}
                    activeOpacity={0.75}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Редактировать: ${entry.name}`}
                  >
                    <Pencil size={12} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.rowIconButton, styles.rowIconButtonDanger]}
                    onPress={() => handleDeleteEntry(entry.id)}
                    activeOpacity={0.75}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Удалить: ${entry.name}`}
                  >
                    <Trash2 size={12} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          );
        })}

    </>
  );
});
