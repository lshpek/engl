import { ChevronRight, Timer, Zap } from "lucide-react";

interface TodayQuickStartProps {
  miniLoading: boolean;
  onMini: () => void;
  onFluency: () => void;
}

export function TodayQuickStart({ miniLoading, onMini, onFluency }: TodayQuickStartProps) {
  return (
    <section className="space-y-3">
      <header className="px-1">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
          Если мало времени
        </p>
        <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
          Быстрый старт
        </h2>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
          Короткая тренировка тоже идёт в зачёт.
        </p>
      </header>

      <div className="space-y-2.5">
        <button
          type="button"
          disabled={miniLoading}
          onClick={onMini}
          aria-busy={miniLoading}
          className="surface-l1 tap-press touch-manipulation flex w-full items-center gap-3 rounded-[22px] p-4 text-left disabled:opacity-50"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br from-[#413016] to-[#1D1408] text-brand-warn">
            <Zap className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-ink-primary">
              {miniLoading ? "Готовим слова..." : "Быстро повторить"}
            </span>
            <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">
              5 слов за 3 минуты
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={onFluency}
          className="surface-l1 tap-press touch-manipulation flex w-full items-center gap-3 rounded-[22px] p-4 text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br from-[#143E30] to-[#0A1A13] text-brand-soft">
            <Timer className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-ink-primary">
              Скорость речи
            </span>
            <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">
              Расскажи историю за 30, 20 и 15 секунд
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary" strokeWidth={1.75} />
        </button>
      </div>
    </section>
  );
}
