import { Check } from "lucide-react";
import type { CriticalErrorOut } from "../../shared/types/sparring";
import { errorCategoryLabel } from "../../shared/utils/errorLabels";

interface SparringDebriefCardProps {
  debrief: CriticalErrorOut[];
  onBack: () => void;
}

export function SparringDebriefCard({ debrief, onBack }: SparringDebriefCardProps) {
  return (
    <div className="panel-in surface-active space-y-3 rounded-card p-4">
      <div className="space-y-1 text-center">
        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#146B4E]/24 text-brand-success">
          <Check className="h-5 w-5" strokeWidth={2} />
        </div>
        <div className="font-display text-[24px] leading-tight text-ink-primary">
          Отличный разговор!
        </div>
        <p className="text-xs text-ink-secondary">
          Все нужные фразы использованы — теперь они в твоём словаре.
        </p>
      </div>
      {debrief.length > 0 && (
        <div className="space-y-2 pt-1 text-left">
          <div className="text-xs font-medium text-brand-warn">
            Что можно сказать точнее
          </div>
          <div className="surface-l1 divide-y divide-white/[0.06] rounded-control">
            {debrief.map((err, idx) => (
              <div key={idx} className="space-y-1 p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-brand-soft">«{err.natural_recast}»</div>
                  <span className="shrink-0 rounded-full bg-surface-well px-2 py-0.5 text-[10px] text-ink-tertiary">
                    {errorCategoryLabel(err.error_category)}
                  </span>
                </div>
                {err.original && (
                  <div className="text-[11px] text-ink-tertiary">Ты сказал: «{err.original}»</div>
                )}
                <div className="text-ink-secondary">{err.rule_ru}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={onBack}
        className="btn-primary flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold"
      >
        Вернуться
      </button>
    </div>
  );
}
