// Dial geometry constants & formatting helpers for RestTimerOverlay
// Pro iOS Clock Timer dial geometry (crisp thin ring + 4 cardinal precision markers)
export const VB = 264;
export const C = VB / 2;
export const RING_R = 118;
export const RING_CIRC = 2 * Math.PI * RING_R;
export const INNER_HAIRLINE_R = 104;

export const DIAL_TICKS = Array.from({ length: 60 }, (_, idx) => {
  const deg = idx * 6;
  const rad = ((deg - 90) * Math.PI) / 180;
  const isCardinal = idx % 15 === 0;
  const isMajor = idx % 5 === 0;
  const len = isCardinal ? 7.5 : isMajor ? 5 : 2.6;
  return {
    key: idx,
    isCardinal,
    isMajor,
    x1: C + Math.cos(rad) * (INNER_HAIRLINE_R - len),
    y1: C + Math.sin(rad) * (INNER_HAIRLINE_R - len),
    x2: C + Math.cos(rad) * INNER_HAIRLINE_R,
    y2: C + Math.sin(rad) * INNER_HAIRLINE_R,
  };
});

export const MINI_VB = 48;
export const MINI_C = MINI_VB / 2;
export const MINI_R = 20;
export const MINI_CIRC = 2 * Math.PI * MINI_R;

export function parseNextSetLabel(raw?: string): { title: string; meta: string } | null {
  if (!raw) return null;
  const parts = raw.split('·').map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) return { title: raw.trim(), meta: '' };
  return {
    title: parts[0],
    meta: parts.slice(1).join(' · '),
  };
}

export function formatFinishClock(remainingSeconds: number, targetEndMs?: number): string {
  const endMs = targetEndMs && targetEndMs > 0
    ? targetEndMs
    : Date.now() + Math.max(0, remainingSeconds) * 1000;
  const end = new Date(endMs);
  const hh = String(end.getHours()).padStart(2, '0');
  const mm = String(end.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

