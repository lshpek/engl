import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  Animated,
  Easing,
  AppState,
  BackHandler,
  Keyboard,
  Platform,
  Image,
} from 'react-native';


import {
  AppDatabase,
  GoogleAccountSession,
  ProgramTemplate,
  UserProfile,
  WorkoutDayTemplate,
  WorkoutSessionLog,
  ActiveWorkoutDraft,
  LoggedFoodEntry,
  ProgressPhotoEntry,
} from './src/types';
import {
  INITIAL_DB,
  loadDatabase,
  scheduleSaveDatabase,
  flushPendingDatabaseSave,
  saveActiveDraft,
  loadActiveDraft,
  resolveLatestActiveDraft,
} from './src/storage/storageService';
import { COLORS, applyOledBlack, applyTheme, isLightTheme, applyWallpaperVisuals, useThemeStyles, useReduceMotion, getSelectedContour } from './src/constants/theme';
import { MobileViewportShell } from './src/components/MobileViewportShell';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { AuthScreen } from './src/screens/AuthScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { WorkoutsScreen } from './src/screens/WorkoutsScreen';
import { ActiveWorkoutScreen } from './src/screens/ActiveWorkoutScreen';
import { ProfilesScreen } from './src/screens/ProfilesScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { NutritionScreen } from './src/screens/NutritionScreen';
import { HeaderProfileBar } from './src/components/HeaderProfileBar';
import { GlobalAiChatModal } from './src/components/GlobalAiChatModal';
import { OtherProgramTimer } from './src/components/RestTimerOverlay';
import { calculateNutritionTargets } from './src/utils/calculations';
import { localIsoDate } from './src/utils/week';
import { syncWorkoutReminders, subscribeSleepNotificationActions } from './src/storage/notificationService';
import { recordAppBackgroundForSleep, saveSleepLog } from './src/utils/sleepTracker';
import {
  Dumbbell,
  BarChart3,
  User,
  PlayCircle,
  X,
  Utensils,
  ScanBarcode,
} from 'lucide-react-native';
import { AnimatedPressableCard } from './src/components/AnimatedPressableCard';
import { BottomEdgeFade } from './src/components/BottomEdgeFade';
import { IOS_DECEL, ScreenEntrance } from './src/components/ScreenReveal';
import { hapticSelect } from './src/utils/haptics';
import { useInterFonts } from './src/utils/customFonts';
import { PostWorkoutSummaryModal } from './src/components/PostWorkoutSummaryModal';
import { ProfileManagerModal } from './src/components/ProfileManagerModal';
import { FullScreenScannerModal } from './src/components/FullScreenScannerModal';
import { OlympicSplashOverlay } from './src/components/OlympicSplashOverlay';
import { ProgramSwitcherModal } from './src/components/ProgramSwitcherModal';
import { ChuggerAssistant } from './src/components/ChuggerAssistant';

