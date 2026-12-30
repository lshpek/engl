import React, { useEffect } from 'react';
import { View, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { COLORS , useThemeStyles } from '../constants/theme';

interface Props {
  children: React.ReactNode;
}

export const MobileViewportShell: React.FC<Props> = ({ children }) => {
  const styles = useThemeStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width > 500;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const existing = document.getElementById('iron-forge-fonts');
      if (!document.getElementById('olymp-hide-scrollbars')) {
        const style = document.createElement('style');
        style.id = 'olymp-hide-scrollbars';
        style.textContent = '* { scrollbar-width: none !important; -ms-overflow-style: none !important; -webkit-tap-highlight-color: transparent; } *::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; } *:focus, *:focus-visible { outline: none !important; }';
        document.head.appendChild(style);
      }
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

const createStyles = () => StyleSheet.create({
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
    borderRadius: 34,
    borderWidth: 6,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 22 },
    shadowOpacity: 0.85,
    shadowRadius: 40,
    elevation: 28,
  },
  speakerNotch: {
    height: 22,
    backgroundColor: COLORS.bgSheet,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  speakerPill: {
    width: 52,
    height: 4,
    borderRadius: 8,
    backgroundColor: '#1C2E4F',
  },
  screenViewport: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
});
