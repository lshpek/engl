// Web fallback. Metro selects notificationService.native.ts for Android/iOS builds.
export async function syncWorkoutReminders(_enabled: boolean): Promise<boolean> {
  return false;
}
