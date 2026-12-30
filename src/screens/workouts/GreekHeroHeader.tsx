import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, isLightTheme, useThemeStyles } from '../../constants/theme';

interface GreekHeroHeaderProps {
  programTitle: string;
  doneCount: number;
  totalCount: number;
}

function splitProgramTitle(raw: string): { main: string; sub: string | null } {
  const clean = (raw || 'Активная программа').trim();
  // Split on colon, em-dash, en-dash, or parentheses for a balanced 2-line Hero title
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 2 && colonIdx < clean.length - 2) {
    return {
      main: clean.slice(0, colonIdx).trim(),
      sub: clean.slice(colonIdx + 1).trim(),
    };
  }
  const dashMatch = clean.match(/\s+[—–-]\s+/);
  if (dashMatch && dashMatch.index && dashMatch.index > 2) {
    return {
      main: clean.slice(0, dashMatch.index).trim(),
      sub: clean.slice(dashMatch.index + dashMatch[0].length).trim(),
    };
  }
  const parenIdx = clean.indexOf('(');
  if (parenIdx > 2 && clean.endsWith(')')) {
    return {
      main: clean.slice(0, parenIdx).trim(),
      sub: clean.slice(parenIdx + 1, -1).trim(),
    };
  }
  return { main: clean, sub: null };
}

export const GreekHeroHeader: React.FC<GreekHeroHeaderProps> = React.memo(({
  programTitle,
  doneCount,
  totalCount,
}) => {
  const styles = useThemeStyles(createStyles);
  const light = isLightTheme();
  const fadeBg = light ? '#F4F4F6' : '#07080B';
  const safeTotal = Math.max(1, Math.min(7, totalCount || 3));
  const safeDone = Math.max(0, Math.min(safeTotal, doneCount || 0));
  const { main, sub } = splitProgramTitle(programTitle);

  return (
    <View style={[styles.heroWrap, { backgroundColor: fadeBg }]}>
      <Image
        source={require('../../../assets/hero_marble_statue.jpg')}
        style={[styles.heroImg, { opacity: light ? 0.28 : 0.92 }]}
        resizeMode="cover"
      />

      {/* Left subtle reading scrim so text on left stays razor-sharp */}
      <View
        pointerEvents="none"
        style={[
          styles.leftScrim,
          Platform.OS === 'web'
            ? ({
                backgroundImage: light
                  ? 'linear-gradient(to right, rgba(244,244,246,0.92) 25%, rgba(244,244,246,0.45) 62%, transparent 90%)'
                  : 'linear-gradient(to right, rgba(7,8,11,0.88) 18%, rgba(7,8,11,0.38) 56%, transparent 88%)',
              } as any)
            : { backgroundColor: light ? 'rgba(244,244,246,0.42)' : 'rgba(7,8,11,0.28)' },
        ]}
      />

      {/* Smooth bottom gradient: linear-gradient(to top, #07080B 10%, transparent 70%) */}
      {Platform.OS === 'web' ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            {
              backgroundImage: light
                ? 'linear-gradient(to top, #F4F4F6 10%, transparent 70%)'
                : 'linear-gradient(to top, #07080B 10%, transparent 70%)',
            } as any,
          ]}
        />
      ) : (
        <>
          <View pointerEvents="none" style={[styles.fadeBand1, { backgroundColor: fadeBg }]} />
          <View pointerEvents="none" style={[styles.fadeBand2, { backgroundColor: fadeBg }]} />
          <View pointerEvents="none" style={[styles.fadeBand3, { backgroundColor: fadeBg }]} />
          <View pointerEvents="none" style={[styles.fadeBand4, { backgroundColor: fadeBg }]} />
        </>
      )}

      <View style={styles.heroContent}>
        <Text style={styles.heroEyebrow} numberOfLines={1}>
          АКТИВНАЯ ПРОГРАММА
        </Text>
        <Text
          style={[
            styles.heroTitle,
            Platform.OS === 'web' ? ({ fontVariantNumeric: 'lining-nums tabular-nums' } as any) : null,
          ]}
          numberOfLines={2}
        >
          {main}
        </Text>
        {sub ? (
          <Text style={styles.heroSubtitle} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}

        <View style={styles.progressRow}>
          <View style={styles.segmentsWrap}>
            {Array.from({ length: safeTotal }).map((_, idx) => {
              const filled = idx < safeDone;
              return (
                <View
                  key={idx}
                  style={[
                    styles.segmentBar,
                    filled ? styles.segmentBarFilled : styles.segmentBarEmpty,
                  ]}
                />
              );
            })}
          </View>
          <Text style={styles.progressLabel} numberOfLines={1}>
            {safeDone} / {safeTotal} на этой неделе
          </Text>
        </View>
      </View>
    </View>
  );
});

const createStyles = () => {
  const light = isLightTheme();
  return StyleSheet.create({
    heroWrap: {
      height: 214,
      marginHorizontal: -16,
      marginTop: -12,
      marginBottom: 0,
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },
    heroImg: {
      ...StyleSheet.absoluteFillObject,
      width: '100%',
      height: '100%',
    },
    leftScrim: {
      ...StyleSheet.absoluteFillObject,
    },
    fadeBand1: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120, opacity: 0.25 },
    fadeBand2: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 84, opacity: 0.45 },
    fadeBand3: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 50, opacity: 0.78 },
    fadeBand4: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 24, opacity: 1 },
    heroContent: {
      paddingHorizontal: 18,
      paddingBottom: 16,
      maxWidth: '82%',
      zIndex: 2,
    },
    heroEyebrow: {
      color: light ? COLORS.textMuted : '#8D95A5',
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 1.5,
      marginBottom: 5,
    },
    heroTitle: {
      color: light ? COLORS.textPrimary : '#F3F1EC',
      fontSize: 28,
      lineHeight: 32,
      fontWeight: '600',
      fontFamily: FONTS.serif,
      fontVariant: ['lining-nums', 'tabular-nums'],
      letterSpacing: 0.2,
    },
    heroSubtitle: {
      color: light ? COLORS.textSecondary : '#8D95A5',
      fontSize: 14,
      lineHeight: 19,
      fontWeight: '500',
      marginTop: 3,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 12,
    },
    segmentsWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    segmentBar: {
      width: 22,
      height: 4,
      borderRadius: 999,
    },
    segmentBarFilled: {
      backgroundColor: light ? COLORS.textPrimary : '#F3F1EC',
    },
    segmentBarEmpty: {
      backgroundColor: light ? 'rgba(17, 17, 19, 0.16)' : 'rgba(255, 255, 255, 0.18)',
    },
    progressLabel: {
      color: light ? COLORS.textSecondary : '#8D95A5',
      fontSize: 12,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
  });
};
