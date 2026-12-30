import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { NotificationScheduleOptions } from './notificationService';

export type { NotificationScheduleOptions };

const REMINDER_TAG = 'omega-workout-reminder';
const SLEEP_REMINDER_TAG = 'omega-sleep-checkin';
const NUTRITION_REMINDER_TAG = 'omega-nutrition-evening';
const WEEKLY_REMINDER_TAG = 'omega-weekly-checkin';
const REST_TIMER_TAG = 'omega-rest-timer';

// Legacy tags cleaned up automatically during sync
const LEGACY_MANAGED_TAGS = new Set([
  'iron-forge-workout-reminder',
  'iron-forge-sleep-checkin',
  'iron-forge-nutrition-evening',
  REMINDER_TAG,
  SLEEP_REMINDER_TAG,
  NUTRITION_REMINDER_TAG,
  WEEKLY_REMINDER_TAG,
]);

const REST_TIMER_LIVE_ID = 'omega-rest-timer-live';
const REST_CATEGORY_ID = 'omega-rest-timer-actions';
const SLEEP_CATEGORY_ID = 'omega-sleep-checkin-actions';
const BRAND_ACCENT = '#38BDF8';

let liveTickInterval: ReturnType<typeof setInterval> | null = null;
let categoriesRegistered = false;

Notifications.setNotificationHandler({
  handleNotification: async (notification: any) => {
    const isSilentLive = notification.request.content.data?.silentLive === true;
    return {
      shouldShowAlert: !isSilentLive,
      shouldPlaySound: !isSilentLive,
      shouldSetBadge: false,
    };
  },
});

function formatDurationRu(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function formatFinishClock(targetEndMs: number): string {
  const target = new Date(targetEndMs);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

async function ensureNotificationCategories(): Promise<void> {
  if (categoriesRegistered || Platform.OS === 'web') return;
  try {
    await Notifications.setNotificationCategoryAsync(REST_CATEGORY_ID, [
      {
        identifier: 'REST_PLUS_15',
        buttonTitle: '+15 с',
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'REST_START_NEXT',
        buttonTitle: 'К подходу',
        options: { opensAppToForeground: true },
      },
    ]);
    await Notifications.setNotificationCategoryAsync(SLEEP_CATEGORY_ID, [
      {
        identifier: 'SLEEP_6H',
        buttonTitle: '6 ч',
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'SLEEP_75H',
        buttonTitle: '7.5 ч',
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'SLEEP_85H',
        buttonTitle: '8.5 ч',
        options: { opensAppToForeground: false },
      },
    ]);
    categoriesRegistered = true;
  } catch {}
}

function clearLiveTicker(): void {
  if (liveTickInterval) {
    clearInterval(liveTickInterval);
    liveTickInterval = null;
  }
}

export function subscribeRestTimerNotificationActions(callbacks: {
  onAdd15: () => void;
  onStartNext: () => void;
}): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const sub = Notifications.addNotificationResponseReceivedListener((response: any) => {
      const actionId = response?.actionIdentifier;
      const kind = response?.notification?.request?.content?.data?.kind;
      if (kind !== REST_TIMER_TAG && kind !== 'iron-forge-rest-timer') return;
      if (actionId === 'REST_PLUS_15') callbacks.onAdd15();
      else if (actionId === 'REST_START_NEXT') callbacks.onStartNext();
    });
    return () => {
      try {
        sub.remove();
      } catch {}
    };
  } catch {
    return () => {};
  }
}

export function subscribeSleepNotificationActions(onLogSleepHours: (hours: number) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const sub = Notifications.addNotificationResponseReceivedListener((response: any) => {
      const actionId = response?.actionIdentifier;
      const kind = response?.notification?.request?.content?.data?.kind;
      if (kind !== SLEEP_REMINDER_TAG && kind !== 'iron-forge-sleep-checkin') return;
      if (actionId === 'SLEEP_6H') onLogSleepHours(6);
      else if (actionId === 'SLEEP_75H') onLogSleepHours(7.5);
      else if (actionId === 'SLEEP_85H') onLogSleepHours(8.5);
    });
    return () => {
      try {
        sub.remove();
      } catch {}
    };
  } catch {
    return () => {};
  }
}

