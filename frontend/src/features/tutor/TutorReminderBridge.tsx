import { BellRing, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { tutorApi } from "../../shared/api/tutor";
import type { TutorReminder } from "../../shared/types/tutor";

function chime() {
  try {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const now = ctx.currentTime;
    for (const offset of [0, 0.22]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = offset === 0 ? 880 : 1040;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.16, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    }
    window.setTimeout(() => void ctx.close().catch(() => undefined), 800);
  } catch {
    // Sound is optional; the toast still appears.
  }
}

export function TutorReminderBridge() {
  const [toast, setToast] = useState<string | null>(null);
  const firedRef = useRef<Set<string>>(new Set());
  const hideTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setToast(null), 15000);
  }, []);

  const check = useCallback(async () => {
    try {
      const { reminders } = await tutorApi.listReminders();
      const now = Date.now();
      for (const reminder of reminders) {
        if (!reminder.active) continue;
        const due = new Date(reminder.remind_at).getTime();
        if (Number.isNaN(due) || due > now) continue;
        const last = reminder.last_notified_at ? new Date(reminder.last_notified_at).getTime() : 0;
        const key = `${reminder.id}:${due}`;
        if (last >= due || firedRef.current.has(key)) continue;
        firedRef.current.add(key);
        chime();
        showToast(reminder.text);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification("ИИ-учитель · напоминание", { body: reminder.text, tag: `tutor-reminder-${key}`, icon: "/icon-192.png" });
          } catch {
            // fallback toast already shown
          }
        }
        try {
          await tutorApi.patchReminder(reminder.id, { notified: true });
        } catch {
          firedRef.current.delete(key);
        }
      }
    } catch {
      // offline or backend restarting — try again on next tick
    }
  }, [showToast]);

  useEffect(() => {
    void check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [check]);

  if (!toast) return null;
  return (
    <div className="fixed left-1/2 top-4 z-[90] w-[calc(100%-24px)] max-w-[390px] -translate-x-1/2" role="status" aria-live="polite">
      <div className="fade-in flex items-center gap-3 rounded-[18px] border border-brand-soft/30 bg-[#0f1d17]/95 px-3.5 py-3 text-ink-primary shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-brand-soft/15 text-brand-soft">
          <BellRing className="h-4 w-4" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-brand-soft">Напоминание</div>
          <div className="mt-0.5 text-[12.5px] font-medium leading-snug">{toast}</div>
        </div>
        <button type="button" onClick={() => setToast(null)} aria-label="Скрыть напоминание" className="tap-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export type { TutorReminder };
