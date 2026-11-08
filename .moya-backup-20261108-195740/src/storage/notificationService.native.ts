import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const REMINDER_TAG = 'iron-forge-workout-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Schedules two local reminders (09:00 and 17:00) on Mon/Wed/Fri. */
export async function syncWorkoutReminders(enabled: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const scheduled: any[] = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((item) => item.content.data?.kind === REMINDER_TAG)
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier))
    );
    if (!enabled) return true;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('workout-reminders', {
        name: 'Напоминания о тренировках',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 180, 100, 180],
        lightColor: '#38BDF8',
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (permission.status !== 'granted') return false;

    // Expo weekday numbering: 1=Sunday, 2=Monday, 4=Wednesday, 6=Friday.
    const days = [
      { weekday: 2, day: 'Понедельник' },
      { weekday: 4, day: 'Среда' },
      { weekday: 6, day: 'Пятница' },
    ];
    for (const item of days) {
      for (const reminder of [{ hour: 9, minute: 0 }, { hour: 17, minute: 0 }]) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: reminder.hour === 9 ? 'Сегодня тренировка' : 'Напоминание о тренировке',
            body: reminder.hour === 9
              ? `${item.day}: проверь план, выспись и подготовься к занятию.`
              : `${item.day}: не забудь запланированную тренировку. Начни с разминки.` ,
            sound: true,
            data: { kind: REMINDER_TAG, weekday: item.weekday, hour: reminder.hour },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: item.weekday,
            hour: reminder.hour,
            minute: reminder.minute,
            channelId: 'workout-reminders',
          } as any,
        });
      }
    }
    return true;
  } catch (error) {
    console.warn('Workout reminder scheduling failed:', error);
    return false;
  }
}