/**
 * KALOS flagship notification suite (zero spam, crisp copy, Honor MagicOS safe):
 * 1. Workout days (Mon / Wed / Fri at 10:00) — subtle default alert
 * 2. Silent morning 1-tap Sleep Check-in (09:30, 6ч / 7.5ч / 8.5ч lock-screen actions)
 * 3. Silent Sunday weekly form & weight check-in (11:00)
 * 4. Optional silent evening nutrition check-in (20:30, OFF by default)
 */
export async function syncWorkoutReminders(
  enabled: boolean,
  options?: NotificationScheduleOptions
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const scheduled: any[] = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
    await Promise.all(
      scheduled
        .filter((item) => LEGACY_MANAGED_TAGS.has(item?.content?.data?.kind))
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {}))
    );

    const workoutOn = options?.workout ?? enabled;
    const sleepOn = options?.sleep ?? enabled;
    const weeklyOn = options?.weekly ?? enabled;
    const nutritionOn = options?.nutrition ?? false;

    if (!workoutOn && !sleepOn && !weeklyOn && !nutritionOn) {
      return true;
    }

    await ensureNotificationCategories();

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('workout-reminders', {
        name: 'Напоминания о тренировках',
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 120, 70, 120],
        lightColor: BRAND_ACCENT,
      }).catch(() => {});

      await Notifications.setNotificationChannelAsync('daily-silent', {
        name: 'Тихие чек-ины (сон, форма, КБЖУ)',
        importance: Notifications.AndroidImportance.LOW,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        sound: null,
        enableVibrate: false,
        lightColor: BRAND_ACCENT,
      }).catch(() => {});
    }

    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (permission.status !== 'granted') return false;

    // 1. Training days (Mon / Wed / Fri at 10:00)
    if (workoutOn) {
      const days = [
        { weekday: 2, short: 'Пн' },
        { weekday: 4, short: 'Ср' },
        { weekday: 6, short: 'Пт' },
      ];
      for (const item of days) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'KALOS · День тренировки',
            body: `${item.short} · План готов — проверь рабочие веса и начни с разминки.`,
            sound: true,
            color: BRAND_ACCENT,
            data: { kind: REMINDER_TAG, weekday: item.weekday },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: item.weekday,
            hour: 10,
            minute: 0,
            channelId: 'workout-reminders',
          } as any,
        }).catch(() => {});
      }
    }

    // 2. Daily silent morning 1-tap Sleep check-in (09:30)
    if (sleepOn) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'KALOS · Восстановление',
          body: 'Сколько спал? Отметь в одно касание для расчёта готовности ЦНС.',
          sound: false,
          color: BRAND_ACCENT,
          categoryIdentifier: SLEEP_CATEGORY_ID,
          data: { kind: SLEEP_REMINDER_TAG },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 9,
          minute: 30,
          channelId: 'daily-silent',
        } as any,
      }).catch(() => {});
    }

    // 3. Weekly silent Sunday form & weight check-in (11:00)
    if (weeklyOn) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'KALOS · Итоги недели',
          body: 'Замер веса и фото формы на холодную — 1 минута для тренда прогресса.',
          sound: false,
          color: BRAND_ACCENT,
          data: { kind: WEEKLY_REMINDER_TAG, weekday: 1 },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1,
          hour: 11,
          minute: 0,
          channelId: 'daily-silent',
        } as any,
      }).catch(() => {});
    }

    // 4. Optional silent evening nutrition wrap-up (20:30, OFF by default)
    if (nutritionOn) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'KALOS · Баланс дня',
          body: 'Закрой норму белка и калорий в дневнике до сна.',
          sound: false,
          color: BRAND_ACCENT,
          data: { kind: NUTRITION_REMINDER_TAG },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 20,
          minute: 30,
          channelId: 'daily-silent',
        } as any,
      }).catch(() => {});
    }

    return true;
  } catch (error) {
    console.warn('Notification sync failed:', error);
    return false;
  }
}

