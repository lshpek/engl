import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { X, ChevronUp, ChevronDown, RotateCcw } from 'lucide-react-native';
import { COLORS } from '../../constants/theme';

export interface TechniqueReviewData {
  score: number;
  verdictTitle: string;
  exerciseName: string;
  modelUsed: string;
  mistakes: string[];
  fixes: string[];
  goodPoints: string[];
  detailedBreakdown: string;
}

interface TechniqueResultSheetProps {
  reviewTechnique: TechniqueReviewData;
  showDetailedTechnique: boolean;
  onToggleDetailed: () => void;
  onResetToCamera: () => void;
  styles: Record<string, any>;
  textColor: string;
}

export const TechniqueResultSheet: React.FC<TechniqueResultSheetProps> = React.memo(({
  reviewTechnique,
  showDetailedTechnique,
  onToggleDetailed,
  onResetToCamera,
  styles,
  textColor,
}) => (
  <View style={styles.reviewSheet}>
    <View style={styles.reviewHeader}>
      <View style={{ flex: 1 }}>
        <View style={styles.formAiTopRow}>
          <View style={styles.formAiScoreBadge}>
            <Text style={styles.formAiScoreNum}>{reviewTechnique.score}</Text>
            <Text style={styles.formAiScoreDen}>/100</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.reviewTitle} numberOfLines={2}>{reviewTechnique.verdictTitle}</Text>
            <Text style={styles.reviewSub} numberOfLines={1}>
              {reviewTechnique.exerciseName} — {reviewTechnique.modelUsed}
            </Text>
          </View>
        </View>
      </View>
      <TouchableOpacity style={styles.hudBtn} onPress={onResetToCamera}>
        <X size={18} color={textColor} />
      </TouchableOpacity>
    </View>

    <ScrollView
      style={styles.reviewScroll}
      contentContainerStyle={{ gap: 9, paddingBottom: 10 }}
      showsVerticalScrollIndicator={false}
    >
      {reviewTechnique.mistakes.length > 0 && (
        <View style={styles.formAiListCard}>
          <Text style={[styles.formAiSectionTitle, { color: '#F87171' }]}>ЧТО НЕ ТАК</Text>
          {reviewTechnique.mistakes.map((m, idx) => (
            <View key={`mist_${idx}`} style={styles.formAiBulletRow}>
              <View style={[styles.formAiBulletDot, { backgroundColor: '#F87171' }]} />
              <Text style={styles.formAiBulletText}>{m}</Text>
            </View>
          ))}
        </View>
      )}

      {reviewTechnique.fixes.length > 0 && (
        <View style={styles.formAiListCard}>
          <Text style={[styles.formAiSectionTitle, { color: COLORS.neon }]}>Как исправить</Text>
          {reviewTechnique.fixes.map((fx, idx) => (
            <View key={`fix_${idx}`} style={styles.formAiBulletRow}>
              <View style={[styles.formAiBulletDot, { backgroundColor: COLORS.neon }]} />
              <Text style={styles.formAiBulletText}>{fx}</Text>
            </View>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={styles.expandDetailsBtn}
        onPress={onToggleDetailed}
        activeOpacity={0.8}
      >
        
        <Text style={styles.expandDetailsText}>
          {showDetailedTechnique ? 'Скрыть расширенный разбор' : 'Расширенный разбор по фазам'}
        </Text>
        {showDetailedTechnique ? (
          <ChevronUp size={14} color={COLORS.neon} />
        ) : (
          <ChevronDown size={14} color={COLORS.neon} />
        )}
      </TouchableOpacity>

      {showDetailedTechnique && (
        <View style={styles.formAiListCard}>
          {reviewTechnique.goodPoints.length > 0 && (
            <View style={{ marginBottom: 6, gap: 4 }}>
              <Text style={styles.formAiSectionTitle}>Что уже хорошо</Text>
              {reviewTechnique.goodPoints.map((g, idx) => (
                <View key={`gp_${idx}`} style={styles.formAiBulletRow}>
                  <View style={[styles.formAiBulletDot, { backgroundColor: '#4ADE80' }]} />
                  <Text style={styles.formAiBulletText}>{g}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.formAiTipText}>{reviewTechnique.detailedBreakdown}</Text>
        </View>
      )}
    </ScrollView>

    <View style={styles.previewConfirmRow}>
      <TouchableOpacity style={styles.retakeBtn} onPress={onResetToCamera} activeOpacity={0.82}>
        <RotateCcw size={14} color={textColor} />
        <Text style={styles.retakeBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Ещё подход</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.usePhotoBtn} onPress={onResetToCamera} activeOpacity={0.82}>
        <Text style={styles.usePhotoBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Готово</Text>
      </TouchableOpacity>
    </View>
  </View>
));
