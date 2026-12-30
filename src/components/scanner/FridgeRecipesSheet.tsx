import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { X, Check, Plus } from 'lucide-react-native';
import { COLORS, useThemeStyles } from '../../constants/theme';

export interface FridgeRecipeItem {
  id: string;
  title: string;
  ingredientsText: string;
  grams: number;
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
  cookMinutes: number;
}

export interface FridgeReviewData {
  detectedProducts: string[];
  recipes: FridgeRecipeItem[];
}

interface FridgeRecipesSheetProps {
  reviewFridge: FridgeReviewData;
  addedFridgeIds: Record<string, boolean>;
  onAddRecipe: (recipe: FridgeRecipeItem) => void;
  onResetToCamera: () => void;
  styles: Record<string, any>;
  textColor: string;
  bgColor: string;
}

export const FridgeRecipesSheet: React.FC<FridgeRecipesSheetProps> = React.memo(({
  reviewFridge,
  addedFridgeIds,
  onAddRecipe,
  onResetToCamera,
  styles,
  textColor,
  bgColor,
}) => {
  const localStyles = useThemeStyles(createLocalStyles);
  return (
    <View style={styles.reviewSheet}>
      <View style={styles.reviewHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.reviewTitle}>Рецепты из холодильника</Text>
          <Text style={styles.reviewSub}>
            Найдено: {reviewFridge.detectedProducts.slice(0, 5).join(', ')}
          </Text>
        </View>
        <TouchableOpacity style={styles.hudBtn} onPress={onResetToCamera}>
          <X size={18} color={textColor} />
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.reviewScroll}
        contentContainerStyle={{ gap: 8 }}
        showsVerticalScrollIndicator={false}
      >
        {reviewFridge.recipes.map((r) => {
          const added = !!addedFridgeIds[r.id];
          return (
            <View key={r.id} style={localStyles.fridgeCard}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.reviewItemName}>{r.title}</Text>
                <Text style={styles.reviewItemNote}>{r.ingredientsText}</Text>
                <Text style={styles.reviewItemMacros}>
                  ~{r.kcal} ккал · Б {r.protein} / Ж {r.fats} / У {r.carbs} ({r.cookMinutes} мин)
                </Text>
              </View>
              <TouchableOpacity
                style={[localStyles.fridgeAddBtn, added && localStyles.fridgeAddBtnDone]}
                onPress={() => onAddRecipe(r)}
                disabled={added}
              >
                {added ? <Check size={15} color="#4ADE80" /> : <Plus size={16} color={bgColor} />}
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
      <TouchableOpacity style={styles.retakeBtn} onPress={onResetToCamera} activeOpacity={0.82}>
        <Text style={styles.retakeBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Вернуться к камере</Text>
      </TouchableOpacity>
    </View>
  );
});

const createLocalStyles = () =>
  StyleSheet.create({
    fridgeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: 'rgba(255, 255, 255, 0.04)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255, 255, 255, 0.10)',
      borderRadius: 14,
      padding: 12,
    },
    fridgeAddBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: COLORS.neon,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fridgeAddBtnDone: {
      backgroundColor: 'rgba(74, 222, 128, 0.16)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(74, 222, 128, 0.45)',
    },
  });
