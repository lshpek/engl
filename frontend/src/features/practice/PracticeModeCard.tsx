import { Check, ChevronRight, Clock3 } from "lucide-react";
import type { PracticeModeMeta } from "./practiceModes";

interface PracticeModeCardProps {
  mode: PracticeModeMeta;
  index: number;
  isNext: boolean;
  done: boolean;
  meta?: string;
  onClick: () => void;
}

export function PracticeModeCard({
  mode,
  index,
  isNext,
  done,
  meta,
  onClick,
}: PracticeModeCardProps) {
  const Icon = mode.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`tap-press group relative block w-full overflow-hidden rounded-[22px] p-4 text-left ${
        isNext && !done ? "surface-active" : "surface-l1"
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-5 right-1 select-none font-display text-[72px] leading-none text-white/[0.04]"
      >
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="relative flex items-start gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br ${mode.tile}`}
        >
          <Icon className="h-5 w-5" strokeWidth={1.7} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[15px] font-semibold leading-snug text-ink-primary">
              {mode.title}
            </span>
            {isNext && !done && (
              <span className="rounded-full bg-[#142B22] px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-brand-soft">
                следующий шаг
              </span>
            )}
            {done && (
              <span className="flex items-center gap-1 rounded-full bg-[#146B4E]/24 px-2 py-0.5 font-mono text-[8px] uppercase tracking-wide text-brand-success">
                <Check className="h-2.5 w-2.5" strokeWidth={2.6} />
                пройдено
              </span>
            )}
          </span>
          <span className="mt-1 block text-[12px] leading-relaxed text-ink-secondary">
            {mode.description}
          </span>
          <span className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-wide text-ink-tertiary">
            <span className="flex items-center gap-1">
              <Clock3 className="h-3 w-3" strokeWidth={1.8} />
              {mode.minutes}
            </span>
            {meta && (
              <>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{meta}</span>
              </>
            )}
          </span>
        </span>
        <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/15 text-ink-tertiary transition group-hover:bg-white/[0.06]">
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </span>
      </span>
    </button>
  );
}
