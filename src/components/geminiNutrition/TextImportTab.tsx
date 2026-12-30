import React from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, ClipboardPaste, Copy, Plus } from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { MealType } from '../../types';
import { ParsedFoodDraft } from '../../utils/geminiNutrition';
import { MEAL_OPTIONS } from './types';

export interface TextImportTabProps {
  styles: any;
  selectedMeal: MealType;
  setSelectedMeal: (m: MealType) => void;
  clipText: string;
  setClipText: (s: string) => void;
  clipNotice: string | null;
  clipDrafts: ParsedFoodDraft[];
  setClipDrafts: React.Dispatch<React.SetStateAction<ParsedFoodDraft[]>>;
  saveToCatalog: boolean;
  setSaveToCatalog: React.Dispatch<React.SetStateAction<boolean>>;
  handlePasteFromClipboard: () => void;
  handleCopyPrompt: () => void;
  handleParseClipText: () => void;
  handleAddClipDrafts: () => void;
}

export const TextImportTab: React.FC<TextImportTabProps> = React.memo(({
  styles,
  selectedMeal,
  setSelectedMeal,
  clipText,
  setClipText,
  clipNotice,
  clipDrafts,
  setClipDrafts,
  saveToCatalog,
  setSaveToCatalog,
  handlePasteFromClipboard,
  handleCopyPrompt,
  handleParseClipText,
  handleAddClipDrafts,
}) => {
  return (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.bodyScroll} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
              <View style={styles.mealSegmentInline}>
                {MEAL_OPTIONS.map((m) => {
                  const active = selectedMeal === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.mealChip, active && styles.mealChipActive]}
                      onPress={() => setSelectedMeal(m.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.mealChipText, active && styles.mealChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.76}>{m.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.importCard}>
                <View style={styles.importCardHeader}>
                  <Text style={styles.importCardTitle}>Список блюд или ответ AI</Text>
                  <View style={styles.importHeaderActions}>
                    <TouchableOpacity style={styles.miniActionPill} onPress={handlePasteFromClipboard} activeOpacity={0.8}>
                      <ClipboardPaste size={12} color={COLORS.neon} />
                      <Text style={[styles.miniActionText, { color: COLORS.neon }]}>Вставить</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.miniActionPill} onPress={handleCopyPrompt} activeOpacity={0.8}>
                      <Copy size={12} color={COLORS.textSecondary} />
                      <Text style={styles.miniActionText}>Промпт</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <TextInput
                  style={styles.clipTextarea}
                  value={clipText}
                  onChangeText={setClipText}
                  placeholder={'Вставь текст с КБЖУ, например:\n• Курица 200 г — 330 ккал | Б: 46 | Ж: 7 | У: 0\n• Рис отварной; 150 г; 195; 4; 0.5; 42'}
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                />

                <TouchableOpacity
                  style={[styles.parsePrimaryBtn, !clipText.trim() && styles.parsePrimaryBtnIdle]}
                  onPress={handleParseClipText}
                  activeOpacity={0.82}
                >
                  <Text style={[styles.parsePrimaryText, !clipText.trim() && styles.parsePrimaryTextIdle]}>
                    Разобрать и проверить
                  </Text>
                </TouchableOpacity>
              </View>

              {!!clipNotice && <Text style={styles.noticeText}>{clipNotice}</Text>}

              {clipDrafts.length === 0 && (
                <View style={styles.formatHintCard}>
                  <Text style={styles.formatHintTitle}>Поддерживаемые форматы</Text>
                  <Text style={styles.formatHintLine}>• Блюдо; вес г; ккал; Б; Ж; У</Text>
                  <Text style={styles.formatHintLine}>• Блюдо 200 г — 330 ккал | Б: 46 | Ж: 7 | У: 0</Text>
                  <Text style={styles.formatHintSub}>
                    Нажми «Промпт», чтобы скопировать шаблон для ChatGPT / Gemini, а затем вставь ответ сюда.
                  </Text>
                </View>
              )}

              {clipDrafts.length > 0 && (
                <View style={styles.clipDraftsBox}>
                  {clipDrafts.map((d) => (
                    <TouchableOpacity
                      key={d.id}
                      style={[styles.draftCard, d.selected && styles.draftCardSelected]}
                      onPress={() =>
                        setClipDrafts((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, selected: !x.selected } : x))
                        )
                      }
                      activeOpacity={0.8}
                    >
                      <View style={[styles.checkBox, d.selected && styles.checkBoxOn]}>
                        {d.selected && <Check size={11} color={COLORS.onAccent} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.draftName}>{d.name}, {d.grams} г</Text>
                        <Text style={styles.draftMacros}>
                          {d.kcal} ккал · Б {d.protein} · Ж {d.fats} · У {d.carbs}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}

                  <TouchableOpacity
                    style={styles.catalogToggleRow}
                    onPress={() => setSaveToCatalog((v) => !v)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkBox, saveToCatalog && styles.checkBoxOn]}>
                      {saveToCatalog && <Check size={11} color={COLORS.onAccent} />}
                    </View>
                    <Text style={styles.catalogToggleText}>Сохранять новые блюда в «Мои продукты»</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.commitBtn} onPress={handleAddClipDrafts} activeOpacity={0.82}>
                    <Plus size={14} color={COLORS.onAccent} />
                    <Text style={styles.commitBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                      Добавить выбранное ({clipDrafts.filter((d) => d.selected).length})
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
  );
});
