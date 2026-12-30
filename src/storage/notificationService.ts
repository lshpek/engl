export interface NotificationScheduleOptions {
  workout?: boolean;
  sleep?: boolean;
  nutrition?: boolean;
  weekly?: boolean;
}

export async function syncWorkoutReminders(
  _enabled: boolean,
  _options?: NotificationScheduleOptions
): Promise<boolean> {
  return false;
}

export async function scheduleRestTimerNotification(_seconds: number, _label?: string): Promise<void> {}

export async function cancelRestTimerNotification(): Promise<void> {}

export function subscribeRestTimerNotificationActions(_callbacks: {
  onAdd15: () => void;
  onStartNext: () => void;
}): () => void {
  return () => {};
}

export function subscribeSleepNotificationActions(_onLogSleepHours: (hours: number) => void): () => void {
  return () => {};
}
