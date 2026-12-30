import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ScanEye, TrendingUp } from 'lucide-react-native';
import { COLORS } from '../../constants/theme';

interface Props {
  styles: any;
  onOpenFormCheck: () => void;
  onOpenFormForecast: () => void;
}

export const FormBannersSection: React.FC<Props> = React.memo(({
  styles,
  onOpenFormCheck,
  onOpenFormForecast,
}) => {
  return (
    <View style={{ gap: 10 }}>
      <TouchableOpacity
        style={[
          styles.forecastBannerCard,
          { borderColor: COLORS.borderStrong },
        ]}
        onPress={onOpenFormCheck}
        activeOpacity={0.85}
      >
        <View
          style={[
            styles.forecastBannerIcon,
            {
              backgroundColor: COLORS.neonDim,
              borderColor: COLORS.borderStrong,
            },
          ]}
        >
          <ScanEye size={17} color={COLORS.neon} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.forecastBannerTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88}>Оценка формы по фото</Text>
          <Text style={styles.forecastBannerSub} numberOfLines={1}>
            Разбор пропорций, зон, тренинга и питания
          </Text>
        </View>
        <View
          style={[
            styles.forecastBannerPill,
            {
              backgroundColor: COLORS.neonDim,
              borderColor: COLORS.borderStrong,
            },
          ]}
        >
          <Text style={[styles.forecastBannerPillText, { color: COLORS.neon }]} numberOfLines={1}>Оценить</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.forecastBannerCard,
          { borderColor: COLORS.border },
        ]}
        onPress={onOpenFormForecast}
        activeOpacity={0.85}
      >
        <View
          style={[
            styles.forecastBannerIcon,
            {
              backgroundColor: COLORS.neonDim,
              borderColor: COLORS.borderStrong,
            },
          ]}
        >
          <TrendingUp size={17} color={COLORS.neon} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.forecastBannerTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88}>Прогноз формы: % жира и стаж</Text>
          <Text style={styles.forecastBannerSub} numberOfLines={1}>
            Модель веса, FFMI и обхватов по % жира
          </Text>
        </View>
        <View
          style={[
            styles.forecastBannerPill,
            {
              backgroundColor: COLORS.neonDim,
              borderColor: COLORS.borderStrong,
            },
          ]}
        >
          <Text style={[styles.forecastBannerPillText, { color: COLORS.neon }]} numberOfLines={1}>Открыть</Text>
        </View>
      </TouchableOpacity>
    </View>
  );
});
