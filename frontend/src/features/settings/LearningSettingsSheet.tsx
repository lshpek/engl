import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { apiRequest, isQueuedResponse } from "../../shared/api/client";
import { ModalPortal } from "../../shared/ui/ModalPortal";

type CefrLevel = "A1" | "A2" | "B1" | "B2";
const CEFR_LEVELS: readonly CefrLevel[] = ["A1", "A2", "B1", "B2"];
const RETENTIONS = [0.8, 0.85, 0.9, 0.95] as const;
const QUIZ_LIMITS = [10, 15, 20, 25, 30] as const;
const QUIZ_LIMIT_KEY = "bringl_quiz_limit";
const AUTOPLAY_KEY = "bringl_fsrs_autoplay";
const BLIND_KEY = "bringl_fsrs_blind_mode";

interface ProfileSettings {
  cefr_level: CefrLevel;
  daily_new_limit: number;
  desired_retention: number;
  active_unit_slug: string;
  active_fsrs_cards: number;
  newly_activated: number;
  updated_at_utc?: string;
}

interface LearningSettingsSheetProps {
  onClose: () => void;
  onSettingsChanged: () => void;
}

function readFlag(key: string): boolean {
  return typeof window !== "undefined" && window.localStorage.getItem(key) === "true";
}

function readQuizLimit(): number {
  const stored = typeof window === "undefined" ? 20 : Number(window.localStorage.getItem(QUIZ_LIMIT_KEY));
  return (QUIZ_LIMITS as readonly number[]).includes(stored) ? stored : 20;
}

function Segmented<T extends string | number>({
  options, value, onChange, disabled, label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`tap-press h-10 rounded-[12px] border text-xs font-semibold tabular-nums transition-colors disabled:opacity-50 ${
              active
                ? "border-brand-soft/50 bg-brand-soft/15 text-brand-soft"
                : "border-white/[0.06] bg-white/[0.025] text-ink-secondary hover:bg-white/[0.055]"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Section({ title, value, hint, children }: { title: string; value?: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-[18px] border border-white/[0.06] bg-white/[0.025] p-3.5">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h4 className="text-[13px] font-semibold text-ink-primary">{title}</h4>
        {value && <span className="font-mono text-[11px] text-brand-soft">{value}</span>}
      </div>
      {children}
      {hint && <p className="mt-2 text-[11px] leading-relaxed text-ink-tertiary">{hint}</p>}
    </section>
  );
}

function ToggleRow({ title, hint, checked, onChange, disabled }: { title: string; hint: string; checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="text-xs font-medium text-ink-primary">{title}</div>
        <div className="mt-0.5 text-[11px] leading-snug text-ink-tertiary">{hint}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={onChange}
        className={`tap-press relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${
          checked ? "border-brand-soft/40 bg-brand-soft/70" : "border-white/10 bg-white/[0.06]"
        }`}
      >
        <span className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-white shadow-sm transition-all ${checked ? "left-[25px]" : "left-[3px]"}`} />
      </button>
    </div>
  );
}

