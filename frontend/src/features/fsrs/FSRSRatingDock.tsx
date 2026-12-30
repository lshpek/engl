import type { IntervalPreview } from "../../shared/types/mvp";

interface FSRSRatingDockProps {
  revealed: boolean;
  submitting: boolean;
  intervals: IntervalPreview;
  onReveal: () => void;
  onRate: (rating: 1 | 2 | 3 | 4) => void;
}

export function FSRSRatingDock({
  revealed,
  submitting,
  intervals,
  onReveal,
  onRate,
}: FSRSRatingDockProps) {
  const buttons: Array<{
    rating: 1 | 2 | 3 | 4;
    label: string;
    hint: string;
    interval: string;
    cls: string;
  }> = [
    { rating: 1, label: "Забыл", hint: "Покажу снова очень скоро", interval: intervals.again, cls: "border-[var(--danger-border)] bg-[var(--danger-bg)] text-brand-danger" },
    { rating: 2, label: "Трудно", hint: "Покажу скоро, но не сразу", interval: intervals.hard, cls: "border-[#C6A76E]/30 bg-[#C6A76E]/12 text-[#E5CFA3]" },
    { rating: 3, label: "Помню", hint: "Покажу в обычное время", interval: intervals.good, cls: "border-[#34A882]/55 bg-[#146B4E]/32 text-ink-primary" },
    { rating: 4, label: "Легко", hint: "Покажу позже обычного", interval: intervals.easy, cls: "border-white/[0.08] bg-surface-l2 text-ink-secondary" },
  ];

  return (
    <div className="shrink-0 border-t border-white/[0.06] bg-[#060A08]/92 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-xl">
      {!revealed ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={onReveal}
            className="btn-primary touch-manipulation flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold"
          >
            Показать ответ
          </button>
          <p className="text-center text-[11px] text-ink-tertiary">
            Сначала вспомни слово — потом проверь себя.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-2">
            {buttons.map((btn) => (
              <button
                key={btn.rating}
                type="button"
                disabled={submitting}
                onClick={() => onRate(btn.rating)}
                title={btn.hint}
                aria-label={`${btn.label} — ${btn.hint}. Следующий показ: ${btn.interval}`}
                className={`tap-press touch-manipulation flex h-[52px] flex-col items-center justify-center rounded-control border disabled:opacity-50 ${btn.cls}`}
              >
                <span className="text-xs font-semibold">{btn.label}</span>
                <span className="tabular-nums mt-0.5 text-[11px] opacity-85">{btn.interval}</span>
              </button>
            ))}
          </div>
          <p className="text-center text-xs text-ink-tertiary">
            <span className="[@media(hover:hover)_and_(pointer:fine)]:hidden">
              Свайп вправо — «Помню», влево — «Забыл»
            </span>
            <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">
              Свайп или клавиши 1–4 · Пробел — послушать
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
