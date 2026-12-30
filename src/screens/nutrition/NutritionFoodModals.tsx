import React from 'react';
import {
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { FoodCatalogItem, LoggedFoodEntry, MealType } from '../../types';
import {
  CATEGORIES,
  categoryName,
  FoodCategory,
  MEALS,
  ProductForm,
} from './helpers';
import { FormNumberField } from './NutritionWidgets';

export interface NutritionFoodModalsProps {
  styles: any;
  width: number;
  height: number;
  isKeyboardVisible: boolean;
  stableViewport: { width: number; height: number };
  foodPickerAnim: any;
  setShowFoodPicker: (v: boolean) => void;
  selectedMeal: MealType;
  setSelectedMeal: (m: MealType) => void;
  foodSearch: string;
  setFoodSearch: (s: string) => void;
  foodCategory: FoodCategory | 'favorites';
  setFoodCategory: (c: FoodCategory | 'favorites') => void;
  filteredFoods: FoodCatalogItem[];
  favoriteFoodIds: string[];
  toggleFavoriteFood: (id: string) => void;
  selectedFoodId: string | null;
  setSelectedFoodId: (id: string | null) => void;
  selectedFood: FoodCatalogItem | null;
  selectedPortionOptionId: string | null;
  setSelectedPortionOptionId: (id: string | null) => void;
  gramsInput: string;
  setGramsInput: (s: string) => void;
  handleAddFood: () => void;
  openCustomProductEditor: (food?: FoodCatalogItem) => void;
  customEditorAnim: any;
  closeCustomProductEditor: () => void;
  productForm: ProductForm;
  setProductField: <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => void;
  productError: string | null;
  handleSaveCustomProduct: () => void;
  editEntryAnim: any;
  editingEntry: LoggedFoodEntry | null;
  setEditingEntry: (e: LoggedFoodEntry | null) => void;
  editingGrams: string;
  setEditingGrams: (s: string) => void;
  handleSaveEntryEdit: () => void;
  handleDeleteEntry: (id: string) => void;
  camChoiceAnim: any;
  setCameraChoiceVisible: (v: boolean) => void;
  handleDirectPhotoPick: (source: 'camera' | 'gallery') => void | Promise<void>;
}

export const NutritionFoodModals: React.FC<NutritionFoodModalsProps> = React.memo(({
  styles,
  width,
  height,
  isKeyboardVisible,
  stableViewport,
  foodPickerAnim,
  setShowFoodPicker,
  selectedMeal,
  setSelectedMeal,
  foodSearch,
  setFoodSearch,
  foodCategory,
  setFoodCategory,
  filteredFoods,
  favoriteFoodIds,
  toggleFavoriteFood,
  selectedFoodId,
  setSelectedFoodId,
  selectedFood,
  selectedPortionOptionId,
  setSelectedPortionOptionId,
  gramsInput,
  setGramsInput,
  handleAddFood,
  openCustomProductEditor,
  customEditorAnim,
  closeCustomProductEditor,
  productForm,
  setProductField,
  productError,
  handleSaveCustomProduct,
  editEntryAnim,
  editingEntry,
  setEditingEntry,
  editingGrams,
  setEditingGrams,
  handleSaveEntryEdit,
  handleDeleteEntry,
  camChoiceAnim,
  setCameraChoiceVisible,
  handleDirectPhotoPick,
}) => {
  const [gramsFocused, setGramsFocused] = React.useState(false);
  const compactForGrams = isKeyboardVisible && gramsFocused && !!selectedFood;
  return (
    <>
      {foodPickerAnim.mounted && (
      <Modal visible transparent animationType="none" onRequestClose={() => setShowFoodPicker(false)}>
        <Animated.View style={[styles.modalBackdrop, isKeyboardVisible && styles.modalBackdropKeyboard, foodPickerAnim.backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowFoodPicker(false)} />
          <Animated.View style={[
            styles.modalSheet,
            styles.foodPickerSheet,
            foodPickerAnim.sheetStyle,
            {
              ...(compactForGrams
                ? { maxHeight: Math.min(height - 40, 440) }
                : { height: isKeyboardVisible ? Math.min(height - 36, 460) : Math.min(height * 0.82, 660) }),
              width: Math.min(stableViewport.width - 20, 420),
            }
          ]}>
            <View style={styles.modalHeader} {...foodPickerAnim.dragHandleHandlers}>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.modalEyebrow}>Локальная база</Text><Text style={styles.modalTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Добавить продукт</Text></View>
              <TouchableOpacity style={styles.modalClose} onPress={() => setShowFoodPicker(false)}><X size={18} color={COLORS.textSecondary} /></TouchableOpacity>
            </View>
            {!compactForGrams && (
              <>
            <View style={styles.searchBox}><Search size={15} color={COLORS.textSecondary} /><TextInput value={foodSearch} onChangeText={(value) => { setFoodSearch(value); setSelectedFoodId(null); setSelectedPortionOptionId(null); }} placeholder="Найти продукт..." placeholderTextColor={COLORS.textMuted} style={styles.searchInput} /></View>
            <View style={styles.categoryBar} pointerEvents="auto">
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.categoryScroller}
                contentContainerStyle={styles.categoryContent}
                keyboardShouldPersistTaps="always"
              >
                {CATEGORIES.map((category) => (
                  <TouchableOpacity
                    key={category.id}
                    style={[styles.categoryChip, foodCategory === category.id && styles.categoryChipActive]}
                    onPress={() => { setFoodCategory(category.id); setSelectedFoodId(null); setSelectedPortionOptionId(null); }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.categoryChipText, foodCategory === category.id && styles.categoryChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{category.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <TouchableOpacity style={styles.createCustomInlineButton} onPress={() => openCustomProductEditor()} activeOpacity={0.8}>
              <Plus size={13} color={COLORS.neon} />
              <Text style={styles.createCustomInlineText}>Добавить свой продукт</Text>
            </TouchableOpacity>
            <FlatList
              data={filteredFoods}
              keyExtractor={(food) => food.id}
              style={styles.foodPickerList}
              contentContainerStyle={styles.foodPickerListContent}
              keyboardShouldPersistTaps="always"
              nestedScrollEnabled
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              removeClippedSubviews={Platform.OS === 'android'}
              renderItem={({ item: food }) => (
                <TouchableOpacity
                  style={[styles.catalogRow, selectedFoodId === food.id && styles.catalogRowActive]}
                  onPress={() => {
                    const firstOption = food.portionOptions?.[0];
                    setSelectedFoodId(food.id);
                    setSelectedPortionOptionId(firstOption?.id ?? null);
                    setGramsInput(String(firstOption?.grams ?? food.defaultGrams ?? 100));
                  }}
                  activeOpacity={0.75}
                >
                  <View style={{ flex: 1 }}><Text style={styles.catalogName}>{food.name}</Text><Text style={styles.catalogMeta}>{categoryName(food.category)}{food.brand ? `, ${food.brand}` : ''} · на 100 г</Text></View>
                  <Text style={styles.catalogKcal}>{food.kcalPer100g} ккал</Text>
                  <TouchableOpacity
                    style={styles.favStarBtn}
                    onPress={() => toggleFavoriteFood(food.id)}
                    hitSlop={8}
                    activeOpacity={0.75}
                  >
                    <Star
                      size={16}
                      color={favoriteFoodIds.includes(food.id) ? COLORS.gold : COLORS.textMuted}
                      fill={favoriteFoodIds.includes(food.id) ? COLORS.gold : 'transparent'}
                    />
                  </TouchableOpacity>
                  {selectedFoodId === food.id && <Check size={15} color={COLORS.neon} />}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <Text style={styles.noFoodsText}>Ничего не найдено. Проверь запрос или добавь продукт со своей этикетки.</Text>
              }
            />
              </>
            )}
            {selectedFood && (
              <View style={styles.selectedFoodPanel}>
                <Text style={styles.selectedFoodName}>{selectedFood.name}</Text>
                <Text style={styles.selectedFoodMacros}>На 100 г: {selectedFood.kcalPer100g} ккал   Б {selectedFood.proteinPer100g}  Ж {selectedFood.fatsPer100g}  У {selectedFood.carbsPer100g}</Text>
                {(selectedFood.sugarPer100g !== undefined || selectedFood.fiberPer100g !== undefined || selectedFood.saltPer100g !== undefined || selectedFood.fatPercent !== undefined) && (
                  <Text style={styles.selectedFoodMacros}>
                    {selectedFood.sugarPer100g !== undefined ? `Сахар ${selectedFood.sugarPer100g} г  ` : ''}
                    {selectedFood.fiberPer100g !== undefined ? `Клетчатка ${selectedFood.fiberPer100g} г  ` : ''}
                    {selectedFood.saltPer100g !== undefined ? `Соль ${selectedFood.saltPer100g} г  ` : ''}
                    {selectedFood.fatPercent !== undefined ? `Жирность ${selectedFood.fatPercent}%` : ''}
                  </Text>
                )}
                {!!selectedFood.portionOptions?.length && (
                  <View style={styles.portionOptionsBlock}>
                    <Text style={styles.fieldLabel}>Размер / категория</Text>
                    <View style={styles.portionOptionsRow}>
                      {selectedFood.portionOptions.map((option) => (
                        <TouchableOpacity
                          key={option.id}
                          style={[styles.portionOptionButton, selectedPortionOptionId === option.id && styles.portionOptionButtonActive]}
                          onPress={() => {
                            setSelectedPortionOptionId(option.id);
                            setGramsInput(String(option.grams));
                          }}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.portionOptionLabel, selectedPortionOptionId === option.id && styles.portionOptionLabelActive]}>{option.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {!!selectedFood.portionOptions.find((option) => option.id === selectedPortionOptionId)?.hint && (
                      <Text style={styles.portionOptionHint}>
                        {selectedFood.portionOptions.find((option) => option.id === selectedPortionOptionId)?.hint}. Граммы ниже — примерный вес без скорлупы
                      </Text>
                    )}
                  </View>
                )}
                <View style={styles.portionRow}>
                  <View>
                    <Text style={styles.fieldLabel}>Порция, г</Text>
                    <TextInput
                      value={gramsInput}
                      onChangeText={setGramsInput}
                      onFocus={() => setGramsFocused(true)}
                      onBlur={() => setGramsFocused(false)}
                      keyboardType="decimal-pad"
                      style={styles.portionInput}
                      placeholder="100"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Приём пищи</Text>
                    <View style={styles.mealSelectRow}>
                      {MEALS.map((meal) => (
                        <TouchableOpacity
                          key={meal.id}
                          style={[styles.mealSelectButton, selectedMeal === meal.id && styles.mealSelectButtonActive]}
                          onPress={() => setSelectedMeal(meal.id)}
                          activeOpacity={0.78}
                        >
                          <Text
                            style={[styles.mealSelectText, selectedMeal === meal.id && styles.mealSelectTextActive]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                          >
                            {meal.title}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
                <TouchableOpacity style={styles.addToDiaryButton} onPress={handleAddFood}><Plus size={15} color={COLORS.onAccent} /><Text style={styles.addToDiaryText}>Добавить в дневник</Text></TouchableOpacity>
              </View>
            )}
          </Animated.View>
        </Animated.View>
      </Modal>
      )}

      {customEditorAnim.mounted && (
      <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={closeCustomProductEditor}>
        <Animated.View style={[{ flex: 1 }, customEditorAnim.backdropStyle]}>
        <KeyboardAvoidingView style={[styles.modalBackdrop, isKeyboardVisible && styles.modalBackdropKeyboard]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeCustomProductEditor} />
          <Animated.View style={[
            styles.modalSheet,
            customEditorAnim.sheetStyle,
            {
              maxHeight: isKeyboardVisible ? Math.min(height - 30, 520) : Math.min(height * 0.92, 860),
              width: Math.min(width - 24, 460),
            }
          ]}>
            <View style={styles.modalHeader} {...customEditorAnim.dragHandleHandlers}>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.modalEyebrow}>Моя база продуктов</Text><Text style={styles.modalTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Новый продукт</Text></View>
              <TouchableOpacity style={styles.modalClose} onPress={closeCustomProductEditor}><X size={18} color={COLORS.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView style={styles.customFormScroll} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Название продукта *</Text>
              <TextInput value={productForm.name} onChangeText={(value) => setProductField('name', value)} style={styles.formInput} placeholder="Например, творог 2% марки ..." placeholderTextColor={COLORS.textMuted} />
              <Text style={styles.requiredHint}>Обязательные значения на 100 г с упаковки</Text>
              <View style={styles.formGrid}>
                <FormNumberField label="Калории, ккал *" value={productForm.kcal} onChange={(value) => setProductField('kcal', value)} />
                <FormNumberField label="Белки, г *" value={productForm.protein} onChange={(value) => setProductField('protein', value)} />
                <FormNumberField label="Жиры, г *" value={productForm.fats} onChange={(value) => setProductField('fats', value)} />
                <FormNumberField label="Углеводы, г *" value={productForm.carbs} onChange={(value) => setProductField('carbs', value)} />
              </View>
              <Text style={styles.optionalTitle}>Дополнительно</Text>
              <View style={styles.formGrid}>
                <FormNumberField label="Сахар, г" value={productForm.sugar} onChange={(value) => setProductField('sugar', value)} />
                <FormNumberField label="Клетчатка, г" value={productForm.fiber} onChange={(value) => setProductField('fiber', value)} />
                <FormNumberField label="Соль, г" value={productForm.salt} onChange={(value) => setProductField('salt', value)} />
                <FormNumberField label="Жирность, %" value={productForm.fatPercent} onChange={(value) => setProductField('fatPercent', value)} />
              </View>
              <Text style={styles.fieldLabel}>Производитель</Text>
              <TextInput value={productForm.brand} onChangeText={(value) => setProductField('brand', value)} style={styles.formInput} placeholder="Необязательно" placeholderTextColor={COLORS.textMuted} />
              <Text style={styles.fieldLabel}>Заметка</Text>
              <TextInput value={productForm.notes} onChangeText={(value) => setProductField('notes', value)} style={[styles.formInput, styles.notesInput]} placeholder="Например, вкус, сорт или особенность" placeholderTextColor={COLORS.textMuted} multiline />
              {!!productError && <Text style={styles.errorText}>{productError}</Text>}
              <TouchableOpacity style={styles.addToDiaryButton} onPress={handleSaveCustomProduct}><Check size={15} color={COLORS.onAccent} /><Text style={styles.addToDiaryText}>Сохранить продукт</Text></TouchableOpacity>
              <Text style={styles.formFootnote}>Без названия и всех четырёх значений КБЖУ продукт сохранить нельзя. После сохранения он появится в общей базе твоего профиля.</Text>
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
        </Animated.View>
      </Modal>
      )}

      {editEntryAnim.mounted && (
      <Modal visible transparent animationType="none" onRequestClose={() => setEditingEntry(null)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Animated.View style={[styles.modalBackdrop, isKeyboardVisible && styles.modalBackdropKeyboard, editEntryAnim.backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setEditingEntry(null)} />
          <Animated.View style={[styles.modalSheet, styles.editSheet, { width: Math.min(width - 28, 400) }, editEntryAnim.sheetStyle]}>
            <View style={styles.modalHeader} {...editEntryAnim.dragHandleHandlers}>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.modalEyebrow}>Изменение порции</Text><Text style={styles.modalTitle} numberOfLines={2}>{editingEntry?.name}</Text></View>
              <TouchableOpacity style={styles.modalClose} onPress={() => setEditingEntry(null)}><X size={18} color={COLORS.textSecondary} /></TouchableOpacity>
            </View>
            <Text style={styles.fieldLabel}>Новый вес, г</Text>
            <TextInput value={editingGrams} onChangeText={setEditingGrams} keyboardType="decimal-pad" style={styles.portionInput} />
            <TouchableOpacity style={styles.addToDiaryButton} onPress={handleSaveEntryEdit}><Check size={15} color={COLORS.onAccent} /><Text style={styles.addToDiaryText}>Сохранить изменения</Text></TouchableOpacity>
            <TouchableOpacity style={styles.deleteEntryButton} onPress={() => editingEntry && handleDeleteEntry(editingEntry.id)}><Trash2 size={14} color={COLORS.danger} /><Text style={styles.deleteEntryText}>Удалить запись</Text></TouchableOpacity>
          </Animated.View>
        </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
      )}
      {camChoiceAnim.mounted && (
      <Modal visible transparent animationType="none" onRequestClose={() => setCameraChoiceVisible(false)}>
        <Animated.View style={[styles.camChoiceBackdrop, camChoiceAnim.backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCameraChoiceVisible(false)} />
          <Animated.View style={[styles.camChoiceSheet, camChoiceAnim.sheetStyle]}>
            <View style={{ paddingTop: 4, paddingBottom: 4 }} {...camChoiceAnim.dragHandleHandlers}>
              <View style={styles.camChoiceGrabber} />
            </View>
            <Text style={styles.camChoiceTitle}>Добавить фото еды</Text>
            <View style={styles.camChoiceRow}>
              <TouchableOpacity
                style={[styles.camChoiceBtn, styles.camChoiceBtnPrimary]}
                onPress={() => { void handleDirectPhotoPick('camera'); }}
                activeOpacity={0.82}
              >
                <Camera size={20} color={COLORS.onAccent} />
                <Text style={styles.camChoiceBtnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>Сфотографировать</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.camChoiceBtn}
                onPress={() => { void handleDirectPhotoPick('gallery'); }}
                activeOpacity={0.82}
              >
                <ImageIcon size={20} color={COLORS.cyan} />
                <Text style={styles.camChoiceBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>Из галереи</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>
      )}
    </>
  );
});
