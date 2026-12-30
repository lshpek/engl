import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Camera, Eye, EyeOff, ScanLine, Video } from 'lucide-react-native';
import { hapticSelect } from '../../utils/haptics';

export type FormSubMode = 'report' | 'ai' | 'video';

interface FormSubModeBarProps {
  formSubMode: FormSubMode;
  setFormSubMode: (mode: FormSubMode) => void;
  showGhostOverlay: boolean;
  setShowGhostOverlay: React.Dispatch<React.SetStateAction<boolean>>;
  latestProgressPhotoUri: string | null;
  showHudToast: (msg: string) => void;
}

const TABS: Array<{ id: FormSubMode; label: string }> = [
  { id: 'report', label: 'Отчёт' },
  { id: 'ai', label: 'Оценка' },
  { id: 'video', label: 'Техника' },
];

export const FormSubModeBar: React.FC<FormSubModeBarProps> = React.memo(({
  formSubMode,
  setFormSubMode,
  showGhostOverlay,
  setShowGhostOverlay,
  latestProgressPhotoUri,
  showHudToast,
}) => {
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const indicatorX = useRef(new Animated.Value(0)).current;
  const indicatorW = useRef(new Animated.Value(0)).current;
  const indicatorReady = useRef(false);

  const mountAnim = useRef(new Animated.Value(0)).current;
  const ghostAppear = useRef(new Animated.Value(formSubMode !== 'video' ? 1 : 0)).current;
  const ghostScale = useRef(new Animated.Value(1)).current;
  const tabScales = useRef<Record<FormSubMode, Animated.Value>>({
    report: new Animated.Value(1),
    ai: new Animated.Value(1),
    video: new Animated.Value(1),
  }).current;

  useEffect(() => {
    Animated.timing(mountAnim, {
      toValue: 1,
      duration: 230,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    return () => {
      mountAnim.stopAnimation();
      indicatorX.stopAnimation();
      indicatorW.stopAnimation();
      ghostAppear.stopAnimation();
      ghostScale.stopAnimation();
    };
  }, [mountAnim, indicatorX, indicatorW, ghostAppear, ghostScale]);

  useEffect(() => {
    const activeLayout = layouts[formSubMode];
    if (!activeLayout) return;
    if (!indicatorReady.current) {
      indicatorX.setValue(activeLayout.x);
      indicatorW.setValue(activeLayout.width);
      indicatorReady.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(indicatorX, {
        toValue: activeLayout.x,
        tension: 210,
        friction: 22,
        useNativeDriver: false,
      }),
      Animated.spring(indicatorW, {
        toValue: activeLayout.width,
        tension: 210,
        friction: 22,
        useNativeDriver: false,
      }),
    ]).start();
  }, [formSubMode, layouts, indicatorX, indicatorW]);

  useEffect(() => {
    Animated.timing(ghostAppear, {
      toValue: formSubMode !== 'video' ? 1 : 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [formSubMode, ghostAppear]);

  const handleTabLayout = (id: FormSubMode) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const cur = prev[id];
      if (cur && Math.abs(cur.x - x) < 0.5 && Math.abs(cur.width - width) < 0.5) return prev;
      return { ...prev, [id]: { x, width } };
    });
  };

  const animatePress = (val: Animated.Value) => {
    Animated.sequence([
      Animated.timing(val, { toValue: 0.93, duration: 75, useNativeDriver: true }),
      Animated.spring(val, { toValue: 1, tension: 260, friction: 16, useNativeDriver: true }),
    ]).start();
  };

  const ghostActive = showGhostOverlay && !!latestProgressPhotoUri;

  return (
    <Animated.View
      style={[
        localStyles.row,
        {
          opacity: mountAnim,
          transform: [
            {
              translateY: mountAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
            {
              scale: mountAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.96, 1],
              }),
            },
          ],
        },
      ]}
    >
      <View style={localStyles.track}>
        {!!layouts[formSubMode] && (
          <Animated.View
            pointerEvents="none"
            style={[
              localStyles.activePill,
              {
                left: indicatorX,
                width: indicatorW,
              },
            ]}
          />
        )}

        {TABS.map((tab) => {
          const isActive = formSubMode === tab.id;
          const iconColor = isActive ? '#EFECE6' : 'rgba(255, 255, 255, 0.72)';
          return (
            <Animated.View
              key={tab.id}
              onLayout={handleTabLayout(tab.id)}
              style={{ transform: [{ scale: tabScales[tab.id] }] }}
            >
              <TouchableOpacity
                style={localStyles.btn}
                onPress={() => {
                  hapticSelect();
                  animatePress(tabScales[tab.id]);
                  setFormSubMode(tab.id);
                }}
                activeOpacity={0.85}
              >
                {tab.id === 'report' && <Camera size={12} color={iconColor} />}
                {tab.id === 'ai' && <ScanLine size={12} color={iconColor} />}
                {tab.id === 'video' && <Video size={12} color={iconColor} />}
                <Text style={[localStyles.text, isActive && localStyles.textActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          );
        })}
      </View>

      {formSubMode !== 'video' && (
        <Animated.View
          style={{
            opacity: ghostAppear,
            transform: [
              { scale: Animated.multiply(ghostScale, ghostAppear.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] })) },
            ],
          }}
        >
          <TouchableOpacity
            style={[localStyles.ghostBtn, ghostActive && localStyles.ghostBtnActive]}
            accessibilityLabel="Прошлое фото"
            onPress={() => {
              hapticSelect();
              animatePress(ghostScale);
              if (!latestProgressPhotoUri) {
                showHudToast('Сначала сохрани 1-е фото в «Отчёт» — откроется сравнение 50/50');
                return;
              }
              setShowGhostOverlay((v) => !v);
            }}
            activeOpacity={0.85}
          >
            {ghostActive ? (
              <Eye size={15} color="#0A0B0D" strokeWidth={2.2} />
            ) : (
              <EyeOff size={15} color="#EFECE6" strokeWidth={2} />
            )}
          </TouchableOpacity>
        </Animated.View>
      )}
    </Animated.View>
  );
});

const localStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  track: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10, 11, 16, 0.80)',
    borderRadius: 999,
    padding: 3,
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  activePill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(239, 236, 230, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(239, 236, 230, 0.78)',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    height: 28,
    borderRadius: 999,
  },
  text: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  textActive: {
    color: '#EFECE6',
    fontWeight: '700',
  },
  ghostBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(10, 11, 16, 0.80)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnActive: {
    backgroundColor: '#EFECE6',
    borderColor: '#EFECE6',
  },
  ghostText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  ghostTextActive: {
    color: '#000000',
  },
});
