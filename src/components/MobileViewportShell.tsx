import React, { useEffect } from 'react';
import { View, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { COLORS } from '../constants/theme';

interface Props {
  children: React.ReactNode;
}

export const MobileViewportShell: React.FC<Props> = ({ children }) => {
  const { width, height } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width > 500;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const existing = document.getElementById('iron-forge-fonts');
      if (!existing) {
        const link = document.createElement('link');
        link.id = 'iron-forge-fonts';
        link.rel = 'stylesheet';
        link.href =
          'https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&family=Space+Grotesk:wght@700&display=swap';
        document.head.appendChild(link);
      }
    }
  }, []);

  if (!isDesktopWeb) {
    return <View style={styles.nativeFull}>{children}</View>;
  }

  const frameHeight = Math.min(height - 24, 884);
  const frameWidth = Math.round((frameHeight * 9) / 16);

  return (
    <View style={styles.webBackdrop}>
      <View
        style={[
          styles.phoneBezel,
          {
            width: Math.max(380, Math.min(430, frameWidth)),
            height: frameHeight,
          },
        ]}
      >
        <View style={styles.speakerNotch}>
          <View style={styles.speakerPill} />
        </View>
        <View style={styles.screenViewport}>{children}</View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  nativeFull: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  webBackdrop: {
    flex: 1,
    backgroundColor: COLORS.bgOuterWeb,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  phoneBezel: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: 40,
    borderWidth: 6,
    borderColor: '#121E36',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 22 },
    shadowOpacity: 0.85,
    shadowRadius: 40,
    elevation: 28,
  },
  speakerNotch: {
    height: 22,
    backgroundColor: '#030710',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#0E192D',
  },
  speakerPill: {
    width: 52,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#1C2E4F',
  },
  screenViewport: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
});
