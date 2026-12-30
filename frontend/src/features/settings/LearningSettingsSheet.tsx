import { X } from "lucide-react";
import { useEffect, useState } from "react";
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
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(key) === "true";
}
function readQuizLimit(): number {
  if (typeof window === "undefined") return 20;
  const stored = Number(window.localStorage.getItem(QUIZ_LIMIT_KEY));
  return (QUIZ_LIMITS as readonly number[]).includes(stored) ? stored : 20;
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
        body: {
          cefr_level: settings.cefr_level,
          daily_new_limit: settings.daily_new_limit,
          desired_retention: settings.desired_retention,
        },
        skipOfflineQueue: true,
      });
      if (!isQueuedResponse(res)) {
        setSettings(res);
        window.localStorage.setItem(QUIZ_LIMIT_KEY, String(quizLimit));
        window.localStorage.setItem(AUTOPLAY_KEY, String(autoPlay));
        window.localStorage.setItem(BLIND_KEY, String(blindMode));
        setNotice(
          res.newly_activated > 0
            ? `Сохранено. В активную тему добавлено ещё ${res.newly_activated} слов.`
            : "Сохранено. Настройки применены.",
        );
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
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Настройки обучения"
        onClick={onClose}
        className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm"
      >
        <div
          onClick={(event) => event.stopPropagation()}
          className="sheet-up surface-l1 no-scrollbar max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[26px] p-4 pb-[max(env(safe-area-inset-bottom),16px)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
                Настройки
              </p>
              <h3 className="mt-1 font-display text-[26px] leading-none tracking-[-0.01em] text-ink-primary">
                Учёба под тебя
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть настройки"
              className="tap-press -mr-1 -mt-1 inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>

          {loading && <p className="text-xs text-ink-secondary">Загружаем настройки…</p>}
          {!loading && settings && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-medium text-ink-secondary">Уровень</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {CEFR_LEVELS.map((level) => (
                    <button
                      key={level}
                      type="button"
                      disabled={saving}
                      aria-pressed={settings.cefr_level === level}
                      onClick={() => setSettings({ ...settings, cefr_level: level })}
                      className={`tap-press h-10 rounded-control text-xs font-semibold ${
                        settings.cefr_level === level
                          ? "surface-active text-ink-primary"
                          : "btn-secondary text-ink-secondary"
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-ink-tertiary">
                  Уровень задаёт новые темы и сложность вопросов. Уже начатые слова продолжают повторяться.
                </p>
              </div>

              <div className="space-y-2 border-t border-white/[0.065] pt-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink-secondary">Новых слов в день</span>
                  <span className="tabular-nums text-base font-semibold text-brand-soft">
                    {settings.daily_new_limit}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={40}
                  step={1}
                  value={Math.min(40, Math.max(5, settings.daily_new_limit))}
                  disabled={saving}
                  onChange={(event) =>
                    setSettings({ ...settings, daily_new_limit: Number(event.target.value) })
                  }
                  aria-label="Новых слов в день"
                  className="w-full accent-[#86C7AE]"
                />
                <p className="text-[11px] leading-relaxed text-ink-tertiary">
                  5–40 слов. Больше слов — быстрее пополняется словарь, но длиннее ежедневные повторения.
                </p>
              </div>

              <div className="space-y-2 border-t border-white/[0.065] pt-3">
                <div className="text-xs font-medium text-ink-secondary">Цель удержания памяти</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {RETENTIONS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      disabled={saving}
                      aria-pressed={settings.desired_retention === value}
                      onClick={() => setSettings({ ...settings, desired_retention: value })}
                      className={`tap-press h-10 rounded-control text-xs font-semibold ${
                        settings.desired_retention === value
                          ? "surface-active text-ink-primary"
                          : "btn-secondary text-ink-secondary"
                      }`}
                    >
                      {Math.round(value * 100)}%
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-ink-tertiary">
                  Выше процент — больше повторений и крепче память; ниже — меньше карточек в день.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-white/[0.065] pt-3 text-xs">
                <span className="font-medium text-ink-secondary">Вопросов за тренировку</span>
                <select
                  aria-label="Вопросов за умную тренировку"
                  value={quizLimit}
                  disabled={saving}
                  onChange={(event) => setQuizLimit(Number(event.target.value))}
                  className="rounded-control border border-white/10 bg-surface-well px-2 py-1.5 text-xs font-medium text-ink-primary"
                >
                  {QUIZ_LIMITS.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 border-t border-white/[0.065] pt-3">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-ink-secondary">Звук сразу в карточках</div>
                    <div className="text-[11px] text-ink-tertiary">Автоматически озвучивать пример</div>
                  </div>
                  <button
                    type="button"
                    aria-pressed={autoPlay}
                    disabled={saving}
                    onClick={() => setAutoPlay((value) => !value)}
                    className={`tap-press h-9 shrink-0 rounded-control px-3 text-xs font-semibold ${
                      autoPlay ? "surface-active text-brand-soft" : "btn-secondary text-ink-secondary"
                    }`}
                  >
                    {autoPlay ? "Вкл" : "Выкл"}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-ink-secondary">С русского на английский</div>
                    <div className="text-[11px] text-ink-tertiary">Скрывать английскую фразу в карточках</div>
                  </div>
                  <button
                    type="button"
                    aria-pressed={blindMode}
                    disabled={saving}
                    onClick={() => setBlindMode((value) => !value)}
                    className={`tap-press h-9 shrink-0 rounded-control px-3 text-xs font-semibold ${
                      blindMode ? "surface-active text-brand-soft" : "btn-secondary text-ink-secondary"
                    }`}
                  >
                    {blindMode ? "Вкл" : "Выкл"}
                  </button>
                </div>
              </div>

              {notice && <p className="text-xs leading-relaxed text-brand-soft" role="status">{notice}</p>}
              {error && <p className="text-xs leading-relaxed text-brand-danger" role="alert">{error}</p>}

              <div className="flex gap-2 border-t border-white/[0.065] pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="btn-secondary h-11 flex-1 rounded-control text-xs font-medium"
                >
                  Закрыть
                </button>
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={saving}
                  className="btn-primary h-11 flex-[1.4] rounded-control text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? "Сохраняем..." : "Сохранить"}
                </button>
              </div>
            </>
          )}

          {!loading && !settings && (
            <>
              {error && (
                <p className="text-xs leading-relaxed text-brand-danger" role="alert">{error}</p>
              )}
              <button
                type="button"
                onClick={() => void load()}
                className="btn-secondary h-11 rounded-control px-4 text-xs font-medium"
              >
                Повторить загрузку
              </button>
            </>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
