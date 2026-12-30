import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { hapticSelect } from '../utils/haptics';
import { IOS_DECEL } from '../components/ScreenReveal';

export type TabType = 'workouts' | 'analytics' | 'nutrition' | 'profiles';

interface UseTabNavigationParams {
  currentTab: TabType;
  setCurrentTab: React.Dispatch<React.SetStateAction<TabType>>;
  visitedTabs: Record<TabType, boolean>;
  setVisitedTabs: React.Dispatch<React.SetStateAction<Record<TabType, boolean>>>;
  reduceMotion: boolean;
}

export function useTabNavigation({
  currentTab,
  setCurrentTab,
  visitedTabs,
  setVisitedTabs,
  reduceMotion,
}: UseTabNavigationParams) {
  const TAB_ORDER: TabType[] = ['workouts', 'analytics', 'nutrition', 'profiles'];
  const tabPaneAnims = useRef<Record<TabType, Animated.Value>>({
    workouts: new Animated.Value(1),
    analytics: new Animated.Value(0),
    nutrition: new Animated.Value(0),
    profiles: new Animated.Value(0),
  }).current;
  const tabPillX = useRef(new Animated.Value(0)).current;
  const tabPillScaleX = useRef(new Animated.Value(1)).current;
  const tabPillScaleY = useRef(new Animated.Value(1)).current;
  const tabPillOpacity = useRef(new Animated.Value(1)).current;
  const tabPillInitRef = useRef(false);
  const prevTabIdxRef = useRef(0);
  const [tabBarW, setTabBarW] = useState(0);
  const [tabLayouts, setTabLayouts] = useState<Partial<Record<TabType, { x: number; width: number }>>>({});
  const currentTabRef = useRef<TabType>(currentTab);
  currentTabRef.current = currentTab;
  const visitedTabsRef = useRef(visitedTabs);
  visitedTabsRef.current = visitedTabs;
  const pendingFirstRevealRef = useRef<TabType | null>(null);
  const tabRevealRaf1Ref = useRef<number | null>(null);
  const tabRevealRaf2Ref = useRef<number | null>(null);

  const cancelPendingTabRafs = useCallback(() => {
    if (typeof cancelAnimationFrame !== 'function') return;
    if (tabRevealRaf1Ref.current !== null) {
      cancelAnimationFrame(tabRevealRaf1Ref.current);
      tabRevealRaf1Ref.current = null;
    }
    if (tabRevealRaf2Ref.current !== null) {
      cancelAnimationFrame(tabRevealRaf2Ref.current);
      tabRevealRaf2Ref.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      TAB_ORDER.forEach((t) => tabPaneAnims[t].stopAnimation());
      tabPillX.stopAnimation();
      tabPillScaleX.stopAnimation();
      tabPillScaleY.stopAnimation();
      tabPillOpacity.stopAnimation();
      cancelPendingTabRafs();
    };
  }, [tabPaneAnims, tabPillX, tabPillScaleX, tabPillScaleY, tabPillOpacity, cancelPendingTabRafs]);

  const handleTabItemLayout = useCallback((tab: TabType, e: any) => {
    const { x, width } = e.nativeEvent.layout;
    const rx = Math.round(x * 2) / 2;
    const rw = Math.round(width * 2) / 2;
    if (rw <= 0) return;
    setTabLayouts((prev) => {
      const cur = prev[tab];
      if (cur && cur.x === rx && cur.width === rw) return prev;
      return { ...prev, [tab]: { x: rx, width: rw } };
    });
  }, []);

  const activeTabMetric = useMemo(() => {
    const PILL_INSET = 2;
    const BAR_BORDER = 1;
    const measured = tabLayouts[currentTab];
    if (measured && measured.width > 12) {
      return {
        x: Math.max(0, measured.x - BAR_BORDER + PILL_INSET),
        width: Math.max(24, measured.width - PILL_INSET * 2),
      };
    }
    if (tabBarW <= 120) return null;
    const centerSlotW = 62;
    const sidePad = 4;
    const innerW = tabBarW - BAR_BORDER * 2 - sidePad * 2;
    const tabSlotW = (innerW - centerSlotW) / 4;
    const idx = Math.max(0, TAB_ORDER.indexOf(currentTab));
    const slotX = sidePad + (idx < 2 ? idx * tabSlotW : idx * tabSlotW + centerSlotW);
    return {
      x: Math.max(0, slotX + PILL_INSET),
      width: Math.max(24, tabSlotW - PILL_INSET * 2),
    };
  }, [currentTab, tabBarW, tabLayouts]);

  useEffect(() => {
    if (!activeTabMetric) return;
    const nextIdx = Math.max(0, TAB_ORDER.indexOf(currentTab));
    const targetX = activeTabMetric.x;

    if (!tabPillInitRef.current || reduceMotion) {
      tabPillX.stopAnimation();
      tabPillScaleX.stopAnimation();
      tabPillScaleY.stopAnimation();
      tabPillOpacity.stopAnimation();
      tabPillX.setValue(targetX);
      tabPillScaleX.setValue(1);
      tabPillScaleY.setValue(1);
      tabPillOpacity.setValue(1);
      tabPillInitRef.current = true;
      prevTabIdxRef.current = nextIdx;
      return;
    }

    const prevIdx = prevTabIdxRef.current;
    prevTabIdxRef.current = nextIdx;

    if (prevIdx === nextIdx) {
      // Layout adjustment only (e.g. orientation/window resize) — snap cleanly without bouncing
      tabPillX.setValue(targetX);
      return;
    }

    const crossesCenter = (prevIdx <= 1 && nextIdx >= 2) || (prevIdx >= 2 && nextIdx <= 1);
    tabPillX.stopAnimation();
    tabPillScaleX.stopAnimation();
    tabPillScaleY.stopAnimation();
    tabPillOpacity.stopAnimation();

    const animations: Animated.CompositeAnimation[] = [
      Animated.spring(tabPillX, {
        toValue: targetX,
        stiffness: crossesCenter ? 255 : 330,
        damping: crossesCenter ? 26 : 29,
        mass: crossesCenter ? 0.78 : 0.68,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(tabPillScaleX, {
          toValue: crossesCenter ? 1.15 : 1.07,
          duration: crossesCenter ? 90 : 70,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(tabPillScaleX, {
          toValue: 1,
          stiffness: 320,
          damping: 25,
          mass: 0.62,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(tabPillScaleY, {
          toValue: crossesCenter ? 0.85 : 0.94,
          duration: crossesCenter ? 90 : 70,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(tabPillScaleY, {
          toValue: 1,
          stiffness: 320,
          damping: 25,
          mass: 0.62,
          useNativeDriver: true,
        }),
      ]),
    ];

    if (crossesCenter) {
      animations.push(
        Animated.sequence([
          Animated.timing(tabPillOpacity, {
            toValue: 0.6,
            duration: 85,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(tabPillOpacity, {
            toValue: 1,
            duration: 155,
            easing: IOS_DECEL,
            useNativeDriver: true,
          }),
        ])
      );
    } else {
      tabPillOpacity.setValue(1);
    }

    const anim = Animated.parallel(animations);
    anim.start();
    return () => anim.stop();
  }, [activeTabMetric, currentTab, reduceMotion, tabPillX, tabPillScaleX, tabPillScaleY, tabPillOpacity]);

  const tabPaneStyles = useMemo(() => {
    const make = (t: TabType) => ({
      opacity: tabPaneAnims[t].interpolate({
        inputRange: [0, 1],
        outputRange: [0, 1],
      }),
      transform: [
        {
          translateY: tabPaneAnims[t].interpolate({
            inputRange: [0, 1],
            outputRange: [reduceMotion ? 0 : 6, 0],
          }),
        },
      ],
    });
    return {
      workouts: make('workouts'),
      analytics: make('analytics'),
      nutrition: make('nutrition'),
      profiles: make('profiles'),
    };
  }, [tabPaneAnims, reduceMotion]);

  const runTabReveal = useCallback((tab: TabType) => {
    const paneVal = tabPaneAnims[tab];
    paneVal.stopAnimation();
    if (reduceMotion) {
      paneVal.setValue(1);
      return;
    }
    paneVal.setValue(0);
    Animated.timing(paneVal, {
      toValue: 1,
      duration: 150,
      easing: IOS_DECEL,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, tabPaneAnims]);

  useEffect(() => {
    const pending = pendingFirstRevealRef.current;
    if (!pending || !visitedTabs[pending]) return;
    pendingFirstRevealRef.current = null;
    if (currentTabRef.current !== pending) return;

    if (reduceMotion) {
      tabPaneAnims[pending].setValue(1);
      return;
    }

    cancelPendingTabRafs();
    // Double-rAF waits until React commits the newly-mounted screen AND Android completes Frame 1 layout,
    // so the native-driver entrance animation runs at full 60fps with zero first-open jump/stutter.
    if (typeof requestAnimationFrame === 'function') {
      tabRevealRaf1Ref.current = requestAnimationFrame(() => {
        tabRevealRaf1Ref.current = null;
        tabRevealRaf2Ref.current = requestAnimationFrame(() => {
          tabRevealRaf2Ref.current = null;
          if (currentTabRef.current === pending) {
            runTabReveal(pending);
          }
        });
      });
    } else {
      runTabReveal(pending);
    }
  }, [visitedTabs, reduceMotion, runTabReveal, tabPaneAnims, cancelPendingTabRafs]);

  const switchTabAnimated = useCallback((tab: TabType) => {
    if (tab === currentTabRef.current) return;
    hapticSelect();
    cancelPendingTabRafs();
    currentTabRef.current = tab;

    if (!visitedTabsRef.current[tab]) {
      const paneVal = tabPaneAnims[tab];
      paneVal.stopAnimation();
      paneVal.setValue(0);
      pendingFirstRevealRef.current = tab;
      setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
      setCurrentTab(tab);
      return;
    }

    pendingFirstRevealRef.current = null;
    setCurrentTab(tab);
    runTabReveal(tab);
  }, [cancelPendingTabRafs, runTabReveal, tabPaneAnims]);

  const handleTabBarLayout = useCallback((e: any) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setTabBarW((prev) => (prev === w ? prev : w));
  }, []);

  return {
    tabPaneAnims,
    tabPaneStyles,
    tabPillX,
    tabPillScaleX,
    tabPillScaleY,
    tabPillOpacity,
    activeTabMetric,
    handleTabItemLayout,
    handleTabBarLayout,
    switchTabAnimated,
  };
}
