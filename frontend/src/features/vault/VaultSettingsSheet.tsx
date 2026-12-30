import { X } from "lucide-react";
import type { VaultOverviewResponse } from "../../shared/types/vault";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface VaultSettingsSheetProps {
  overview: VaultOverviewResponse;
  currentVoice: string;
  optimizing: boolean;
  optMsg: string | null;
  onSelectVoice: (voice: string) => void;
  onPreviewVoice: (voice: string) => void;
  onOptimize: () => void;
  onClose: () => void;
}

const VOICES = [
  { id: "ava", label: "Ava US" },
  { id: "andrew", label: "Andrew US" },
  { id: "emma", label: "Emma US" },
  { id: "brian", label: "Brian US" },
] as const;

export function VaultSettingsSheet({
  overview,
  currentVoice,
  optimizing,
  optMsg,
  onSelectVoice,
  onPreviewVoice,
  onOptimize,
  onClose,
}: VaultSettingsSheetProps) {
  const required = Math.max(1, overview.optimizer_required_reviews);
  const percent = Math.min(100, Math.round((overview.interday_reviews_count / required) * 100));

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Настройки голоса и повторений"
        onClick={onClose}
        className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm"
      >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-up surface-l1 w-full max-w-md space-y-5 rounded-[26px] p-4 pb-[max(env(safe-area-inset-bottom),16px)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
              Настройки
            </p>
            <h3 className="mt-1 font-display text-[26px] leading-none tracking-[-0.01em] text-ink-primary">
              Голос и повторение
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

        <p className="text-xs leading-relaxed text-ink-secondary">
          Выбери голос диктора и помоги приложению точнее выбирать, когда возвращаться к словам.
        </p>

        <div className="space-y-2.5">
          <div className="text-xs font-medium text-ink-secondary">Голос диктора</div>
          <div className="grid grid-cols-2 gap-2">
            {VOICES.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={currentVoice === v.id}
                onClick={() => {
                  onSelectVoice(v.id);
                  onPreviewVoice(v.id);
                }}
                className={`tap-press touch-manipulation h-11 rounded-control text-xs font-medium ${
                  currentVoice === v.id
                    ? "surface-active text-ink-primary"
                    : "btn-secondary text-ink-secondary"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-white/[0.065] pt-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-ink-secondary">Когда повторять слова</span>
            <span className="tabular-nums text-ink-tertiary">
              {overview.interday_reviews_count} из {required} ответов
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-tertiary">
            Приложение уже само планирует повторения. Когда накопится больше ответов, расписание
            можно улучшить.
          </p>
          <div
            className="surface-track h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-label="Ответов для улучшения расписания"
            aria-valuemin={0}
            aria-valuemax={required}
            aria-valuenow={Math.min(overview.interday_reviews_count, required)}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#86C7AE] to-[#F2C879]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <button
            type="button"
            disabled={optimizing}
            onClick={onOptimize}
            className={`touch-manipulation flex h-11 w-full items-center justify-center rounded-control text-xs font-semibold disabled:opacity-50 ${
              overview.optimizer_ready ? "btn-primary" : "btn-secondary text-brand-soft"
            }`}
          >
            {optimizing
              ? "Обновляем расписание..."
              : overview.has_custom_weights
                ? "Пересчитать расписание"
                : "Улучшить расписание"}
          </button>
          {optMsg && <p className="text-xs leading-relaxed text-brand-soft">{optMsg}</p>}
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
