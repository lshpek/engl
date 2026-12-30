import { Check, ChevronRight } from "lucide-react";
import type { CourseLevel, CourseStage } from "../../shared/types/courses";
import { plural } from "./courseMeta";

interface StageListProps {
  stages: CourseStage[];
  targetLevel: CourseLevel;
  onOpenStage: (level: CourseLevel) => void;
}

function badgeClass(stage: CourseStage, isTarget: boolean): string {
  if (stage.state === "current") {
    return "course-glow bg-gradient-to-b from-[#C4F1DE] to-[#86C7AE] text-[#07120D]";
  }
  if (stage.state === "passed") {
    return "border border-[#86C7AE]/25 bg-[#0D241B] text-brand-soft";
  }
  if (isTarget) {
    return "border border-[#F2C879]/35 bg-black/25 text-[#F2C879]";
  }
  return "border border-white/10 bg-black/25 text-ink-secondary";
}

export function StageList({ stages, targetLevel, onOpenStage }: StageListProps) {
  return (
    <section className="space-y-3">
      <header className="px-1">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
          Маршрут
        </p>
        <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
          Лестница к {targetLevel}
        </h2>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
          Нажмите на ступень: внутри — курсы, темы приложения, ритм недели и проверка.
        </p>
      </header>

      <div className="space-y-2.5">
        {stages.map((stage, index) => {
          const current = stage.state === "current";
          const isTarget = stage.level === targetLevel;
          return (
            <button
              key={stage.level}
              type="button"
              onClick={() => onOpenStage(stage.level)}
              className={`tap-press group relative block w-full overflow-hidden rounded-[22px] p-4 text-left ${
                current ? "course-hero" : "surface-l1"
              }`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-5 right-2 select-none font-display text-[76px] leading-none text-white/[0.04]"
              >
                {stage.level}
              </span>
              <span className="flex items-start gap-3">
                <span
                  className={`tabular-nums flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${badgeClass(stage, isTarget)}`}
                >
                  {stage.state === "passed" ? (
                    <Check className="h-4 w-4" strokeWidth={2.3} />
                  ) : (
                    stage.level
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-tertiary">
                      Ступень 0{index + 1}
                    </span>
                    {current && (
                      <span className="rounded-full bg-[#86C7AE]/15 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-brand-soft">
                        вы здесь
                      </span>
                    )}
                    {isTarget && !current && (
                      <span className="rounded-full bg-[#F2C879]/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-[#F2C879]">
                        цель
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block font-display text-[23px] leading-tight text-ink-primary">
                    {stage.name}
                  </span>
                  <span className="mt-1 block text-[12px] leading-snug text-ink-secondary">
                    {stage.tagline}
                  </span>
                  <span className="mt-2.5 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-wide text-ink-tertiary">
                    <span>
                      {stage.units.length} {plural(stage.units.length, "тема", "темы", "тем")}
                    </span>
                    <span>·</span>
                    <span>
                      {stage.courses.length}{" "}
                      {plural(stage.courses.length, "блок", "блока", "блоков")}
                    </span>
                    <span>·</span>
                    <span>{stage.hours.split("(")[0].trim()}</span>
                  </span>
                </span>
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/15 text-ink-tertiary transition group-hover:bg-white/[0.06]">
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
