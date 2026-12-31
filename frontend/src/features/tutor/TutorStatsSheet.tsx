import { BarChart3, BookOpenText, Check, Flame, Loader2, MessageCircle, Timer, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { tutorApi } from "../../shared/api/tutor";
import { notebookApi } from "../../shared/api/notebook";
import type { TutorAnalytics, TutorAnalyticsDay } from "../../shared/types/tutor";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface TutorStatsSheetProps {
  onClose: () => void;
  onOpenNotes: () => void;
}

function dayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value.slice(5);
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

function weekday(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ru-RU", { weekday: "short" });
}

function DayRow({ day }: { day: TutorAnalyticsDay }) {
  return (
    <div className="flex items-center gap-3 border-b border-white/[0.05] py-2.5 last:border-0">
      <div className="w-[44px] shrink-0">
        <div className="text-[11px] font-medium text-ink-primary">{dayLabel(day.date)}</div>
        <div className="text-[9px] uppercase text-ink-tertiary">{weekday(day.date)}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-ink-secondary">
        <span><b className="font-semibold text-ink-primary">{day.reviews}</b> повтор.</span>
        {day.accuracy > 0 && <span className="text-brand-soft">{Math.round(day.accuracy)}% верно</span>}
        {day.chat_messages > 0 && <span>{day.chat_messages} сообщ.</span>}
        {day.notes > 0 && <span>{day.notes} замет.</span>}
      </div>
      <div className="shrink-0 text-right">
        <div className="tabular-nums text-[12px] font-semibold text-ink-primary">{day.minutes.toFixed(day.minutes % 1 === 0 ? 0 : 1)} мин</div>
        <div className="mt-0.5 flex justify-end gap-1">
          {day.input_done && <span className="h-1.5 w-1.5 rounded-full bg-brand-soft" title="Чтение и аудирование" />}
          {day.shadowing_done && <span className="h-1.5 w-1.5 rounded-full bg-[#E5CFA3]" title="Shadowing" />}
          {day.sparring_done && <span className="h-1.5 w-1.5 rounded-full bg-brand-success" title="Разговор" />}
        </div>
      </div>
    </div>
  );
}

export function TutorStatsSheet({ onClose, onOpenNotes }: TutorStatsSheetProps) {
  const [data, setData] = useState<TutorAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await tutorApi.analytics(14));
    } catch {
      setError("Не удалось загрузить статистику. Попробуй ещё раз.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveNote = async () => {
    if (!data || !note.trim() || savingNote) return;
    setSavingNote(true);
    setNotice(null);
    try {
      await notebookApi.createNote({ title: `Итог дня · ${dayLabel(data.today.date)}`, body: note.trim() });
      setNote("");
      setNotice("Заметка сохранена. Она появилась в блокноте и в статистике дня.");
      await load();
    } catch {
      setError("Не удалось сохранить заметку.");
    } finally {
      setSavingNote(false);
    }
  };

  const maxMinutes = Math.max(1, ...(data?.days.map((day) => day.minutes) ?? [0]));
  const recentDays = data ? [...data.days].reverse().slice(0, 7) : [];

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" aria-label="Аналитика обучения" onClick={onClose} className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-md sm:items-center sm:p-4">
        <div onClick={(event) => event.stopPropagation()} className="sheet-up surface-l1 flex max-h-[92dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[26px]">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.06] px-5 pb-3 pt-4">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-brand-soft">Твой прогресс</p>
              <h3 className="mt-1 font-display text-[26px] leading-none text-ink-primary">Аналитика по дням</h3>
            </div>
            <button type="button" onClick={onClose} aria-label="Закрыть аналитику" className="tap-press -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </header>

          <div className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
            {loading && !data && (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Считаем дни…</div>
            )}
            {error && (
              <div className="rounded-[14px] border border-brand-danger/20 bg-brand-danger/10 px-3 py-2 text-[11px] text-brand-danger" role="alert">{error}</div>
            )}
            {data && (
              <>
                <section className="rounded-[20px] border border-brand-soft/20 bg-gradient-to-br from-brand-soft/[0.13] to-white/[0.02] p-4">
                  <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-brand-soft"><BarChart3 className="h-3.5 w-3.5" strokeWidth={1.8} /> Сводка для тренера</div>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-ink-primary">{data.summary_ru}</p>
                  <p className="mt-2 text-[10px] leading-relaxed text-ink-tertiary">Эти же цифры ИИ учитывает в каждом ответе. Время — по замерам повторений, плана и сообщений.</p>
                </section>

                <section className="grid grid-cols-4 gap-1.5">
                  {[
                    { icon: Flame, label: "Повторений", value: String(data.today.reviews), tint: "text-brand-soft" },
                    { icon: Check, label: "Точность", value: data.today.reviews > 0 ? `${Math.round(data.today.accuracy)}%` : "—", tint: "text-brand-success" },
                    { icon: Timer, label: "Минут", value: data.today.minutes.toFixed(data.today.minutes % 1 === 0 ? 0 : 1), tint: "text-[#E5CFA3]" },
                    { icon: MessageCircle, label: "Диалог", value: String(data.today.chat_messages), tint: "text-brand-soft" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-[16px] border border-white/[0.06] bg-white/[0.025] px-2 py-3 text-center">
                      <item.icon className={`mx-auto h-4 w-4 ${item.tint}`} strokeWidth={1.75} />
                      <div className="tabular-nums mt-1.5 text-[17px] font-semibold leading-none text-ink-primary">{item.value}</div>
                      <div className="mt-1 text-[9px] text-ink-tertiary">{item.label}</div>
                    </div>
                  ))}
                </section>

                <section className="rounded-[20px] border border-white/[0.06] bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[12px] font-semibold text-ink-primary">Последние 14 дней</h4>
                    <span className="font-mono text-[9px] text-ink-tertiary">минуты · {data.totals.active_days} активных</span>
                  </div>
                  <div className="mt-4 flex h-[88px] items-end gap-1">
                    {data.days.map((day) => (
                      <div key={day.date} className="group relative flex h-full flex-1 items-end" title={`${dayLabel(day.date)}: ${day.minutes.toFixed(1)} мин, ${day.reviews} повторений`}>
                        <div
                          className={`w-full rounded-t-[6px] transition-colors ${day.date === data.today.date ? "bg-brand-soft" : day.minutes > 0 ? "bg-brand-soft/35 group-hover:bg-brand-soft/60" : "bg-white/[0.06]"}`}
                          style={{ height: `${Math.max(6, Math.round((day.minutes / maxMinutes) * 100))}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-[9px] text-ink-tertiary">
                    <span>{data.days[0] ? dayLabel(data.days[0].date) : ""}</span>
                    <span>сегодня</span>
                  </div>
                </section>

                <section className="rounded-[20px] border border-white/[0.06] bg-white/[0.02] px-3.5 py-1.5">
                  <div className="flex items-center justify-between pb-1 pt-2">
                    <h4 className="text-[12px] font-semibold text-ink-primary">По дням</h4>
                    <span className="font-mono text-[9px] text-ink-tertiary">{data.totals.minutes.toFixed(1)} мин за 14 дней</span>
                  </div>
                  {recentDays.map((day) => <DayRow key={day.date} day={day} />)}
                </section>

                <section className="rounded-[20px] border border-white/[0.06] bg-white/[0.02] p-4">
                  <h4 className="text-[12px] font-semibold text-ink-primary">Заметка к дню</h4>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-ink-tertiary">Что сегодня получилось, что было трудно — сохрани в блокнот, и тренер сможет это учесть.</p>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    placeholder="Например: сегодня наконец понял разницу между since и for…"
                    className="surface-well mt-2.5 w-full resize-none rounded-[14px] p-3 text-xs leading-relaxed text-ink-primary placeholder:text-ink-tertiary"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <button type="button" onClick={onOpenNotes} className="btn-secondary inline-flex h-10 items-center gap-1.5 rounded-[13px] px-3 text-[11px] font-medium">
                      <BookOpenText className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Блокнот
                    </button>
                    <button type="button" onClick={() => void saveNote()} disabled={!note.trim() || savingNote} className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-[13px] px-4 text-[11px] font-semibold disabled:opacity-50">
                      {savingNote ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Сохранить заметку
                    </button>
                  </div>
                  {notice && <p className="mt-2 text-[11px] leading-relaxed text-brand-soft" role="status">{notice}</p>}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
