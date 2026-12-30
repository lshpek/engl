import { Fragment } from "react";
import { Check, Clock3, Target } from "lucide-react";
import type { CourseLevel, CourseOverview, CourseStage } from "../../shared/types/courses";

interface CourseGoalCardProps {
  overview: CourseOverview;
  onOpenStage: (level: CourseLevel) => void;
}

function nodeClass(stage: CourseStage, isTarget: boolean): string {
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

function stateLabel(stage: CourseStage, isTarget: boolean): string {
  if (stage.state === "current") return "сейчас";
  if (stage.state === "passed") return "позади";
  return isTarget ? "цель" : "далее";
}

export function CourseGoalCard({ overview, onOpenStage }: CourseGoalCardProps) {
  const { goal, stages, active_unit: activeUnit, stats } = overview;
  const targetName = goal.title.split("·").slice(1).join("·").trim() || goal.title;
  const targetMark = goal.target_level;

  return (
    <section className="course-hero relative overflow-hidden rounded-[26px] p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-2 -top-7 select-none font-display text-[132px] leading-none tracking-[-0.08em] text-white/[0.045]"
      >
        {targetMark}
      </div>

      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-[#F2C879]">
          <Target className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>Цель программы</span>
        </p>
        <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-secondary">
          <span className="course-glow h-1.5 w-1.5 rounded-full bg-brand-soft" />
          сейчас {overview.current_level}
        </span>
      </div>

      <div className="mt-6 max-w-[255px]">
        <h2 className="font-display text-[35px] leading-[0.96] tracking-[-0.02em] text-ink-primary">
          Путь <span className="course-target italic">к {targetMark}</span>
        </h2>
        <p className="mt-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-brand-soft">
          {targetName}
        </p>
        <p className="mt-3 text-[13px] leading-relaxed text-ink-secondary">{goal.summary}</p>
      </div>

      <div className="mt-6 flex items-center">
        {stages.map((stage, index) => {
          const isTarget = stage.level === overview.target_level;
          return (
            <Fragment key={stage.level}>
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`mx-1.5 h-px min-w-2 flex-1 ${
                    stage.state === "next" ? "bg-white/10" : "course-runner"
                  }`}
                />
              )}
              <button
                type="button"
                onClick={() => onOpenStage(stage.level)}
                aria-label={`Ступень ${stage.level}: ${stage.name}`}
                className="tap-press flex w-[50px] shrink-0 flex-col items-center gap-1.5"
              >
                <span
                  className={`tabular-nums flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold ${nodeClass(stage, isTarget)}`}
                >
                  {stage.state === "passed" ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                  ) : (
                    stage.level
                  )}
                </span>
                <span
                  className={`font-mono text-[9px] uppercase tracking-wide ${
                    stage.state === "current"
                      ? "text-brand-soft"
                      : isTarget
                        ? "text-[#F2C879]"
                        : "text-ink-tertiary"
                  }`}
                >
                  {stateLabel(stage, isTarget)}
                </span>
              </button>
            </Fragment>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] text-ink-tertiary">
        <span>
          <span className="text-ink-primary">{stats.units_total}</span> тем
        </span>
        <span className="h-1 w-1 rounded-full bg-white/20" />
        <span>
          <span className="text-ink-primary">{stats.lexicon_total}</span> слов и фраз
        </span>
        <span className="h-1 w-1 rounded-full bg-white/20" />
        <span>
          <span className="text-ink-primary">{stats.videos_watched}</span>/{stats.videos_total} видео
        </span>
      </div>

      {activeUnit && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-white/[0.07] bg-black/20 px-3 py-2">
          <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-tertiary">
            текущая тема
          </span>
          <span className="truncate text-[11px] font-medium text-ink-primary">
            {activeUnit.title}
          </span>
        </div>
      )}

      <p className="mt-3 flex gap-1.5 text-[10px] leading-snug text-ink-tertiary">
        <Clock3 className="mt-[1px] h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
        <span>{goal.hours_note}</span>
      </p>
    </section>
  );
}