export function LearningSettingsSheet({ onClose, onSettingsChanged }: LearningSettingsSheetProps) {
  const [settings, setSettings] = useState<ProfileSettings | null>(null);
  const [quizLimit, setQuizLimit] = useState<number>(readQuizLimit);
  const [autoPlay, setAutoPlay] = useState<boolean>(() => readFlag(AUTOPLAY_KEY));
  const [blindMode, setBlindMode] = useState<boolean>(() => readFlag(BLIND_KEY));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ProfileSettings>("/api/v1/settings", { skipOfflineQueue: true });
      if (!isQueuedResponse(res)) setSettings(res);
    } catch {
      setError("Не удалось загрузить настройки");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async (): Promise<void> => {
    if (!settings || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<ProfileSettings>("/api/v1/settings", {
        method: "PATCH",
        body: { cefr_level: settings.cefr_level, daily_new_limit: settings.daily_new_limit, desired_retention: settings.desired_retention },
        skipOfflineQueue: true,
      });
      if (!isQueuedResponse(res)) {
        setSettings(res);
        window.localStorage.setItem(QUIZ_LIMIT_KEY, String(quizLimit));
        window.localStorage.setItem(AUTOPLAY_KEY, String(autoPlay));
        window.localStorage.setItem(BLIND_KEY, String(blindMode));
        setNotice(res.newly_activated > 0 ? `Сохранено. В активную тему добавлено ещё ${res.newly_activated} слов.` : "Сохранено. Настройки применены.");
        onSettingsChanged();
      }
    } catch {
      setError("Не удалось сохранить настройки. Попробуй ещё раз.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" aria-label="Настройки обучения" onClick={onClose} className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-md sm:items-center sm:p-4">
        <div onClick={(event) => event.stopPropagation()} className="sheet-up surface-l1 flex max-h-[92dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[26px] sm:max-h-[88dvh]">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-5 pb-3 pt-4">
            <div>
              <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">Настройки</p>
              <h3 className="mt-1 font-display text-[24px] leading-none tracking-[-0.01em] text-ink-primary">Учёба под тебя</h3>
            </div>
            <button type="button" onClick={onClose} aria-label="Закрыть настройки" className="tap-press -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary">
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </header>

          <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
            {loading && <p className="px-1 py-6 text-center text-xs text-ink-secondary">Загружаем настройки…</p>}
            {!loading && settings && (
              <>
                <Section title="Уровень" value={settings.cefr_level} hint="Новые темы и сложность вопросов. Начатые слова продолжают повторяться.">
                  <Segmented label="Уровень" disabled={saving} value={settings.cefr_level} onChange={(cefr_level) => setSettings({ ...settings, cefr_level })} options={CEFR_LEVELS.map((level) => ({ value: level, label: level }))} />
                </Section>
                <Section title="Новых слов в день" value={`${settings.daily_new_limit} слов`} hint="5–40. Больше слов — быстрее словарь, но длиннее повторения.">
                  <input type="range" min={5} max={40} step={1} value={Math.min(40, Math.max(5, settings.daily_new_limit))} disabled={saving} onChange={(event) => setSettings({ ...settings, daily_new_limit: Number(event.target.value) })} aria-label="Новых слов в день" className="h-9 w-full cursor-pointer accent-[#86C7AE]" />
                  <div className="flex justify-between px-0.5 font-mono text-[10px] text-ink-tertiary"><span>5</span><span>20</span><span>40</span></div>
                </Section>
                <Section title="Удержание памяти" value={`${Math.round(settings.desired_retention * 100)}%`} hint="Выше — больше повторений и крепче память, ниже — меньше нагрузка.">
                  <Segmented label="Цель удержания памяти" disabled={saving} value={settings.desired_retention} onChange={(desired_retention) => setSettings({ ...settings, desired_retention })} options={RETENTIONS.map((value) => ({ value, label: `${Math.round(value * 100)}%` }))} />
                </Section>
                <Section title="Вопросов за тренировку" value={`${quizLimit}`}>
                  <Segmented label="Вопросов за умную тренировку" disabled={saving} value={quizLimit} onChange={setQuizLimit} options={QUIZ_LIMITS.map((value) => ({ value, label: String(value) }))} />
                </Section>
                <Section title="Карточки и звук">
                  <div className="divide-y divide-white/[0.06]">
                    <ToggleRow title="Звук сразу в карточках" hint="Автоматически озвучивать пример" checked={autoPlay} disabled={saving} onChange={() => setAutoPlay((value) => !value)} />
                    <ToggleRow title="С русского на английский" hint="Скрывать английскую фразу в карточках" checked={blindMode} disabled={saving} onChange={() => setBlindMode((value) => !value)} />
                  </div>
                </Section>
              </>
            )}
            {!loading && !settings && !error && <p className="text-xs text-ink-secondary">Настройки недоступны.</p>}
            {!loading && !settings && error && <p className="px-1 text-xs leading-relaxed text-brand-danger" role="alert">{error}</p>}
          </div>

          <footer className="shrink-0 space-y-2 border-t border-white/[0.06] bg-[#0b110e]/60 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
            {notice && <p className="text-[11px] leading-snug text-brand-soft" role="status">{notice}</p>}
            {error && settings && <p className="text-[11px] leading-snug text-brand-danger" role="alert">{error}</p>}
            {settings ? (
              <div className="flex gap-2">
                <button type="button" onClick={onClose} disabled={saving} className="btn-secondary h-11 flex-1 rounded-control text-xs font-medium">Закрыть</button>
                <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary h-11 flex-[1.5] rounded-control text-sm font-semibold disabled:opacity-50">{saving ? "Сохраняем..." : "Сохранить"}</button>
              </div>
            ) : (
              <button type="button" disabled={loading} onClick={() => void load()} className="btn-secondary h-11 w-full rounded-control px-4 text-xs font-medium">{loading ? "Загрузка..." : "Повторить загрузку"}</button>
            )}
          </footer>
        </div>
      </div>
    </ModalPortal>
  );
}
