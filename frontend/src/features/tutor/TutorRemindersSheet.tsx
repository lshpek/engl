import { BellRing, CalendarClock, Check, Loader2, Plus, Repeat2, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { tutorApi } from "../../shared/api/tutor";
import type { TutorReminder } from "../../shared/types/tutor";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface TutorRemindersSheetProps {
  onClose: () => void;
}

function localInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatRemind(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const day = sameDay ? "Сегодня" : date.toDateString() === tomorrow.toDateString() ? "Завтра" : date.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  return `${day}, ${date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
}

export function TutorRemindersSheet({ onClose }: TutorRemindersSheetProps) {
  const [reminders, setReminders] = useState<TutorReminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [remindAt, setRemindAt] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [repeatRule, setRepeatRule] = useState<"once" | "daily">("once");
  const [creating, setCreating] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await tutorApi.listReminders();
      setReminders(res.reminders);
    } catch {
      setError("Не удалось загрузить напоминания.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const askPermission = async () => {
    if (typeof Notification === "undefined") {
      setPermission("unsupported");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        new Notification("ИИ-учитель", { body: "Уведомления включены. Я напомню, когда придёт время." });
      }
    } catch {
      setError("Браузер не дал включить уведомления. Внутри приложения напоминания всё равно появятся.");
    }
  };

  const create = async () => {
    if (!text.trim() || !remindAt || creating) return;
    setCreating(true);
    setError(null);
    try {
      const when = new Date(remindAt);
      if (Number.isNaN(when.getTime())) throw new Error("bad date");
      await tutorApi.createReminder(text.trim(), when.toISOString(), repeatRule);
      setText("");
      await load();
    } catch {
      setError("Не удалось поставить напоминание. Проверь дату и попробуй снова.");
    } finally {
      setCreating(false);
    }
  };

  const toggle = async (reminder: TutorReminder) => {
    try {
      await tutorApi.patchReminder(reminder.id, { active: !reminder.active });
      await load();
    } catch {
      setError("Не удалось изменить напоминание.");
    }
  };

  const remove = async (id: number) => {
    try {
      await tutorApi.deleteReminder(id);
      setReminders((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setError("Не удалось удалить напоминание.");
    }
  };

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" aria-label="Напоминания" onClick={onClose} className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-md sm:items-center sm:p-4">
        <div onClick={(event) => event.stopPropagation()} className="sheet-up surface-l1 flex max-h-[92dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[26px]">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.06] px-5 pb-3 pt-4">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-brand-soft">Не забыть</p>
              <h3 className="mt-1 font-display text-[26px] leading-none text-ink-primary">Напоминания</h3>
            </div>
            <button type="button" onClick={onClose} aria-label="Закрыть напоминания" className="tap-press -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </header>

          <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
            <section className="rounded-[18px] border border-brand-soft/20 bg-brand-soft/[0.07] p-3.5">
              <div className="flex items-start gap-2.5">
                <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-brand-soft" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium text-ink-primary">{permission === "granted" ? "Уведомления разрешены" : permission === "unsupported" ? "Уведомления не поддерживаются" : "Включи уведомления"}</div>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-ink-secondary">Напоминание появится внутри приложения и всплывёт уведомлением, пока приложение открыто. Можно поставить разовое или ежедневное — как будильник.</p>
                </div>
                {permission !== "granted" && permission !== "unsupported" && (
                  <button type="button" onClick={() => void askPermission()} className="btn-secondary h-9 shrink-0 rounded-[12px] px-3 text-[10.5px] font-semibold">Разрешить</button>
                )}
              </div>
            </section>

            <section className="space-y-2.5 rounded-[18px] border border-white/[0.06] bg-white/[0.02] p-3.5">
              <h4 className="text-[12px] font-semibold text-ink-primary">Новое напоминание</h4>
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Например: повторить слова перед сном"
                maxLength={240}
                aria-label="Текст напоминания"
                className="surface-well h-11 w-full rounded-[13px] px-3 text-xs text-ink-primary placeholder:text-ink-tertiary"
              />
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={remindAt}
                  onChange={(event) => setRemindAt(event.target.value)}
                  aria-label="Когда напомнить"
                  className="surface-well h-11 min-w-0 flex-1 rounded-[13px] px-3 text-[11px] text-ink-primary [color-scheme:dark]"
                />
                <div className="grid shrink-0 grid-cols-2 gap-1 rounded-[13px] border border-white/[0.06] bg-white/[0.025] p-1">
                  <button type="button" onClick={() => setRepeatRule("once")} aria-pressed={repeatRule === "once"} className={`rounded-[10px] px-2.5 text-[10px] font-medium ${repeatRule === "once" ? "surface-active text-brand-soft" : "text-ink-tertiary"}`}>Раз</button>
                  <button type="button" onClick={() => setRepeatRule("daily")} aria-pressed={repeatRule === "daily"} className={`rounded-[10px] px-2.5 text-[10px] font-medium ${repeatRule === "daily" ? "surface-active text-brand-soft" : "text-ink-tertiary"}`}>День</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "через 15 мин", minutes: 15 },
                  { label: "через час", minutes: 60 },
                  { label: "вечером в 20:00", minutes: -1 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      if (preset.minutes > 0) {
                        setRemindAt(localInputValue(new Date(Date.now() + preset.minutes * 60000)));
                      } else {
                        const evening = new Date();
                        evening.setHours(20, 0, 0, 0);
                        if (evening.getTime() <= Date.now()) evening.setDate(evening.getDate() + 1);
                        setRemindAt(localInputValue(evening));
                      }
                    }}
                    className="rounded-full border border-white/[0.07] px-2.5 py-1 text-[10px] text-ink-secondary hover:border-brand-soft/25 hover:text-brand-soft"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => void create()} disabled={!text.trim() || creating} className="btn-primary flex h-11 w-full items-center justify-center gap-2 rounded-[14px] text-xs font-semibold disabled:opacity-50">
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Поставить напоминание
              </button>
            </section>

            {error && <div className="rounded-[14px] border border-brand-danger/20 bg-brand-danger/10 px-3 py-2 text-[11px] text-brand-danger" role="alert">{error}</div>}

            <section className="space-y-2">
              <h4 className="px-1 text-[12px] font-semibold text-ink-primary">Мои напоминания</h4>
              {loading && <div className="flex justify-center py-5 text-ink-tertiary"><Loader2 className="h-4 w-4 animate-spin" /></div>}
              {!loading && reminders.length === 0 && <p className="rounded-[16px] border border-white/[0.06] bg-white/[0.02] px-3 py-5 text-center text-[11px] leading-relaxed text-ink-tertiary">Пока пусто. Поставь первое напоминание — например, повторить слова через 15 минут.</p>}
              {reminders.map((reminder) => (
                <div key={reminder.id} className={`flex items-start gap-2.5 rounded-[16px] border p-3 ${reminder.active ? "border-white/[0.07] bg-white/[0.03]" : "border-white/[0.04] bg-white/[0.015] opacity-55"}`}>
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] ${reminder.repeat_rule === "daily" ? "bg-[#E5CFA3]/10 text-[#E5CFA3]" : "bg-brand-soft/10 text-brand-soft"}`}>
                    {reminder.repeat_rule === "daily" ? <Repeat2 className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium leading-snug text-ink-primary">{reminder.text}</div>
                    <div className="mt-0.5 text-[10px] text-ink-tertiary">{formatRemind(reminder.remind_at)} · {reminder.repeat_rule === "daily" ? "каждый день" : "один раз"}</div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => void toggle(reminder)} aria-label={reminder.active ? "Выключить напоминание" : "Включить напоминание"} className="tap-press flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-brand-soft">
                      {reminder.active ? <Check className="h-3.5 w-3.5" /> : <BellRing className="h-3.5 w-3.5" />}
                    </button>
                    <button type="button" onClick={() => void remove(reminder.id)} aria-label="Удалить напоминание" className="tap-press flex h-8 w-8 items-center justify-center rounded-full text-ink-tertiary hover:bg-white/[0.06] hover:text-brand-danger">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
