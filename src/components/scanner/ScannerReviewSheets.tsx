import React, { useEffect, useRef } from 'react';
import {
  Animated,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react-native';
import { AiOrbBadge } from '../AiOrbBadge';
import { COLORS } from '../../constants/theme';
import { FridgeRecipesSheet } from './FridgeRecipesSheet';
import { TechniqueResultSheet } from './TechniqueResultSheet';
import { MARBLE_BG, MARBLE_TEXT, ReviewItem, round1 } from './types';

export const ScannerReviewSheets: React.FC<{ ctx: any }> = React.memo(({ ctx }) => {
  const {
    styles,
    activeMealLabel,
    activePose,
    addedFridgeIds,
    formSavedNotice,
    setFormSavedNotice,
    handleAddFridgeRecipe,
    handleConfirmSaveReview,
    handleEditReviewGrams,
    handleToggleReviewItem,
    onSaveProgressPhoto,
    pendingPhoto,
    resetToCamera,
    reviewFormAi,
    reviewFridge,
    reviewItems,
    reviewSummary,
    reviewTechnique,
    showDetailedFormAi,
    setShowDetailedFormAi,
    showDetailedTechnique,
    setShowDetailedTechnique,
    setShowForecastModal,
    showHudToast,
  } = ctx;

  const reviewAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reviewItems) {
      reviewAnim.setValue(0);
      Animated.spring(reviewAnim, {
        toValue: 1,
        tension: 240,
        friction: 24,
        useNativeDriver: true,
      }).start();
    }
  }, [reviewItems, reviewAnim]);

  const reviewTranslateY = reviewAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [28, 0],
  });

  return (
    <>
          {/* 4C. EDITABLE FOOD / BARCODE REVIEW SHEET BEFORE SAVING */}
          {reviewItems && (
            <Animated.View style={[styles.reviewSheet, { opacity: reviewAnim, transform: [{ translateY: reviewTranslateY }] }]}>
              <View style={styles.reviewHandle} />
              <View style={styles.reviewHeader}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.reviewTitle}>Проверка перед сохранением</Text>
                  <View style={styles.reviewSubRow}>
                    <View style={styles.reviewMealPill}>
                      <Text style={styles.reviewMealPillText}>{activeMealLabel}</Text>
                    </View>
                    <Text style={styles.reviewSub} numberOfLines={1}>
                      измени граммы при необходимости
                    </Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.reviewCloseBtn} onPress={resetToCamera} activeOpacity={0.8}>
                  <X size={17} color="#E5E5EA" />
                </TouchableOpacity>
              </View>

              {!!reviewSummary && (
                <View style={styles.reviewSummaryCard}>
                  <View style={styles.reviewSummaryAccentBar} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.reviewSummaryLabelRow}>
                      <AiOrbBadge size={16} />
                      <Text style={styles.reviewSummaryLabel}>Заметка ИИ</Text>
                    </View>
                    <Text style={styles.reviewSummaryText}>{reviewSummary}</Text>
                  </View>
                </View>
              )}

              <ScrollView keyboardShouldPersistTaps="handled" style={styles.reviewScroll} contentContainerStyle={{ gap: 8, paddingBottom: 2 }} showsVerticalScrollIndicator={false}>
                {reviewItems.map((item: ReviewItem) => (
                  <View key={item.id} style={[styles.reviewItemCard, !item.selected && { opacity: 0.42 }]}>
                    <TouchableOpacity
                      style={[styles.reviewCheck, item.selected && styles.reviewCheckOn]}
                      onPress={() => handleToggleReviewItem(item.id)}
                      activeOpacity={0.8}
                    >
                      {item.selected && <Check size={13} color="#000000" strokeWidth={2.8} />}
                    </TouchableOpacity>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text style={styles.reviewItemName}>{item.name}</Text>
                      <View style={styles.reviewMacrosRow}>
                        <Text style={styles.reviewItemKcal}>~{item.kcal} ккал</Text>
                        <Text style={styles.reviewMacroDot}>·</Text>
                        <Text style={styles.reviewItemMacros}>
                          Б {item.protein}  Ж {item.fats}  У {item.carbs}
                        </Text>
                      </View>
                      {!!item.note && <Text style={styles.reviewItemNote}>{item.note}</Text>}
                    </View>
                    <View style={styles.gramsBox}>
                      <TextInput
                        style={styles.gramsInput}
                        value={String(item.grams)}
                        onChangeText={(v) => handleEditReviewGrams(item.id, v)}
                        keyboardType="numeric"
                        selectTextOnFocus
                      />
                      <Text style={styles.gramsUnit}>г</Text>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {(() => {
                const chosen = reviewItems.filter((i: ReviewItem) => i.selected);
                const totK = Math.round(chosen.reduce((s: number, i: ReviewItem) => s + i.kcal, 0));
                const totP = round1(chosen.reduce((s: number, i: ReviewItem) => s + i.protein, 0));
                const totF = round1(chosen.reduce((s: number, i: ReviewItem) => s + i.fats, 0));
                const totC = round1(chosen.reduce((s: number, i: ReviewItem) => s + i.carbs, 0));
                return (
                  <View style={styles.reviewFooter}>
                    <View style={styles.reviewTotalsBar}>
                      <View style={styles.reviewTotalLeft}>
                        <Text style={styles.reviewTotalCaption}>Итого</Text>
                        <Text style={styles.reviewTotalKcal}>~{totK} ккал</Text>
                      </View>
                      <View style={styles.reviewTotalMacrosPill}>
                        <Text style={styles.reviewTotalMacros}>Б {totP} · Ж {totF} · У {totC}</Text>
                      </View>
                    </View>
                    <View style={styles.previewConfirmRow}>
                      <TouchableOpacity style={styles.retakeBtn} onPress={resetToCamera} activeOpacity={0.82}>
                        <Text style={styles.retakeBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Отмена</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.usePhotoBtn, chosen.length === 0 && { opacity: 0.4 }]}
                        onPress={handleConfirmSaveReview}
                        disabled={chosen.length === 0}
                        activeOpacity={0.82}
                      >
                        <Check size={16} color="#000000" strokeWidth={2.5} />
                        <Text style={styles.usePhotoBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Сохранить ({chosen.length})</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()}
            </Animated.View>
          )}

          {/* 4D. FRIDGE RECIPES REVIEW SHEET */}
          {reviewFridge && (
            <FridgeRecipesSheet
              reviewFridge={reviewFridge}
              addedFridgeIds={addedFridgeIds}
              onAddRecipe={handleAddFridgeRecipe}
              onResetToCamera={resetToCamera}
              styles={styles}
              textColor={MARBLE_TEXT}
              bgColor={MARBLE_BG}
            />
          )}

          {/* 4E. AI PHYSIQUE ASSESSMENT SHEET */}
          {reviewFormAi && (
            <View style={styles.reviewSheet}>
              <View style={styles.reviewHeader}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.formAiTopRow}>
                    <View style={styles.formAiScoreBadge}>
                      <Text style={styles.formAiScoreNum}>{reviewFormAi.score > 0 ? reviewFormAi.score : '?'}</Text>
                      {reviewFormAi.score > 0 && <Text style={styles.formAiScoreDen}>/100</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reviewTitle} numberOfLines={2}>{reviewFormAi.verdictTitle}</Text>
                      <Text style={styles.reviewSub}>
                        {reviewFormAi.bodyFatEstimate && reviewFormAi.bodyFatEstimate !== '?'
                          ? `Жир ${/^\d/.test(reviewFormAi.bodyFatEstimate.trim()) ? '~' : ''}${reviewFormAi.bodyFatEstimate} (${activePose.shortLabel})`
                          : `Жир: ? (${activePose.shortLabel})`}
                      </Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity style={styles.hudBtn} onPress={resetToCamera}>
                  <X size={18} color={MARBLE_TEXT} />
                </TouchableOpacity>
              </View>

              <ScrollView keyboardShouldPersistTaps="handled" style={styles.reviewScroll} contentContainerStyle={{ gap: 9, paddingBottom: 10 }} showsVerticalScrollIndicator={false}>
                <View style={styles.formAiMetricsRow}>
                  {[
                    { lbl: 'V-конус', val: reviewFormAi.vTaperScore, col: COLORS.neon },
                    { lbl: 'Симметрия', val: reviewFormAi.symmetryScore, col: '#4ADE80' },
                    { lbl: 'Рельеф', val: reviewFormAi.definitionScore, col: COLORS.neon },
                  ].map((m) => (
                    <View key={m.lbl} style={styles.formAiMetricCard}>
                      <Text style={styles.formAiMetricVal}>{m.val > 0 ? `${m.val}/10` : '?'}</Text>
                      <View style={styles.metricMiniTrack}>
                        <View style={[styles.metricMiniFill, { width: `${m.val > 0 ? Math.min(100, m.val * 10) : 0}%`, backgroundColor: m.col }]} />
                      </View>
                      <Text style={styles.formAiMetricLbl}>{m.lbl}</Text>
                    </View>
                  ))}
                </View>

                {(reviewFormAi.strengths.length > 0 || reviewFormAi.focusAreas.length > 0) && (
                <View style={styles.formTwoColRow}>
                  {reviewFormAi.strengths.length > 0 && (
                    <View style={[styles.formAiListCard, { flex: 1 }]}>
                      <Text style={styles.formAiSectionTitle}>Сильные стороны</Text>
                      {reviewFormAi.strengths.map((s: string, idx: number) => (
                        <View key={`str_${idx}`} style={styles.formAiBulletRow}>
                          <View style={[styles.formAiBulletDot, { backgroundColor: '#4ADE80' }]} />
                          <Text style={styles.formAiBulletText}>{s}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {reviewFormAi.focusAreas.length > 0 && (
                    <View style={[styles.formAiListCard, { flex: 1 }]}>
                      <Text style={[styles.formAiSectionTitle, { color: COLORS.neon }]}>Что подтянуть</Text>
                      {reviewFormAi.focusAreas.map((f: string, idx: number) => (
                        <View key={`foc_${idx}`} style={styles.formAiBulletRow}>
                          <View style={[styles.formAiBulletDot, { backgroundColor: COLORS.neon }]} />
                          <Text style={styles.formAiBulletText}>{f}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
                )}

                {!!reviewFormAi.improveTip && (
                  <View style={styles.formAiListCard}>
                    <Text style={styles.formAiSectionTitle}>Главный фокус</Text>
                    <Text style={styles.formAiTipText}>{reviewFormAi.improveTip}</Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.forecastTriggerBtn}
                  onPress={() => setShowForecastModal(true)}
                  activeOpacity={0.82}
                >
                  
                  <Text style={styles.forecastTriggerText}>Прогноз формы (жир × стаж)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.expandDetailsBtn}
                  onPress={() => setShowDetailedFormAi((v: boolean) => !v)}
                  activeOpacity={0.8}
                >
                  
                  <Text style={styles.expandDetailsText}>
                    {showDetailedFormAi ? 'Скрыть подробный разбор' : 'Подробный разбор'}
                  </Text>
                  {showDetailedFormAi ? (
                    <ChevronUp size={14} color={COLORS.neon} />
                  ) : (
                    <ChevronDown size={14} color={COLORS.neon} />
                  )}
                </TouchableOpacity>

                {showDetailedFormAi && (
                  <View style={styles.formAiListCard}>
                    {!!reviewFormAi.detailedBreakdown ? (
                      <Text style={styles.formAiTipText}>{reviewFormAi.detailedBreakdown}</Text>
                    ) : (
                      <>
                        {!!reviewFormAi.keepTip && (
                          <Text style={styles.formAiTipText}><Text style={styles.formAiTipBold}>Оставить: </Text>{reviewFormAi.keepTip}</Text>
                        )}
                        {!!reviewFormAi.nutritionTip && (
                          <Text style={styles.formAiTipText}><Text style={styles.formAiTipBold}>Питание: </Text>{reviewFormAi.nutritionTip}</Text>
                        )}
                      </>
                    )}
                    {!!reviewFormAi.detailedBreakdown && !!reviewFormAi.nutritionTip && (
                      <Text style={[styles.formAiTipText, { marginTop: 4 }]}><Text style={styles.formAiTipBold}>Питание: </Text>{reviewFormAi.nutritionTip}</Text>
                    )}
                  </View>
                )}
              </ScrollView>

              <View style={styles.previewConfirmRow}>
                {pendingPhoto && onSaveProgressPhoto && (
                  <TouchableOpacity
                    style={[styles.retakeBtn, formSavedNotice && { borderColor: '#4ADE80' }]}
                    disabled={formSavedNotice}
                    onPress={() => {
                      onSaveProgressPhoto(
                        pendingPhoto.uri,
                        reviewFormAi.score > 0 ? `${activePose.label} (AI ${reviewFormAi.score}/100)` : activePose.label,
                        activePose.id,
                        activePose.label
                      );
                      setFormSavedNotice(true);
                      showHudToast('Фото добавлено в отчёт');
                    }}
                    activeOpacity={0.82}
                  >
                    <Check size={15} color={formSavedNotice ? '#4ADE80' : MARBLE_TEXT} />
                    <Text style={[styles.retakeBtnText, formSavedNotice && { color: '#4ADE80' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                      {formSavedNotice ? 'В отчёте' : 'В отчёт'}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.usePhotoBtn} onPress={resetToCamera} activeOpacity={0.82}>
                  <Text style={styles.usePhotoBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Готово</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {reviewTechnique && (
            <TechniqueResultSheet
              reviewTechnique={reviewTechnique}
              showDetailedTechnique={showDetailedTechnique}
              onToggleDetailed={() => setShowDetailedTechnique((v: boolean) => !v)}
              onResetToCamera={resetToCamera}
              styles={styles}
              textColor={MARBLE_TEXT}
            />
          )}
    </>
  );
});
