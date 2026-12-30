import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { ACT_META, type PracticeTarget, type TodayAct } from "./todayMeta";

interface TodayPlanCardProps {
  acts: TodayAct[];
  allDone: boolean;
  nextAct: TodayAct;
  onLaunch: (target: PracticeTarget) => void;
  onChangeTopic: () => void;
}

export function TodayPlanCard({
  acts,
  allDone,
  nextAct,
  onLaunch,
  onChangeTopic,
}: TodayPlanCardProps) {
  return (
    <section className="space-y-3">
      <header className="flex items-end justify-between gap-3 px-1">
        <div>
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Твой маршрут
          </p>
          <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
            План на сегодня
          </h2>
        </div>
        <button
          type="button"
          onClick={onChangeTopic}
          className="btn-secondary tap-press touch-manipulation inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium text-ink-secondary"
        >
          <span>Сменить тему</span>
          <ChevronDown className="h-3.5 w-3.5 text-ink-tertiary" strokeWidth={1.75} />
        </button>
      </header>

      <div className="surface-l1 overflow-hidden rounded-[22px] p-2">
        <div className="divide-y divide-white/[0.06]">
          {acts.map((act) => {
            const meta = ACT_META[act.target];
            const Icon = meta.icon;
            const isNext = !allDone && act.num === nextAct.num;
            return (
              <button
                key={act.num}
                type="button"
                onClick={() => onLaunch(act.target)}
                aria-label={`Шаг ${act.num}: ${act.title}${act.done ? " — готово" : ""}`}
                className={`tap-press touch-manipulation flex min-h-[58px] w-full items-center gap-3 rounded-[16px] px-2.5 py-2.5 text-left ${
                  isNext
                    ? "bg-[#142B22]/75 ring-1 ring-inset ring-[#86C7AE]/22"
                    : "hover:bg-white/[0.03]"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-br ${meta.tile}`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-ink-primary">
                      {act.title}
                    </span>
                    {isNext && !act.done && (
                      <span className="shrink-0 rounded-full bg-[#142B22] px-2 py-0.5 text-[9px] font-medium text-brand-soft">
                        дальше
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-ink-secondary">
                    {act.subtitle}
                  </span>
                </span>
                {act.done ? (
                  <Check className="h-4 w-4 shrink-0 text-brand-success" strokeWidth={2.25} />
                ) : (
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 ${
                      isNext ? "text-brand-soft" : "text-ink-tertiary"
                    }`}
                    strokeWidth={1.75}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