export async function cancelRestTimerNotification(): Promise<void> {
  clearLiveTicker();
  if (Platform.OS === 'web') return;
  try {
    const scheduled: any[] = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
    await Promise.all(
      scheduled
        .filter((item) => {
          const k = item?.content?.data?.kind;
          return k === REST_TIMER_TAG || k === 'iron-forge-rest-timer';
        })
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {}))
    );
    if (typeof Notifications.dismissNotificationAsync === 'function') {
      await Notifications.dismissNotificationAsync(REST_TIMER_LIVE_ID).catch(() => {});
      await Notifications.dismissNotificationAsync('iron-forge-rest-timer-live').catch(() => {});
    }
    if (typeof Notifications.getPresentedNotificationsAsync === 'function') {
      const presented: any[] = await Notifications.getPresentedNotificationsAsync().catch(() => []);
      await Promise.all(
        presented
          .filter((item) => {
            const k = item?.request?.content?.data?.kind;
            return k === REST_TIMER_TAG || k === 'iron-forge-rest-timer';
          })
          .map((item) => Notifications.dismissNotificationAsync(item.request.identifier).catch(() => {}))
      );
    }
  } catch {}
}

async function postLiveLockscreenCard(remainingSec: number, targetEndMs: number, label?: string): Promise<void> {
  if (remainingSec <= 0) {
    if (typeof Notifications.dismissNotificationAsync === 'function') {
      await Notifications.dismissNotificationAsync(REST_TIMER_LIVE_ID).catch(() => {});
    }
    return;
  }
  const durLabel = formatDurationRu(remainingSec);
  const finishClock = formatFinishClock(targetEndMs);
  const body = label ? `${label} · до ${finishClock}` : `До ${finishClock}`;

  await Notifications.scheduleNotificationAsync({
    identifier: REST_TIMER_LIVE_ID,
    content: {
      title: `Отдых · ${durLabel}`,
      body,
      sound: false,
      sticky: true,
      autoDismiss: false,
      color: BRAND_ACCENT,
      categoryIdentifier: REST_CATEGORY_ID,
      priority: Notifications.AndroidNotificationPriority.LOW,
      data: { kind: REST_TIMER_TAG, silentLive: true },
    } as any,
    trigger:
      Platform.OS === 'android'
        ? ({ channelId: 'rest-timer-live' } as any)
        : null,
  }).catch(() => {});
}

export async function scheduleRestTimerNotification(seconds: number, label?: string): Promise<void> {
  if (Platform.OS === 'web' || !Number.isFinite(seconds) || seconds < 2) return;
  try {
    await cancelRestTimerNotification();
    await ensureNotificationCategories();

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('rest-timer-live', {
        name: 'Живой таймер отдыха',
        importance: Notifications.AndroidImportance.LOW,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        sound: null,
        vibrationPattern: [0],
        enableVibrate: false,
        lightColor: BRAND_ACCENT,
      }).catch(() => {});

      await Notifications.setNotificationChannelAsync('rest-timer', {
        name: 'Сигнал окончания отдыха',
        importance: Notifications.AndroidImportance.HIGH,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        sound: 'default',
        enableVibrate: true,
        vibrationPattern: [0, 180, 90, 180],
        lightColor: BRAND_ACCENT,
      }).catch(() => {});
    }

    let perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') {
      perm = await Notifications.requestPermissionsAsync();
    }
    if (perm.status !== 'granted') return;

    const cleanSec = Math.max(2, Math.round(seconds));
    const targetEndMs = Date.now() + cleanSec * 1000;

    await postLiveLockscreenCard(cleanSec, targetEndMs, label);

    liveTickInterval = setInterval(() => {
      const rem = Math.max(0, Math.ceil((targetEndMs - Date.now()) / 1000));
      if (rem <= 0) {
        clearLiveTicker();
        if (typeof Notifications.dismissNotificationAsync === 'function') {
          void Notifications.dismissNotificationAsync(REST_TIMER_LIVE_ID).catch(() => {});
        }
        return;
      }
      void postLiveLockscreenCard(rem, targetEndMs, label).catch(() => {});
    }, 5000);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'KALOS · К подходу',
        body: label ? `${label} · отдых завершён` : 'Отдых завершён — следующий рабочий подход.',
        sound: true,
        color: BRAND_ACCENT,
        categoryIdentifier: REST_CATEGORY_ID,
        data: { kind: REST_TIMER_TAG },
      } as any,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: cleanSec,
        channelId: 'rest-timer',
      } as any,
    }).catch(() => {});
  } catch {}
}