import { createAppStyles } from './src/app/styles';
import { TabType, useTabNavigation } from './src/app/useTabNavigation';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(INITIAL_DB);
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentTab, setCurrentTab] = useState<TabType>('workouts');
  const [visitedTabs, setVisitedTabs] = useState<Record<TabType, boolean>>({
    workouts: true,
    analytics: false,
    nutrition: false,
    profiles: false,
  });
  const [creatingNewProfile, setCreatingNewProfile] = useState(false);
  const styles = useThemeStyles(createAppStyles);
  const reduceMotion = useReduceMotion();
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const [activeWorkout, setActiveWorkout] = useState<{
    program: ProgramTemplate;
    day: WorkoutDayTemplate;
    resumeDraft?: ActiveWorkoutDraft | null;
  } | null>(null);
  const [sessionDrafts, setSessionDrafts] = useState<Record<string, ActiveWorkoutDraft>>({});
  const [restTimers, setRestTimers] = useState<Record<string, OtherProgramTimer>>({});
  const [showProgramSwitcher, setShowProgramSwitcher] = useState(false);
  const [finishedSummarySession, setFinishedSummarySession] = useState<WorkoutSessionLog | null>(null);
  const [showProfileManager, setShowProfileManager] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showFullScanner, setShowFullScanner] = useState(false);
  const [showGlobalAiChat, setShowGlobalAiChat] = useState(false);


  const activeProfilePrefs = db.activeProfileId
    ? db.profiles.find((profile) => profile.id === db.activeProfileId)?.preferences
    : undefined;
  const reminderEnabled = db.activeProfileId ? (activeProfilePrefs?.workoutRemindersEnabled ?? true) : false;
  const sleepCheckinEnabled = db.activeProfileId ? (activeProfilePrefs?.sleepCheckinEnabled ?? reminderEnabled) : false;
  const weeklyCheckinEnabled = db.activeProfileId ? (activeProfilePrefs?.weeklyCheckinEnabled ?? reminderEnabled) : false;
  const nutritionCheckinEnabled = db.activeProfileId ? (activeProfilePrefs?.nutritionCheckinEnabled ?? false) : false;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      if (!document.getElementById('omega-cormorant-sc-font')) {
        const link = document.createElement('link');
        link.id = 'omega-cormorant-sc-font';
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Cormorant+SC:wght@500;600;700&display=swap';
        document.head.appendChild(link);
      }
    }
  }, []);

  useEffect(() => {
    Promise.all([loadDatabase(), loadActiveDraft()]).then(([loaded, sepDraft]) => {
      applyOledBlack(loaded.oledBlack !== false);
      if (loaded.selectedTheme) applyTheme(loaded.selectedTheme);
      const defaultOlympWp = { uri: 'builtin:olymp', opacity: 1, dimOpacity: 0.70, blurRadius: 0, cardOpacity: 0.90 };
      const initialWp = loaded.wallpaper === undefined
        ? defaultOlympWp
        : loaded.wallpaper;
      applyWallpaperVisuals(initialWp || null);
      const resolvedDraft = resolveLatestActiveDraft(loaded.activeDraft, sepDraft);
      if (resolvedDraft && !sepDraft) {
        void saveActiveDraft(resolvedDraft);
      }
      const merged = {
        ...loaded,
        activeDraft: resolvedDraft,
        wallpaper: initialWp,
      };
      setDb(merged);
      setIsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    void syncWorkoutReminders(reminderEnabled, {
      workout: reminderEnabled,
      sleep: sleepCheckinEnabled,
      weekly: weeklyCheckinEnabled,
      nutrition: nutritionCheckinEnabled,
    });
  }, [isLoaded, db.activeProfileId, reminderEnabled, sleepCheckinEnabled, weeklyCheckinEnabled, nutritionCheckinEnabled]);

  useInterFonts();

  useEffect(() => {
    return subscribeSleepNotificationActions((hours) => {
      void saveSleepLog({ hours, source: 'notification' });
    });
  }, []);

  const {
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
  } = useTabNavigation({
    currentTab,
    setCurrentTab,
    visitedTabs,
    setVisitedTabs,
    reduceMotion,
  });


  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showFullScanner) {
        setShowFullScanner(false);
        return true;
      }
      if (showProfileManager) {
        setShowProfileManager(false);
        return true;
      }
      if (finishedSummarySession) {
        setFinishedSummarySession(null);
        return true;
      }
      if (showProgramSwitcher) {
        setShowProgramSwitcher(false);
        return true;
      }
      if (activeWorkout) {
        return true;
      }
      if (currentTab !== 'workouts') {
        switchTabAnimated('workouts');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [showFullScanner, showProfileManager, finishedSummarySession, showProgramSwitcher, activeWorkout, currentTab]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        flushPendingDatabaseSave();
        void recordAppBackgroundForSleep();
      }
    });
    return () => {
      sub.remove();
      flushPendingDatabaseSave();
    };
  }, []);

  const dbRef = useRef<AppDatabase>(db);
  dbRef.current = db;

  const persistDb = useCallback((nextDb: AppDatabase) => {
    dbRef.current = nextDb;
    setDb(nextDb);
    scheduleSaveDatabase(nextDb);
  }, []);

  const handleOpenProfilesModal = useCallback(() => setShowProfileManager(true), []);
  const handleUpdateProfile = useCallback((updated: UserProfile) => {
    const cur = dbRef.current;
    persistDb({
      ...cur,
      profiles: cur.profiles.map((p) => (p.id === updated.id ? updated : p)),
    });
  }, [persistDb]);
  const handleSelectTheme = useCallback((themeId: any) => {
    const cur = dbRef.current;
    applyTheme(themeId);
    const nextWp = cur.wallpaper !== undefined
      ? cur.wallpaper
      : { uri: 'builtin:olymp', opacity: 1, dimOpacity: 0.70, blurRadius: 0, cardOpacity: 0.90 };
    applyWallpaperVisuals(nextWp || null);
    persistDb({ ...cur, selectedTheme: themeId, wallpaper: nextWp });
  }, [persistDb]);
  const handleToggleOledBlack = useCallback((enabled: boolean) => {
    const cur = dbRef.current;
    applyOledBlack(enabled);
    persistDb({ ...cur, oledBlack: enabled });
  }, [persistDb]);
  const handleUpdateWallpaper = useCallback((nextWp: any) => {
    const cur = dbRef.current;
    applyWallpaperVisuals(nextWp);
    persistDb({ ...cur, wallpaper: nextWp });
  }, [persistDb]);
  const handleUpdatePrograms = useCallback((programs: ProgramTemplate[]) => {
    persistDb({ ...dbRef.current, programs });
  }, [persistDb]);
  const handleStartWorkout = useCallback((program: ProgramTemplate, day: WorkoutDayTemplate) => {
    setActiveWorkout({ program, day, resumeDraft: null });
  }, []);
  const handleDeleteSession = useCallback((sessionId: string) => {
    const cur = dbRef.current;
    persistDb({
      ...cur,
      sessions: cur.sessions.filter((session) => session.id !== sessionId),
    });
  }, [persistDb]);
  const handleSelectProfile = useCallback((id: string) => {
    persistDb({ ...dbRef.current, activeProfileId: id });
  }, [persistDb]);
  const handleCreateNewProfile = useCallback(() => setCreatingNewProfile(true), []);
  const handleDeleteProfile = useCallback((id: string) => {
    const cur = dbRef.current;
    const remaining = cur.profiles.filter((p) => p.id !== id);
    persistDb({
      ...cur,
      profiles: remaining,
      activeProfileId: remaining[0]?.id || null,
    });
  }, [persistDb]);
  const handleImportDatabase = useCallback((importedDb: AppDatabase) => {
    persistDb(importedDb);
  }, [persistDb]);
  const handleSignOutGoogle = useCallback(() => {
    persistDb({ ...dbRef.current, googleAccount: null });
  }, [persistDb]);
  const handleOpenFullScanner = useCallback(() => setShowFullScanner(true), []);

  const renderContent = () => {
    if (!isLoaded) {
      return (
        <SafeAreaView style={styles.loadingScreen}>
          <ActivityIndicator size="large" color={COLORS.neon} />
          <Text style={styles.loadingText}>Инициализация KALOS...</Text>
        </SafeAreaView>
      );
    }

    if (!db.googleAccount) {
      return (
        <SafeAreaView style={styles.root}>
          <StatusBar barStyle={isLightTheme() ? 'dark-content' : 'light-content'} backgroundColor={COLORS.bgOuterWeb} translucent={false} />
          <AuthScreen
            onSignInGoogle={(googleAccount: GoogleAccountSession) => {
              persistDb({ ...db, googleAccount });
            }}
          />
        </SafeAreaView>
      );
    }

    const activeProfile =
      db.profiles.find((p) => p.id === db.activeProfileId) ||
      db.profiles[0] ||
      null;

    if (!activeProfile || creatingNewProfile) {
      return (
        <SafeAreaView style={styles.root}>
          <StatusBar barStyle={isLightTheme() ? 'dark-content' : 'light-content'} backgroundColor={COLORS.bgOuterWeb} translucent={false} />
          <OnboardingScreen
            defaultEmail={db.googleAccount.email}
            defaultName={
              db.profiles.length === 0
                ? db.googleAccount.displayName
                : `Профиль #${db.profiles.length + 1}`
            }
            isAddingAdditional={db.profiles.length > 0}
            onSaveProfile={(newProf: UserProfile) => {
              const nextProfiles = [...db.profiles, newProf];
              persistDb({
                ...db,
                profiles: nextProfiles,
                activeProfileId: newProf.id,
              });
              setCreatingNewProfile(false);
              setCurrentTab('workouts');
            }}
            onCancel={() => setCreatingNewProfile(false)}
          />
        </SafeAreaView>
      );
    }

    if (activeWorkout) {
      const currentKey = `${activeWorkout.program.id}::${activeWorkout.day.id}`;
      const activeDraftCount = Object.keys(sessionDrafts).length;
      const otherTimersList = Object.values(restTimers).filter((t) => t.key !== currentKey);

      const switchToProgramDay = (progId: string, dayId: string) => {
        const targetProg = db.programs.find((p) => p.id === progId);
        const targetDay = targetProg?.days.find((d) => d.id === dayId);
        if (!targetProg || !targetDay) return;
        const targetKey = `${targetProg.id}::${targetDay.id}`;
        setShowProgramSwitcher(false);
        setActiveWorkout({
          program: targetProg,
          day: targetDay,
          resumeDraft: sessionDrafts[targetKey] || null,
        });
      };

      return (
        <SafeAreaView style={styles.root}>
          <StatusBar barStyle={isLightTheme() ? 'dark-content' : 'light-content'} backgroundColor={COLORS.bgOuterWeb} translucent={false} />
          <ScreenEntrance key={currentKey}>
          <ErrorBoundary screenName="Тренировка" onReset={() => setActiveWorkout(null)}>
          <ActiveWorkoutScreen
            program={activeWorkout.program}
            day={activeWorkout.day}
            profile={activeProfile}
            pastSessions={db.sessions}
            initialDraft={activeWorkout.resumeDraft ?? sessionDrafts[currentKey] ?? null}
            activeDraftCount={activeDraftCount}
            initialRestTimer={restTimers[currentKey] || null}
            otherRestTimers={otherTimersList}
            onSyncRestTimer={(timer) => {
              setRestTimers((prev) => {
                const next = { ...prev };
                if (timer) next[currentKey] = timer;
                else delete next[currentKey];
                return next;
              });
            }}
            onOpenProgramSwitcher={() => setShowProgramSwitcher(true)}
            onSwitchToProgram={switchToProgramDay}
            onUpdateProgramExerciseName={(progId, dayId, exId, newName, dosage) => {
              const nextPrograms = db.programs.map((p) => {
                if (p.id !== progId) return p;
                return {
                  ...p,
                  days: p.days.map((d) => {
                    if (d.id !== dayId) return d;
                    return {
                      ...d,
                      exercises: d.exercises.map((e) =>
                        e.id === exId
                          ? {
                              ...e,
                              name: newName,
                              defaultWeight: undefined,
                              defaultReps: undefined,
                              baselineReps: undefined,
                              ...(dosage?.targetSets ? { targetSets: dosage.targetSets } : {}),
                              ...(dosage?.targetReps ? { targetReps: dosage.targetReps } : {}),
                              ...(dosage?.restSeconds ? { restSeconds: dosage.restSeconds } : {}),
                              ...(typeof dosage?.usesBodyweight === 'boolean'
                                ? { usesBodyweight: dosage.usesBodyweight, weightLabel: dosage.weightLabel }
                                : {}),
                            }
                          : e
                      ),
                    };
                  }),
                };
              });
              persistDb({ ...db, programs: nextPrograms });
            }}
            onSaveDraft={(draft) => {
              if (draft) {
                const key = `${draft.programId}::${draft.dayId}`;
                setSessionDrafts((prev) => ({ ...prev, [key]: draft }));
              } else {
                setSessionDrafts((prev) => {
                  const next = { ...prev };
                  delete next[currentKey];
                  return next;
                });
              }
              saveActiveDraft(draft);
            }}
            onUpdateProfile={(updatedProf) => {
              const nextProfiles = db.profiles.map((p) =>
                p.id === updatedProf.id ? updatedProf : p
              );
              persistDb({ ...db, profiles: nextProfiles });
            }}
            onFinishSession={(sessionLog: WorkoutSessionLog) => {
              setSessionDrafts((prev) => {
                const next = { ...prev };
                delete next[currentKey];
                return next;
              });
              setRestTimers((prev) => {
                const next = { ...prev };
                delete next[currentKey];
                return next;
              });
              persistDb({
                ...db,
                sessions: [sessionLog, ...db.sessions],
                activeDraft: null,
              });
              setActiveWorkout(null);
              setFinishedSummarySession(sessionLog);
              switchTabAnimated('analytics');
            }}
            onCancelSession={() => {
              setSessionDrafts((prev) => {
                const next = { ...prev };
                delete next[currentKey];
                return next;
              });
              setRestTimers((prev) => {
                const next = { ...prev };
                delete next[currentKey];
                return next;
              });
              saveActiveDraft(null); persistDb({ ...db, activeDraft: null });
              setActiveWorkout(null);
            }}
          />
          </ErrorBoundary>
          </ScreenEntrance>

          <ProgramSwitcherModal
            visible={showProgramSwitcher}
            onClose={() => setShowProgramSwitcher(false)}
            programs={db.programs}
            currentKey={currentKey}
            sessionDrafts={sessionDrafts}
            restTimers={restTimers}
            onSelectDay={(program, day, resumeDraft) =>
              setActiveWorkout({ program, day, resumeDraft })
            }
          />
        </SafeAreaView>
      );
    }

    const hasDraftForProfile =
      db.activeDraft && db.activeDraft.profileId === activeProfile.id;

    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle={isLightTheme() ? 'dark-content' : 'light-content'} backgroundColor={COLORS.bgOuterWeb} translucent={false} />

        <HeaderProfileBar
          activeProfile={activeProfile}
          profilesCount={db.profiles.length}
          googleAccount={db.googleAccount}
          onOpenProfilesModal={handleOpenProfilesModal}
          onUpdateProfile={handleUpdateProfile}
          onSelectTheme={handleSelectTheme}
          oledBlack={db.oledBlack !== false}
          onToggleOledBlack={handleToggleOledBlack}
          wallpaper={db.wallpaper || null}
          onUpdateWallpaper={handleUpdateWallpaper}
          onOpenAiChat={() => setShowGlobalAiChat(true)}
          externalThemeModalOpen={showThemeModal}
          onCloseExternalThemeModal={() => setShowThemeModal(false)}
        />

        {hasDraftForProfile && db.activeDraft && (
          <View style={styles.recoveryBanner}>
            <TouchableOpacity
              style={styles.recoveryMain}
              activeOpacity={0.82}
              accessibilityRole="button"
              onPress={() => {
                const draft = db.activeDraft!;
                const prog =
                  db.programs.find((p) => p.id === draft.programId) ||
                  db.programs[0];
                const day =
                  prog.days.find((d) => d.id === draft.dayId) || prog.days[0];
                setActiveWorkout({ program: prog, day, resumeDraft: draft });
              }}
            >
              <View style={styles.recoveryPlayBadge}>
                <PlayCircle size={17} color={COLORS.neon} strokeWidth={2.2} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.recoveryEyebrow}>Активная сессия</Text>
                <Text style={styles.recoveryTitle} numberOfLines={1}>
                  {db.activeDraft.dayTitle}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.recoveryClose}
              hitSlop={8}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Сбросить черновик тренировки"
              onPress={() => { void saveActiveDraft(null); persistDb({ ...db, activeDraft: null }); }}
            >
              <X size={14} color={COLORS.textSecondary} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.mainBody}>
          {visitedTabs.workouts && (
            <View
              style={[StyleSheet.absoluteFill, currentTab === 'workouts' ? styles.tabPaneActive : styles.tabPaneHidden]}
              pointerEvents={currentTab === 'workouts' ? 'auto' : 'none'}
            >
              <Animated.View style={[{ flex: 1 }, tabPaneStyles.workouts]}>
                <ErrorBoundary screenName="Программы">
                <WorkoutsScreen
                  programs={db.programs}
                  activeProfileId={activeProfile.id}
                  sessions={db.sessions}
                  cardioEnabled={activeProfile.cardioEnabled !== false}
                  jointFlags={activeProfile.jointFlags}
                  onStartWorkout={handleStartWorkout}
                  onUpdatePrograms={handleUpdatePrograms}
                />
                </ErrorBoundary>
              </Animated.View>
            </View>
          )}

          {visitedTabs.analytics && (
            <View
              style={[StyleSheet.absoluteFill, currentTab === 'analytics' ? styles.tabPaneActive : styles.tabPaneHidden]}
              pointerEvents={currentTab === 'analytics' ? 'auto' : 'none'}
            >
              <Animated.View style={[{ flex: 1 }, tabPaneStyles.analytics]}>
                <ErrorBoundary screenName="Прогрессия">
                <AnalyticsScreen
                  activeProfile={activeProfile}
                  programs={db.programs}
                  sessions={db.sessions}
                  onUpdatePrograms={handleUpdatePrograms}
                  onUpdateProfile={handleUpdateProfile}
                  onDeleteSession={handleDeleteSession}
                  onStartWorkout={() => switchTabAnimated('workouts')}
                />
                </ErrorBoundary>
              </Animated.View>
            </View>
          )}

          {visitedTabs.nutrition && (
            <View
              style={[StyleSheet.absoluteFill, currentTab === 'nutrition' ? styles.tabPaneActive : styles.tabPaneHidden]}
              pointerEvents={currentTab === 'nutrition' ? 'auto' : 'none'}
            >
              <Animated.View style={[{ flex: 1 }, tabPaneStyles.nutrition]}>
                <ErrorBoundary screenName="Питание">
                <NutritionScreen
                  activeProfile={activeProfile}
                  activeProgram={db.programs[0]}
                  onUpdateProfile={handleUpdateProfile}
                />
                </ErrorBoundary>
              </Animated.View>
            </View>
          )}

          {visitedTabs.profiles && (
            <View
              style={[StyleSheet.absoluteFill, currentTab === 'profiles' ? styles.tabPaneActive : styles.tabPaneHidden]}
              pointerEvents={currentTab === 'profiles' ? 'auto' : 'none'}
            >
              <Animated.View style={[{ flex: 1 }, tabPaneStyles.profiles]}>
                <ErrorBoundary screenName="Профиль">
                <ProfilesScreen
                  db={db}
                  profiles={db.profiles}
                  activeProfileId={activeProfile.id}
                  activeProgram={db.programs[0]}
                  googleAccount={db.googleAccount}
                  onSelectProfile={handleSelectProfile}
                  onCreateNewProfile={handleCreateNewProfile}
                  onUpdateProfile={handleUpdateProfile}
                  onDeleteProfile={handleDeleteProfile}
                  onImportDatabase={handleImportDatabase}
                  onSignOutGoogle={handleSignOutGoogle}
                  onOpenThemeModal={() => setShowThemeModal(true)}
                />
                </ErrorBoundary>
              </Animated.View>
            </View>
          )}
        </View>

        {!isKeyboardVisible && (
          <>
          <BottomEdgeFade />
          <View style={styles.bottomDockWrap} pointerEvents="box-none">
            <View
              style={styles.bottomTabBar}
              onLayout={handleTabBarLayout}
            >
              {/* Per-tab crisp active pill prevents overlap over center scan orb */}

              {([
                { id: 'workouts' as TabType, label: 'Программы', Icon: Dumbbell },
                { id: 'analytics' as TabType, label: 'Прогрессия', Icon: BarChart3 },
              ]).map(({ id, label, Icon }) => {
                const active = currentTab === id;
                return (
                  <AnimatedPressableCard
                    key={id}
                    style={[styles.tabItem, active && styles.tabItemActive]}
                    scaleTo={0.92}
                    onLayout={(e) => handleTabItemLayout(id, e)}
                    onPress={() => switchTabAnimated(id)}
                    accessibilityLabel={label}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    aria-selected={active}
                  >
                    <Icon
                      size={17}
                      strokeWidth={active ? 2.3 : 1.8}
                      color={active ? COLORS.neon : COLORS.textSecondary}
                    />
                    <Text
                      style={[styles.tabLabel, active && styles.tabLabelActive]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                    >
                      {label}
                    </Text>
                  </AnimatedPressableCard>
                );
              })}

              {/* CENTER SCAN ORB CRADLED SEAMLESSLY IN THE CURVED NOTCH */}
              <View style={styles.centerScanSlot} pointerEvents="box-none">
                <AnimatedPressableCard
                  style={[styles.centerScanBtn, showFullScanner && styles.centerScanBtnActive]}
                  scaleTo={0.9}
                  onPress={handleOpenFullScanner}
                  accessibilityLabel="Открыть сканер"
                  accessibilityRole="button"
                  accessibilityHint="Камера для еды, штрихкодов и отчётов формы"
                >
                  <View style={[styles.centerScanInner, showFullScanner && styles.centerScanInnerActive]}>
                    <ScanBarcode
                      size={23}
                      strokeWidth={2.2}
                      color={showFullScanner ? COLORS.onAccent : COLORS.neon}
                    />
                  </View>
                </AnimatedPressableCard>
              </View>

              {([
                { id: 'nutrition' as TabType, label: 'Питание', Icon: Utensils },
                { id: 'profiles' as TabType, label: 'Профиль', Icon: User },
              ]).map(({ id, label, Icon }) => {
                const active = currentTab === id;
                return (
                  <AnimatedPressableCard
                    key={id}
                    style={[styles.tabItem, active && styles.tabItemActive]}
                    scaleTo={0.92}
                    onLayout={(e) => handleTabItemLayout(id, e)}
                    onPress={() => switchTabAnimated(id)}
                    accessibilityLabel={label}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    aria-selected={active}
                  >
                    <Icon
                      size={17}
                      strokeWidth={active ? 2.3 : 1.8}
                      color={active ? COLORS.neon : COLORS.textSecondary}
                    />
                    <Text
                      style={[styles.tabLabel, active && styles.tabLabelActive]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                    >
                      {label}
                    </Text>
                  </AnimatedPressableCard>
                );
              })}
            </View>
          </View>
          </>
        )}

        {activeProfile && activeProfilePrefs?.chuggerEnabled !== false && !showFullScanner && !showGlobalAiChat && !showProfileManager && (
          <ChuggerAssistant
            profile={activeProfile}
            sessions={db.sessions}
            program={db.programs[0] || null}
            tab={currentTab}
            hidden={activeWorkout !== null}
            onAskAi={() => setShowGlobalAiChat(true)}
            onDisable={() =>
              handleUpdateProfile({
                ...activeProfile,
                preferences: {
                  ...(activeProfile.preferences || {}),
                  chuggerEnabled: false,
                } as UserProfile['preferences'],
              })
            }
          />
        )}

        <PostWorkoutSummaryModal
          session={finishedSummarySession}
          pastSessions={db.sessions}
          onClose={() => setFinishedSummarySession(null)}
        />

        <ProfileManagerModal
          visible={showProfileManager}
          profiles={db.profiles}
          activeProfileId={activeProfile.id}
          onSelectProfile={handleSelectProfile}
          onCreateNewProfile={handleCreateNewProfile}
          onDeleteProfile={handleDeleteProfile}
          onOpenProfileTab={() => switchTabAnimated('profiles')}
          onClose={() => setShowProfileManager(false)}
        />

        {showFullScanner && (() => {
          const baseT = calculateNutritionTargets(
            activeProfile.weight,
            activeProfile.height,
            activeProfile.age,
            activeProfile.goal,
            db.programs[0],
            activeProfile.cardioEnabled !== false,
            activeProfile.gender
          );
          const off = Math.round(activeProfile.calorieOffset || 0);
          const scanTargets = {
            kcal: Math.max(1200, baseT.kcal + off),
            protein: baseT.protein,
            fats: baseT.fats,
            carbs: Math.max(60, Math.round(baseT.carbs + off / 4)),
          };
          const todayIso = localIsoDate(new Date());
          return (
            <ErrorBoundary screenName="Сканер" onReset={() => setShowFullScanner(false)}>
        <FullScreenScannerModal
              visible={showFullScanner}
              selectedDate={todayIso}
              activeProfile={activeProfile}
              targets={scanTargets}
              onClose={() => setShowFullScanner(false)}
              onAddEntries={(entries: LoggedFoodEntry[], saveToCustomFoods?: boolean) => {
                if (!entries.length) return;
                const nextProfiles = db.profiles.map((p) => {
                  if (p.id !== activeProfile.id) return p;
                  let nextCustom = [...(p.customFoods || [])];
                  if (saveToCustomFoods !== false) {
                    const existingNames = new Set(nextCustom.map((cf) => cf.name.trim().toLowerCase()));
                    entries.forEach((e) => {
                      const g = Math.max(1, Number(e.grams) || 100);
                      const cleanName = e.name.trim();
                      const key = cleanName.toLowerCase();
                      if (cleanName && !existingNames.has(key)) {
                        existingNames.add(key);
                        nextCustom.unshift({
                          id: `cf_scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                          name: cleanName,
                          category: 'other',
                          kcalPer100g: Math.round((e.kcal / g) * 100),
                          proteinPer100g: Math.round(((e.protein / g) * 100) * 10) / 10,
                          fatsPer100g: Math.round(((e.fats / g) * 100) * 10) / 10,
                          carbsPer100g: Math.round(((e.carbs / g) * 100) * 10) / 10,
                        });
                      }
                    });
                  }
                  return {
                    ...p,
                    foodLogs: [...(p.foodLogs || []), ...entries],
                    customFoods: nextCustom.slice(0, 200),
                  };
                });
                persistDb({ ...db, profiles: nextProfiles });
              }}
              onSaveProgressPhoto={(photoUri: string, note: string, poseId?: string, poseLabel?: string) => {
                const newPhoto: ProgressPhotoEntry = {
                  id: `ph_${Date.now()}`,
                  date: todayIso,
                  weight: activeProfile.weight,
                  note,
                  poseId,
                  poseLabel,
                  dataUri: photoUri,
                };
                const nextProfiles = db.profiles.map((p) =>
                  p.id === activeProfile.id
                    ? { ...p, progressPhotos: [newPhoto, ...(p.progressPhotos || [])] }
                    : p
                );
                persistDb({ ...db, profiles: nextProfiles });
              }}
            />
        </ErrorBoundary>
          );
        })()}

        <ErrorBoundary screenName="AI-чат" onReset={() => setShowGlobalAiChat(false)}>
          <GlobalAiChatModal
            visible={showGlobalAiChat}
            onClose={() => setShowGlobalAiChat(false)}
            activeProfile={activeProfile}
            programs={db.programs}
            sessions={db.sessions}
          />
        </ErrorBoundary>
      </SafeAreaView>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bgOuterWeb }}>
      <ErrorBoundary>
        <MobileViewportShell>
          <View style={{ flex: 1, backgroundColor: db.wallpaper?.uri ? (isLightTheme() ? '#F4F4F6' : '#07080B') : COLORS.bgDeep }}>
            {db.wallpaper?.uri ? (
              <>
                <Image
                  source={db.wallpaper.uri === 'builtin:olymp' ? require('./assets/olymp_wallpaper.jpg') : { uri: db.wallpaper.uri }}
                  style={StyleSheet.absoluteFillObject}
                  resizeMode="cover"
                />
                <View
                  style={[
                    StyleSheet.absoluteFillObject,
                    {
                      backgroundColor: isLightTheme() ? '#F4F4F6' : '#07080B',
                      opacity: Math.max(0.55, Math.min(0.85, db.wallpaper.dimOpacity ?? 0.70)),
                    },
                  ]}
                  pointerEvents="none"
                />
              </>
            ) : null}
            {renderContent()}
            <OlympicSplashOverlay ready={isLoaded} />
          </View>
        </MobileViewportShell>
      </ErrorBoundary>
    </View>
  );
}
