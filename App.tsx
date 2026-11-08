import React, { useEffect, useState, useRef } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  Animated,
} from 'react-native';
import {
  AppDatabase,
  GoogleAccountSession,
  ProgramTemplate,
  UserProfile,
  WorkoutDayTemplate,
  WorkoutSessionLog,
  ActiveWorkoutDraft,
} from './src/types';
import { INITIAL_DB, loadDatabase, saveDatabase } from './src/storage/storageService';
import { COLORS } from './src/constants/theme';
import { playUiFeedbackSound } from './src/utils/calculations';
import { MobileViewportShell } from './src/components/MobileViewportShell';
import { AuthScreen } from './src/screens/AuthScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { WorkoutsScreen } from './src/screens/WorkoutsScreen';
import { ActiveWorkoutScreen } from './src/screens/ActiveWorkoutScreen';
import { ProfilesScreen } from './src/screens/ProfilesScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { NutritionScreen } from './src/screens/NutritionScreen';
import { HeaderProfileBar } from './src/components/HeaderProfileBar';
import { syncWorkoutReminders } from './src/storage/notificationService';
import { Dumbbell, BarChart3, Users, PlayCircle, X, Utensils } from 'lucide-react-native';

type TabType = 'workouts' | 'nutrition' | 'analytics' | 'profiles';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(INITIAL_DB);
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentTab, setCurrentTab] = useState<TabType>('workouts');
  const [creatingNewProfile, setCreatingNewProfile] = useState(false);

  const [activeWorkout, setActiveWorkout] = useState<{
    program: ProgramTemplate;
    day: WorkoutDayTemplate;
    resumeDraft?: ActiveWorkoutDraft | null;
  } | null>(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const touchX = useRef(new Animated.Value(-100)).current;
  const touchY = useRef(new Animated.Value(-100)).current;
  const touchOpacity = useRef(new Animated.Value(0)).current;
  const touchScale = useRef(new Animated.Value(0.65)).current;
  const reminderEnabled = db.activeProfileId
    ? (db.profiles.find((profile) => profile.id === db.activeProfileId)?.preferences?.workoutRemindersEnabled ?? true)
    : false;

  useEffect(() => {
    loadDatabase().then((loaded) => {
      setDb(loaded);
      setIsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    // The app works offline; native local notifications are scheduled only on Android/iOS.
    void syncWorkoutReminders(reminderEnabled);
  }, [isLoaded, db.activeProfileId, reminderEnabled]);

  const switchTabAnimated = (tab: TabType) => {
    if (tab === currentTab) return;
    playUiFeedbackSound('tap');
    fadeAnim.setValue(0.35);
    setCurrentTab(tab);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  const persistDb = (nextDb: AppDatabase) => {
    setDb(nextDb);
    saveDatabase(nextDb);
  };

  const renderContent = () => {
    if (!isLoaded) {
      return (
        <SafeAreaView style={styles.loadingScreen}>
          <ActivityIndicator size="large" color={COLORS.neon} />
          <Text style={styles.loadingText}>Инициализация МОЙЯ...</Text>
        </SafeAreaView>
      );
    }

    if (!db.googleAccount) {
      return (
        <SafeAreaView style={styles.root}>
          <StatusBar barStyle="light-content" backgroundColor={COLORS.bgDeep} />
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
          <StatusBar barStyle="light-content" backgroundColor={COLORS.bgDeep} />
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
      return (
        <SafeAreaView style={styles.root}>
          <StatusBar barStyle="light-content" backgroundColor={COLORS.bgDeep} />
          <ActiveWorkoutScreen
            program={activeWorkout.program}
            day={activeWorkout.day}
            profile={activeProfile}
            pastSessions={db.sessions}
            initialDraft={activeWorkout.resumeDraft}
            onSaveDraft={(draft) => {
              persistDb({ ...db, activeDraft: draft });
            }}
            onUpdateProfile={(updatedProf) => {
              const nextProfiles = db.profiles.map((p) =>
                p.id === updatedProf.id ? updatedProf : p
              );
              persistDb({ ...db, profiles: nextProfiles });
            }}
            onFinishSession={(sessionLog: WorkoutSessionLog) => {
              persistDb({
                ...db,
                sessions: [sessionLog, ...db.sessions],
                activeDraft: null,
              });
              setActiveWorkout(null);
              switchTabAnimated('analytics');
            }}
            onCancelSession={() => {
              persistDb({ ...db, activeDraft: null });
              setActiveWorkout(null);
            }}
          />
        </SafeAreaView>
      );
    }

    const hasDraftForProfile =
      db.activeDraft && db.activeDraft.profileId === activeProfile.id;

    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.bgDeep} />

        <HeaderProfileBar
          activeProfile={activeProfile}
          profilesCount={db.profiles.length}
          googleAccount={db.googleAccount}
          onOpenProfilesModal={() => switchTabAnimated('profiles')}
        />

        {hasDraftForProfile && db.activeDraft && (
          <View style={styles.recoveryBanner}>
            <TouchableOpacity
              style={styles.recoveryMain}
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
              <PlayCircle size={16} color="#050A14" />
              <View style={{ flex: 1 }}>
                <Text style={styles.recoveryTitle}>
                  ПРОДОЛЖИТЬ СЕССИЮ: {db.activeDraft.dayTitle}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.recoveryClose}
              onPress={() => persistDb({ ...db, activeDraft: null })}
            >
              <X size={14} color="#050A14" />
            </TouchableOpacity>
          </View>
        )}

        <Animated.View style={[styles.mainBody, { opacity: fadeAnim }]}>
          {currentTab === 'workouts' && (
            <WorkoutsScreen
              programs={db.programs}
              activeProfileId={activeProfile.id}
              sessions={db.sessions}
              cardioEnabled={activeProfile.cardioEnabled !== false}
              onStartWorkout={(program, day) =>
                setActiveWorkout({ program, day, resumeDraft: null })
              }
              onUpdatePrograms={(programs) => persistDb({ ...db, programs })}
            />
          )}

          {currentTab === 'nutrition' && (
            <NutritionScreen
              activeProfile={activeProfile}
              activeProgram={db.programs[0]}
              onUpdateProfile={(updated) => {
                const next = db.profiles.map((profile) => profile.id === updated.id ? updated : profile);
                persistDb({ ...db, profiles: next });
              }}
            />
          )}

          {currentTab === 'analytics' && (
            <AnalyticsScreen
              activeProfile={activeProfile}
              programs={db.programs}
              sessions={db.sessions}
              onDeleteSession={(sessionId) => persistDb({ ...db, sessions: db.sessions.filter((session) => session.id !== sessionId) })}
            />
          )}

          {currentTab === 'profiles' && (
            <ProfilesScreen
              db={db}
              profiles={db.profiles}
              activeProfileId={activeProfile.id}
              activeProgram={db.programs[0]}
              googleAccount={db.googleAccount}
              onSelectProfile={(id) =>
                persistDb({ ...db, activeProfileId: id })
              }
              onCreateNewProfile={() => setCreatingNewProfile(true)}
              onUpdateProfile={(updated) => {
                const next = db.profiles.map((p) =>
                  p.id === updated.id ? updated : p
                );
                persistDb({ ...db, profiles: next });
              }}
              onDeleteProfile={(id) => {
                const remaining = db.profiles.filter((p) => p.id !== id);
                persistDb({
                  ...db,
                  profiles: remaining,
                  activeProfileId: remaining[0]?.id || null,
                });
              }}
              onImportDatabase={(importedDb) => persistDb(importedDb)}
              onSignOutGoogle={() =>
                persistDb({ ...db, googleAccount: null })
              }
            />
          )}
        </Animated.View>

        <View style={styles.bottomTabBar}>
          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => switchTabAnimated('workouts')}
          >
            <Dumbbell
              size={18}
              color={currentTab === 'workouts' ? COLORS.neon : COLORS.textMuted}
            />
            <Text
              style={[
                styles.tabLabel,
                currentTab === 'workouts' && { color: COLORS.neon },
              ]}
            >
              Программы
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => switchTabAnimated('nutrition')}
          >
            <Utensils
              size={17}
              color={currentTab === 'nutrition' ? COLORS.neon : COLORS.textMuted}
            />
            <Text
              style={[
                styles.tabLabel,
                currentTab === 'nutrition' && { color: COLORS.neon },
              ]}
            >
              Питание
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => switchTabAnimated('analytics')}
          >
            <BarChart3
              size={18}
              color={
                currentTab === 'analytics' ? COLORS.neon : COLORS.textMuted
              }
            />
            <Text
              style={[
                styles.tabLabel,
                currentTab === 'analytics' && { color: COLORS.neon },
              ]}
            >
              Прогрессия
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => switchTabAnimated('profiles')}
          >
            <Users
              size={18}
              color={currentTab === 'profiles' ? COLORS.neon : COLORS.textMuted}
            />
            <Text
              style={[
                styles.tabLabel,
                currentTab === 'profiles' && { color: COLORS.neon },
              ]}
            >
              Профиль ({db.profiles.length})
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  };

  const updateTouchPoint = (event: any) => {
    const x = Number(event?.nativeEvent?.pageX ?? -100);
    const y = Number(event?.nativeEvent?.pageY ?? -100);
    // Coordinates are assigned directly, without timing interpolation, to avoid finger lag.
    touchX.setValue(x - 17);
    touchY.setValue(y - 17);
  };

  const handleTouchStart = (event: any) => {
    updateTouchPoint(event);
    touchOpacity.setValue(0.72);
    touchScale.setValue(0.55);
    Animated.spring(touchScale, { toValue: 1, speed: 30, bounciness: 3, useNativeDriver: true }).start();
  };

  const handleTouchEnd = () => {
    Animated.timing(touchOpacity, { toValue: 0, duration: 220, useNativeDriver: true }).start();
    Animated.timing(touchScale, { toValue: 1.12, duration: 220, useNativeDriver: true }).start();
  };

  return (
    <View
      style={{ flex: 1, backgroundColor: COLORS.bgDeep }}
      onTouchStart={handleTouchStart}
      onTouchMove={updateTouchPoint}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <MobileViewportShell>{renderContent()}</MobileViewportShell>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.touchRipple,
          {
            opacity: touchOpacity,
            transform: [
              { translateX: touchX },
              { translateY: touchY },
              { scale: touchScale },
            ],
          },
        ]}
      >
        <View style={styles.touchRippleCore} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  touchRipple: { position: 'absolute', left: 0, top: 0, width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)', backgroundColor: 'rgba(255,255,255,0.08)', shadowColor: '#FFFFFF', shadowOpacity: 0.45, shadowRadius: 9, elevation: 4, alignItems: 'center', justifyContent: 'center' },
  touchRippleCore: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.92)' },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  recoveryBanner: {
    backgroundColor: COLORS.neon,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recoveryMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  recoveryTitle: {
    color: '#050A14',
    fontSize: 10,
    fontWeight: '900',
  },
  recoveryClose: {
    padding: 3,
  },
  mainBody: {
    flex: 1,
  },
  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgCard,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    height: 60,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 2,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    color: COLORS.textMuted,
    fontSize: 8,
    fontWeight: '800',
  },
});
