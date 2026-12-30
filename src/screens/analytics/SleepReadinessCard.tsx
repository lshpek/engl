import React from 'react';
import { Text, View } from 'react-native';
import { Moon } from 'lucide-react-native';
import { COLORS } from '../../constants/theme';

interface SleepReadinessCardProps {
  sleepSummary: any;
  sleepCorr: any;
  styles: any;
}

export const SleepReadinessCard: React.FC<SleepReadinessCardProps> = React.memo(({
  sleepSummary,
  sleepCorr,
  styles,
}) => {
  return (
            <View style={styles.blockCard}>
        <View style={styles.blockHeaderBetween}>
          <View style={styles.blockHeaderInline}>
            <View style={[styles.blockIconBadge, { backgroundColor: COLORS.neonDim }]}>
              <Moon size={15} color={COLORS.neon} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.blockTitle}>Сон и готовность (7 дн.)</Text>
              <Text style={styles.blockSubtitle}>
                {sleepSummary.avg7dHours !== null
                  ? `Средний: ${sleepSummary.avg7dHours} ч (долг ${sleepSummary.sleepDebtHours} ч)`
                  : 'Отмечай сон на главном экране или со шторки утром'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sleepBarsRow}>
          {sleepSummary.last7Days.map((d: any) => {
            const pct = d.hours ? Math.min(100, Math.round((d.hours / 10) * 100)) : 6;
            const barColor = !d.hours
              ? COLORS.bgInput
              : d.hours >= 7.5
              ? COLORS.success
              : d.hours >= 6.5
              ? COLORS.gold
              : '#F59E0B';
            return (
              <View key={d.date} style={styles.sleepBarCol}>
                <Text style={styles.sleepBarVal}>{d.hours ? `${d.hours}` : '—'}</Text>
                <View style={styles.sleepBarTrack}>
                  <View style={[styles.sleepBarFill, { height: `${pct}%`, backgroundColor: barColor }]} />
                </View>
                <Text style={styles.sleepBarDate}>{d.shortDate}</Text>
              </View>
            );
          })}
        </View>

        {sleepCorr.hasEnoughData && (
          <View style={styles.sleepCorrBox}>
            <Text style={styles.sleepCorrText}>
              При сне 7.5+ ч твой средний тоннаж{' '}
              <Text style={{ color: sleepCorr.diffPercent >= 0 ? COLORS.success : COLORS.gold, fontWeight: '700' }}>
                {sleepCorr.diffPercent >= 0 ? `+${sleepCorr.diffPercent}%` : `${sleepCorr.diffPercent}%`}
              </Text>{' '}
              ({sleepCorr.wellRestedAvgVolume.toLocaleString('ru-RU')} кг vs {sleepCorr.lowSleepAvgVolume.toLocaleString('ru-RU')} кг при недосыпе).
            </Text>
          </View>
        )}
      </View>
  );
});
