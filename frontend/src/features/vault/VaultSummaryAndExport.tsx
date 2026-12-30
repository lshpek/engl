import { useEffect, useState } from "react";
import { apiRequest, isQueuedResponse } from "../../shared/api/client";

interface DailyPoint {
  date: string;
  count: number;
}

interface VaultSummary {
  days: number;
  reviewed_count: number;
  mastered_count: number;
  streak_days: number;
  daily_counts: DailyPoint[];
}

export function VaultSummaryAndExport() {
  const [summary, setSummary] = useState<VaultSummary | null>(null);
  const [busyFormat, setBusyFormat] = useState<"json" | "csv" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<VaultSummary>("/api/v1/vault/summary?days=7", { skipOfflineQueue: true })
      .then((res) => {
        if (active && !isQueuedResponse(res) && res) {
          setSummary(res);
        }
      })
      .catch(() => {
        if (active) setError("Не удалось загрузить сводку за 7 дней");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleExport = async (format: "json" | "csv"): Promise<void> => {
    setBusyFormat(format);
    setError(null);
    try {
      const resp = await fetch(`/api/v1/vault/export?format=${format}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `bringl_vault.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(`Не удалось экспортировать ${format.toUpperCase()}`);
    } finally {
      setBusyFormat(null);
    }
  };

  const maxCount = Math.max(1, ...(summary?.daily_counts.map((d) => d.count) ?? [1]));

  return (
    <section className="w-full space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-3.5 text-zinc-100">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Прогресс · 7 дней</h2>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-center">
          <div className="text-base font-bold tabular-nums">{summary?.reviewed_count ?? 0}</div>
          <div className="truncate text-[10px] text-zinc-400">Повторено</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-center">
          <div className="text-base font-bold tabular-nums">{summary?.mastered_count ?? 0}</div>
          <div className="truncate text-[10px] text-zinc-400">Закреплено</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-center">
          <div className="text-base font-bold tabular-nums">{summary?.streak_days ?? 0}</div>
          <div className="truncate text-[10px] text-zinc-400">Серия дн.</div>
        </div>
      </div>

      {summary && summary.daily_counts.length > 0 && (
        <div className="grid grid-cols-7 items-end gap-1.5 pt-1" aria-label="Повторения по дням">
          {summary.daily_counts.map((point) => {
            const pct = point.count > 0 ? Math.max(16, Math.round((point.count / maxCount) * 100)) : 8;
            return (
              <div key={point.date} className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-full items-end rounded bg-zinc-900">
                  <div
                    className={`w-full rounded ${point.count > 0 ? "bg-zinc-200" : "bg-zinc-800"}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[9px] tabular-nums text-zinc-500">{point.date.slice(8, 10)}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          disabled={busyFormat !== null}
          onClick={() => void handleExport("json")}
          className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:bg-zinc-800"
        >
          {busyFormat === "json" ? "Экспорт..." : "Экспорт JSON"}
        </button>
        <button
          type="button"
          disabled={busyFormat !== null}
          onClick={() => void handleExport("csv")}
          className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:bg-zinc-800"
        >
          {busyFormat === "csv" ? "Экспорт..." : "Экспорт CSV"}
        </button>
      </div>

      {error && <p className="text-xs text-rose-300">{error}</p>}
    </section>
  );
}
