import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Copy, Download, Flame } from 'lucide-react-native';
import { COLORS } from '../../constants/theme';
import { SmartNutritionReport, SmartReportRange } from '../../utils/geminiNutrition';
import { formatShortRu, REPORT_RANGES, round1 } from './types';

export interface NutritionReportTabProps {
  styles: any;
  reportRange: SmartReportRange;
  setReportRange: (r: SmartReportRange) => void;
  report: SmartNutritionReport;
  reportNotice: string | null;
  handleCopyReport: () => void;
  handleExportReportTxt: () => void;
}

export const NutritionReportTab: React.FC<NutritionReportTabProps> = React.memo(({
  styles,
  reportRange,
  setReportRange,
  report,
  reportNotice,
  handleCopyReport,
  handleExportReportTxt,
}) => {
  return (
            <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
              <View style={styles.mealSegmentInline}>
                {REPORT_RANGES.map((r) => {
                  const active = reportRange === r.id;
                  return (
                    <TouchableOpacity
                      key={String(r.id)}
                      style={[styles.mealChip, active && styles.mealChipActive]}
                      onPress={() => setReportRange(r.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.mealChipText, active && styles.mealChipTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>{r.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.reportHeroCard}>
                <View style={styles.reportHeroTop}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.reportEyebrow}>Дисциплина · {report.rangeLabel}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
                      <Text style={[styles.reportBigPct, { fontVariant: ['tabular-nums'] }]}>{report.disciplinePct}%</Text>
                      <Text style={styles.reportSubMeta}>
                        {report.loggedDays} из {report.totalDays} дн. · серия {report.currentStreak}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.reportAvgPill}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Flame size={13} color="#F59E0B" />
                      <Text style={[styles.reportAvgVal, { fontVariant: ['tabular-nums'] }]}>
                        {Math.round(report.avgLogged.kcal)}
                      </Text>
                    </View>
                    <Text style={styles.reportAvgLabel}>ккал / день</Text>
                  </View>
                </View>

                <View style={styles.disciplineTrack}>
                  <View
                    style={[
                      styles.disciplineFill,
                      {
                        width: `${Math.min(100, Math.max(0, report.disciplinePct))}%`,
                        backgroundColor: report.disciplinePct >= 80 ? COLORS.success : COLORS.neon,
                      },
                    ]}
                  />
                </View>

                <View style={styles.reportMacroRow}>
                  <View style={styles.reportMacroTile}>
                    <View style={[styles.macroTopBar, { backgroundColor: COLORS.neon }]} />
                    <Text style={[styles.reportMacroVal, { fontVariant: ['tabular-nums'] }]}>{round1(report.avgLogged.protein)} г</Text>
                    <Text style={styles.reportMacroLab}>Белки</Text>
                  </View>
                  <View style={styles.reportMacroTile}>
                    <View style={[styles.macroTopBar, { backgroundColor: '#F59E0B' }]} />
                    <Text style={[styles.reportMacroVal, { fontVariant: ['tabular-nums'] }]}>{round1(report.avgLogged.fats)} г</Text>
                    <Text style={styles.reportMacroLab}>Жиры</Text>
                  </View>
                  <View style={styles.reportMacroTile}>
                    <View style={[styles.macroTopBar, { backgroundColor: COLORS.success }]} />
                    <Text style={[styles.reportMacroVal, { fontVariant: ['tabular-nums'] }]}>{round1(report.avgLogged.carbs)} г</Text>
                    <Text style={styles.reportMacroLab}>Углеводы</Text>
                  </View>
                </View>
              </View>

              <View style={styles.reportActionRow}>
                <TouchableOpacity style={styles.clipPrimaryBtn} onPress={handleCopyReport} activeOpacity={0.82}>
                  <Copy size={14} color={COLORS.onAccent} />
                  <Text style={styles.clipPrimaryText}>Копировать отчёт</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.clipSecondaryBtn} onPress={handleExportReportTxt} activeOpacity={0.82}>
                  <Download size={14} color={COLORS.textPrimary} />
                  <Text style={styles.clipSecondaryText}>.TXT</Text>
                </TouchableOpacity>
              </View>

              {!!reportNotice && <Text style={styles.noticeText}>{reportNotice}</Text>}

              <View style={styles.daysListCard}>
                {report.days.slice().reverse().map((d, idx, arr) => {
                  const statusColor =
                    d.status === 'ok'
                      ? COLORS.success
                      : d.status === 'over'
                      ? '#F59E0B'
                      : d.status === 'under'
                      ? COLORS.neon
                      : 'rgba(148, 163, 184, 0.32)';
                  const statusText =
                    d.status === 'ok'
                      ? 'В норме'
                      : d.status === 'over'
                      ? `+${Math.round(d.kcalDelta)}`
                      : d.status === 'under'
                      ? `${Math.round(d.kcalDelta)}`
                      : 'Нет записей';
                  return (
                    <View
                      key={d.date}
                      style={[styles.reportDayRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={[styles.dayStatusDot, { backgroundColor: statusColor }]} />
                      <Text style={[styles.reportDayDate, { fontVariant: ['tabular-nums'] }]}>{formatShortRu(d.date)}</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.reportDayKcal, d.entries.length === 0 && { color: COLORS.textMuted }]}>
                          {d.entries.length > 0 ? `${Math.round(d.kcal)} ккал` : '—'}
                        </Text>
                        {d.entries.length > 0 && (
                          <Text style={styles.reportDayMacros}>
                            Б {round1(d.protein)} · Ж {round1(d.fats)} · У {round1(d.carbs)} ({d.entries.length})
                          </Text>
                        )}
                      </View>
                      <Text style={[styles.reportDayStatus, { color: d.entries.length > 0 ? statusColor : COLORS.textMuted }]}>
                        {statusText}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
  );
});
