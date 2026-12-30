import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Info,
  Plus,
  RotateCcw,
} from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { playUiFeedbackSound } from '../../utils/calculations';
import { UserProfile } from '../../types';
import { displayDate, ReportRange } from './helpers';

export interface NutritionHistorySectionProps {
  styles: any;
  activeProfile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  reportRange: ReportRange;
  setReportRange: (r: ReportRange) => void;
  reportOffsetPeriods: number;
  setReportOffsetPeriods: React.Dispatch<React.SetStateAction<number>>;
  reportDays: any[];
  dayTotals: { kcal: number; protein: number; fats: number; carbs: number };
  daysWithEntries: number;
  averageKcal: number;
  adaptiveRec: any;
  chartWidth: number;
  chartTopY: number;
  chartBaseY: number;
  chartMax: number;
  chartSlot: number;
  barWidth: number;
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  today: string;
  SHAKE_DAYS: any[];
  selectedShakeDay: any;
  setSelectedShakeDay: (d: any) => void;
  dayShakes: any[];
  handleAddShakeToDiary: (id: string) => void;
}

export const NutritionHistorySection: React.FC<NutritionHistorySectionProps> = React.memo(({
  styles,
  activeProfile,
  onUpdateProfile,
  reportRange,
  setReportRange,
  reportOffsetPeriods,
  setReportOffsetPeriods,
  reportDays,
  dayTotals,
  daysWithEntries,
  averageKcal,
  adaptiveRec,
  chartWidth,
  chartTopY,
  chartBaseY,
  chartMax,
  chartSlot,
  barWidth,
  selectedDate,
  setSelectedDate,
  today,
  SHAKE_DAYS,
  selectedShakeDay,
  setSelectedShakeDay,
  dayShakes,
  handleAddShakeToDiary,
}) => {
  return (
    <>
        <View style={styles.historySectionDivider}>
          <View style={styles.historyDividerLine} />
          <View style={styles.historyDividerBadge}>
            <BarChart3 size={11} color={COLORS.neon} />
            <Text style={styles.historyDividerText}>История и аналитика</Text>
          </View>
          <View style={styles.historyDividerLine} />
        </View>

        <View style={styles.reportCard}>
          <View style={styles.reportHeader}>
            <View style={styles.sectionTitleRow}><BarChart3 size={16} color={COLORS.neon} /><Text style={styles.sectionTitle}>История и отчёты</Text></View>
            <View style={styles.rangeSwitch}>
              {[7, 30].map((range) => (
                <TouchableOpacity
                  key={range}
                  style={[styles.rangeButton, reportRange === range && styles.rangeButtonActive]}
                  onPress={() => {
                    setReportRange(range as ReportRange);
                    setReportOffsetPeriods(0);
                  }}
                >
                  <Text style={[styles.rangeText, reportRange === range && styles.rangeTextActive]}>{range} дн.</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.reportPagerRow}>
            <TouchableOpacity
              style={styles.reportPagerBtn}
              onPress={() => setReportOffsetPeriods((p) => p + 1)}
              activeOpacity={0.75}
            >
              <ChevronLeft size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.reportPagerLabel}>
              {reportDays[0]?.date.split('-').reverse().slice(0, 2).join('.')} — {reportDays[reportDays.length - 1]?.date.split('-').reverse().slice(0, 2).join('.')}
              {reportOffsetPeriods === 0 ? ' (текущая)' : ''}
            </Text>
            <TouchableOpacity
              style={[styles.reportPagerBtn, reportOffsetPeriods === 0 && styles.dateArrowDisabled]}
              disabled={reportOffsetPeriods === 0}
              onPress={() => setReportOffsetPeriods((p) => Math.max(0, p - 1))}
              activeOpacity={0.75}
            >
              <ChevronRight size={16} color={reportOffsetPeriods === 0 ? COLORS.textMuted : COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.reportStats}>
            <View style={styles.reportStatCol}>
              <Text style={[styles.reportStatValue, { color: COLORS.neon }]}>
                {Math.round(dayTotals.kcal).toLocaleString('ru-RU')}
              </Text>
              <Text style={styles.reportStatLabel} numberOfLines={1}>
                {selectedDate.split('-').slice(1).reverse().join('.')} ККАЛ
              </Text>
            </View>
            <View style={styles.reportStatDiv} />
            <View style={styles.reportStatCol}>
              <Text style={styles.reportStatValue}>{averageKcal.toLocaleString('ru-RU')}</Text>
              <Text style={styles.reportStatLabel} numberOfLines={1}>Ср. / день</Text>
            </View>
            <View style={styles.reportStatDiv} />
            <View style={styles.reportStatCol}>
              <Text style={styles.reportStatValue}>{daysWithEntries}/{reportRange}</Text>
              <Text style={styles.reportStatLabel} numberOfLines={1}>Записей</Text>
            </View>
          </View>
          {selectedDate !== today && (
            <TouchableOpacity
              style={styles.backToTodayPill}
              onPress={() => setSelectedDate(today)}
              activeOpacity={0.8}
            >
              <RotateCcw size={12} color={COLORS.neon} />
              <Text style={styles.backToTodayText}>Вернуться к сегодняшнему дню ({displayDate(today)})</Text>
            </TouchableOpacity>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8 }}>
            <Svg width={chartWidth} height={134}>
              <Line x1="10" y1={chartBaseY} x2={chartWidth - 8} y2={chartBaseY} stroke="rgba(148,163,184,0.22)" strokeWidth="1" />
              <Line x1="10" y1={chartTopY + 20} x2={chartWidth - 8} y2={chartTopY + 20} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" strokeWidth="1" />
              {reportDays.map((day, index) => {
                const x = 14 + index * chartSlot + (chartSlot - barWidth) / 2;
                const barHeight = day.total.kcal > 0 ? Math.max(3, (day.total.kcal / chartMax) * 76) : 2;
                const isSelected = day.date === selectedDate;
                const dateNum = day.date.slice(8, 10);
                const label = reportRange === 7
                  ? ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][new Date(`${day.date}T12:00:00`).getDay()]
                  : (index % 5 === 0 || index === reportDays.length - 1 ? dateNum : '');
                return (
                  <React.Fragment key={day.date}>
                    <Rect x={x} y={chartBaseY - barHeight} width={barWidth} height={barHeight} rx="4" fill={isSelected ? COLORS.neon : day.total.kcal > 0 ? COLORS.borderActive : 'rgba(148,163,184,0.14)'} />
                    <SvgText x={x + barWidth / 2} y="124" fill={isSelected ? COLORS.neon : '#8295AE'} fontSize="9" textAnchor="middle">{label}</SvgText>
                  </React.Fragment>
                );
              })}
            </Svg>
          </ScrollView>
          <Text style={styles.chartHint}>График показывает записанные калории, а не фактический расход энергии. Выбранный день отмечен ярче.</Text>
          <View style={styles.historyChips}>
            {reportDays.slice(-7).map((day) => (
              <TouchableOpacity key={day.date} style={[styles.historyChip, selectedDate === day.date && styles.historyChipActive]} onPress={() => setSelectedDate(day.date)}>
                <Text style={[styles.historyChipDate, selectedDate === day.date && styles.historyChipTextActive]}>{day.date.slice(8, 10)}.{day.date.slice(5, 7)}</Text>
                <Text style={[styles.historyChipKcal, selectedDate === day.date && styles.historyChipTextActive]}>{Math.round(day.total.kcal)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.adaptiveCard}>
          <View style={styles.adaptiveTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.adaptiveEyebrow}>Авто-регулировщик КБЖУ</Text>
              <Text style={styles.adaptiveTitle}>{adaptiveRec.headline}</Text>
            </View>
            {adaptiveRec.currentOffset !== 0 && (
              <TouchableOpacity
                style={styles.adaptiveResetPill}
                onPress={() => onUpdateProfile({ ...activeProfile, calorieOffset: 0 })}
                activeOpacity={0.8}
              >
                <RotateCcw size={11} color={COLORS.gold} />
                <Text style={styles.adaptiveResetText}>
                  {adaptiveRec.currentOffset > 0 ? `+${adaptiveRec.currentOffset}` : adaptiveRec.currentOffset} ккал (сброс)
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.adaptiveDetail}>{adaptiveRec.detail}</Text>

          {adaptiveRec.status === 'calibrating' ? (
            <View style={styles.adaptiveCalibRow}>
              <View style={styles.adaptiveCalibChip}>
                <Text style={styles.adaptiveCalibVal}>
                  {adaptiveRec.loggedDaysCount}/{adaptiveRec.minDaysRequired}
                </Text>
                <Text style={styles.adaptiveCalibLbl}>дней питания</Text>
              </View>
              <View style={styles.adaptiveCalibChip}>
                <Text style={styles.adaptiveCalibVal}>
                  {adaptiveRec.weightPointsCount}/{adaptiveRec.minWeightsRequired}
                </Text>
                <Text style={styles.adaptiveCalibLbl}>замеров веса</Text>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.adaptiveStatsStrip}>
                <View style={styles.adaptiveStatCell}>
                  <Text style={styles.adaptiveStatVal}>{adaptiveRec.avgKcal}</Text>
                  <Text style={styles.adaptiveStatLbl}>Ср. ккал</Text>
                </View>
                <View style={styles.adaptiveStatDiv} />
                <View style={styles.adaptiveStatCell}>
                  <Text style={[styles.adaptiveStatVal, { color: COLORS.cyan }]}>
                    {adaptiveRec.weeklyWeightDeltaKg !== null
                      ? `${adaptiveRec.weeklyWeightDeltaKg >= 0 ? '+' : ''}${adaptiveRec.weeklyWeightDeltaKg} кг`
                      : '—'}
                  </Text>
                  <Text style={styles.adaptiveStatLbl}>Вес / нед</Text>
                </View>
                <View style={styles.adaptiveStatDiv} />
                <View style={styles.adaptiveStatCell}>
                  <Text style={[styles.adaptiveStatVal, { color: COLORS.gold }]}>
                    {adaptiveRec.estimatedTdee || '—'}
                  </Text>
                  <Text style={styles.adaptiveStatLbl}>Расч. TDEE</Text>
                </View>
              </View>

              {adaptiveRec.recommendedDeltaKcal !== 0 && (
                <TouchableOpacity
                  style={styles.adaptiveApplyBtn}
                  activeOpacity={0.85}
                  onPress={() =>
                    onUpdateProfile({
                      ...activeProfile,
                      calorieOffset:
                        Math.round(activeProfile.calorieOffset || 0) +
                        adaptiveRec.recommendedDeltaKcal,
                    })
                  }
                >
                  
                  <Text style={styles.adaptiveApplyText}>
                    Применить ({adaptiveRec.recommendedDeltaKcal > 0 ? `+${adaptiveRec.recommendedDeltaKcal}` : adaptiveRec.recommendedDeltaKcal} ккал → {adaptiveRec.recommendedTargetKcal})
                  </Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        <View style={styles.shakesCard}>
          <View style={styles.shakesTopBadgeRow}>
            <View style={styles.shakesSeparateBadge}>
              <Text style={styles.shakesSeparateBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>По желанию</Text>
            </View>
          </View>
          <View style={styles.shakesHeaderRow}>
            <Coffee size={14} color={COLORS.gold} />
            <Text style={styles.shakesHeaderTitle}>Коктейли на неделю</Text>
          </View>
          <Text style={styles.shakesSeparateHint}>
            Отдельно от основного рациона — не идут в подсчёт дня, пока сам не нажмёшь «+ В дневник».
          </Text>
          <View style={styles.shakeDaysRow}>
            {SHAKE_DAYS.map((d) => {
              const active = d === selectedShakeDay;
              return (
                <TouchableOpacity
                  key={d}
                  style={[styles.shakeDayChip, active && styles.shakeDayChipActive]}
                  onPress={() => {
                    playUiFeedbackSound('tap');
                    setSelectedShakeDay(d);
                  }}
                >
                  <Text style={[styles.shakeDayText, active && styles.shakeDayTextActive]}>{d}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.shakesList}>
            {dayShakes.map((sh) => (
              <View key={sh.id} style={styles.shakeItem}>
                <View style={styles.shakeTopRow}>
                  <Text style={styles.shakeTitle} numberOfLines={1}>{sh.title}</Text>
                  <View style={styles.shakeKcalPill}>
                    <Text style={styles.shakeKcalText}>{sh.kcal} ккал</Text>
                  </View>
                </View>
                <Text style={styles.shakeIngredients}>{sh.ingredients}</Text>
                <View style={styles.shakeBottomRow}>
                  <Text style={styles.shakeMacros}>
                    Б {sh.protein}  Ж {sh.fats}  У {sh.carbs}
                  </Text>
                  <TouchableOpacity
                    style={styles.shakeAddBtn}
                    onPress={() => handleAddShakeToDiary(sh.id)}
                    activeOpacity={0.85}
                  >
                    <Plus size={12} color={COLORS.onAccent} />
                    <Text style={styles.shakeAddBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>В дневник</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.footerNote}>
          <Info size={13} color={COLORS.textMuted} />
          <Text style={styles.footerNoteText}>Значения встроенной базы ориентировочные и могут отличаться в зависимости от бренда, сорта и способа приготовления. Для упакованных продуктов точнее вводить данные с этикетки через «Свой продукт». Сухие и готовые крупы указаны отдельными позициями.</Text>
        </View>
    </>
  );
});
