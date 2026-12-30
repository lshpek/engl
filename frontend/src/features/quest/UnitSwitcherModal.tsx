import { useEffect, useState } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { apiGet, apiPost } from "../../shared/api/client";
import type { QuestTodayResponse, UnitSummaryOut } from "../../shared/types/mvp";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface UnitSwitcherModalProps {
  currentUnitId: number | null;
  onClose: () => void;
  onSwitched: () => void;
}

export function UnitSwitcherModal({
  currentUnitId,
  onClose,
  onSwitched,
}: UnitSwitcherModalProps) {
  const [units, setUnits] = useState<UnitSummaryOut[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<UnitSummaryOut[]>("/api/v1/units", { signal: controller.signal })
      .then(setUnits)
      .catch(() => setUnits([]));
    return () => controller.abort();
  }, []);

  const handleSelect = async (unitId: number) => {
    if (busyId !== null) return;
    setBusyId(unitId);
    try {
      await apiPost<{ unit_id: number }, QuestTodayResponse>("/api/v1/quest/select-unit", {
        unit_id: unitId,
      });
      onSwitched();
      onClose();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Выбор темы"
        onClick={onClose}
        className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/72 p-3 backdrop-blur-sm"
      >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-up surface-l1 w-full max-w-md space-y-3 rounded-card p-4 pb-[max(env(safe-area-inset-bottom),16px)]"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-ink-primary">
            Выбор темы
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="tap-press inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="no-scrollbar max-h-72 divide-y divide-white/[0.06] overflow-y-auto">
          {units.map((u) => {
            const active = u.id === currentUnitId;
            return (
              <button
                key={u.id}
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleSelect(u.id)}
                className={`tap-press flex min-h-[52px] w-full items-center justify-between gap-3 rounded-control px-3 py-3 text-left ${
                  active ? "bg-[#142B22]/80" : "hover:bg-white/[0.04]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink-primary">
                    <span className="tabular-nums text-ink-tertiary">#{u.order_idx}</span> · {u.title}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-ink-secondary">
                    {u.cefr_level} · {u.grammar_topic}
                  </div>
                </div>
                <span className="shrink-0 text-brand-soft">
                  {busyId === u.id ? (
                    <span className="text-xs text-ink-secondary">...</span>
                  ) : active ? (
                    <Check className="h-4 w-4 text-brand-success" strokeWidth={2} />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-ink-tertiary" strokeWidth={1.75} />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
