export function localIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMondayIso(date: Date = new Date()): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offset);
  return localIsoDate(monday);
}

export function isInCurrentCalendarWeek(isoDate: string, now: Date = new Date()): boolean {
  const monday = getMondayIso(now);
  return isoDate >= monday && isoDate <= localIsoDate(now);
}
