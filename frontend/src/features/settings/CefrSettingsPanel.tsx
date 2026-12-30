import { useEffect, useState } from "react";
import { apiRequest, isQueuedResponse } from "../../shared/api/client";
import { useWebPush } from "../../shared/hooks/useWebPush";

type CefrLevel = "A1" | "A2" | "B1" | "B2";
const CEFR_LEVELS: readonly CefrLevel[] = ["A1", "A2", "B1", "B2"];

interface ProfileSettings {
  cefr_level: CefrLevel;
  daily_new_limit: number;
  active_unit_slug: string;
  active_fsrs_cards: number;
  newly_activated: number;
}

export function CefrSettingsPanel({ vapidPublicKey }: { vapidPublicKey?: string }) {
  const [settings, setSettings] = useState<ProfileSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const push = useWebPush();

  useEffect(() => {
    let active = true;
    void apiRequest<ProfileSettings>("/api/v1/settings", { skipOfflineQueue: true })
      .then((res) => {
        if (active && !isQueuedResponse(res) && res) {
          setSettings(res);
        }
      })
      .catch(() => {
        if (active) setError("Не удалось загрузить настройки");
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = async (patch: Partial<Pick<ProfileSettings, "cefr_level" | "daily_new_limit">>): Promise<void> => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<ProfileSettings>("/api/v1/settings", {
        method: "PATCH",
        body: patch,
        skipOfflineQueue: true,
      });
      if (!isQueuedResponse(res) && res) {
        setSettings(res);
        setNotice(
          res.newly_activated > 0
            ? `Уровень ${res.cefr_level} · добавлено ${res.newly_activated} слов из активной темы`
            : `Сохранено: ${res.cefr_level} (лимит ${res.daily_new_limit}/день)`,
        );
      }
    } catch {
      setError("Ошибка сохранения настроек");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="w-full space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4 text-zinc-100">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold tracking-tight">Твой уровень</h2>
        <p className="text-xs text-zinc-400">
          В словарь попадает только активная тема в пределах дневного лимита.
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {CEFR_LEVELS.map((level) => {
          const active = settings?.cefr_level === level;
          return (
            <button
              key={level}
            title={level}
              type="button"
              disabled={saving}
              onClick={() => void updateSettings({ cefr_level: level })}
              className={`rounded-xl border py-2 text-xs font-semibold transition ${
                active
                  ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
              }`}
            >
              {level}
            </button>
          );
        })}
      </div>

      {settings && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs">
          <span className="text-zinc-400">Новых слов в день</span>
          <select
            aria-label="Лимит новых карт в день"
            value={settings.daily_new_limit}
            disabled={saving}
            onChange={(e) => void updateSettings({ daily_new_limit: Number(e.target.value) })}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs font-medium text-zinc-100"
          >
            {[5, 10, 15, 20, 30, 50].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-3">
        <div className="min-w-0">
          <div className="text-xs font-medium">Push-напоминания</div>
          <div className="truncate text-[11px] text-zinc-400">
            {push.isSubscribed ? "Включены" : "Отключены"}
          </div>
        </div>
        <button
          type="button"
          disabled={push.isBusy}
          onClick={() => void (push.isSubscribed ? push.unsubscribe() : push.subscribe(vapidPublicKey))}
          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
            push.isSubscribed
              ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
              : "border-zinc-200 bg-zinc-100 text-zinc-950 hover:bg-white"
          }`}
        >
          {push.isSubscribed ? "Отключить" : "Включить"}
        </button>
      </div>

      {notice && <p className="text-xs text-emerald-300">{notice}</p>}
      {(error || push.error) && <p className="text-xs text-rose-300">{error ?? push.error}</p>}
    </section>
  );
}
