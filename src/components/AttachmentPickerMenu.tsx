import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Camera, FileText, Image as ImageIcon } from 'lucide-react-native';
import { COLORS } from '../constants/theme';
import { hapticSelect } from '../utils/haptics';

interface AttachmentPickerMenuProps {
  visible: boolean;
  onPickPhotos: () => void;
  onPickCamera?: () => void;
  onPickDocument: () => void;
  onClose: () => void;
}

/**
 * Sleek, borderless spring-animated attachment strip for AI chats.
 */
export const AttachmentPickerMenu: React.FC<AttachmentPickerMenuProps> = React.memo(({
  visible,
  onPickPhotos,
  onPickCamera,
  onPickDocument,
  onClose,
}) => {
  const [mounted, setMounted] = useState(visible);
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const tileAnims = useRef([
    new Animated.Value(visible ? 1 : 0),
    new Animated.Value(visible ? 1 : 0),
    new Animated.Value(visible ? 1 : 0),
  ]).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      anim.stopAnimation();
      tileAnims.forEach((a) => {
        a.stopAnimation();
        a.setValue(0);
      });
      anim.setValue(0);
      Animated.parallel([
        Animated.spring(anim, {
          toValue: 1,
          stiffness: 400,
          damping: 26,
          mass: 0.68,
          useNativeDriver: true,
        }),
        Animated.stagger(
          34,
          tileAnims.map((a) =>
            Animated.spring(a, {
              toValue: 1,
              stiffness: 430,
              damping: 24,
              mass: 0.62,
              useNativeDriver: true,
            })
          )
        ),
      ]).start();
    } else if (mounted) {
      anim.stopAnimation();
      tileAnims.forEach((a) => a.stopAnimation());
      Animated.timing(anim, {
        toValue: 0,
        duration: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, mounted, anim, tileAnims]);

  if (!mounted) return null;

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });

  const handleAction = (fn: () => void) => {
    hapticSelect();
    onClose();
    fn();
  };

  const makeTileAnimStyle = (idx: number) => {
    const a = tileAnims[idx];
    return {
      flex: 1,
      opacity: a,
      transform: [
        { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
        { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
      ],
    };
  };

  return (
    <Animated.View
      style={[
        styles.menuRow,
        {
          opacity: anim,
          transform: [{ translateY }],
        },
      ]}
    >
      <Animated.View style={makeTileAnimStyle(0)}>
        <TouchableOpacity
          style={[styles.optionTile, { backgroundColor: COLORS.bgElevated }]}
          onPress={() => handleAction(onPickPhotos)}
          activeOpacity={0.76}
        >
          <View style={[styles.iconCircle, { backgroundColor: COLORS.neonDim }]}>
            <ImageIcon size={15} color={COLORS.neon} />
          </View>
          <Text style={[styles.optionTitle, { color: COLORS.textPrimary }]} numberOfLines={1}>
            Фото
          </Text>
        </TouchableOpacity>
      </Animated.View>

      {onPickCamera && (
        <Animated.View style={makeTileAnimStyle(1)}>
          <TouchableOpacity
            style={[styles.optionTile, { backgroundColor: COLORS.bgElevated }]}
            onPress={() => handleAction(onPickCamera)}
            activeOpacity={0.76}
          >
            <View style={[styles.iconCircle, { backgroundColor: 'rgba(229, 192, 123, 0.14)' }]}>
              <Camera size={15} color={COLORS.gold} />
            </View>
            <Text style={[styles.optionTitle, { color: COLORS.textPrimary }]} numberOfLines={1}>
              Камера
            </Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      <Animated.View style={makeTileAnimStyle(2)}>
        <TouchableOpacity
          style={[styles.optionTile, { backgroundColor: COLORS.bgElevated }]}
          onPress={() => handleAction(onPickDocument)}
          activeOpacity={0.76}
        >
          <View style={[styles.iconCircle, { backgroundColor: COLORS.warningDim }]}>
            <FileText size={15} color={COLORS.warning} />
          </View>
          <Text style={[styles.optionTitle, { color: COLORS.textPrimary }]} numberOfLines={1}>
            Файл
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
    paddingHorizontal: 1,
  },
  optionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 0,
    gap: 8,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
