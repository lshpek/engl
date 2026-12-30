import type { CourseLevel, CourseOverview, CourseVideo } from "../../shared/types/courses";
import { CourseGoalCard } from "./CourseGoalCard";
import { PlanHeroCard } from "./PlanHeroCard";
import { Roadmap365Card } from "./Roadmap365Card";
import { StageList } from "./StageList";

interface PlanTabProps {
  overview: CourseOverview;
  onOpenVideo: (video: CourseVideo) => void;
  onOpenStage: (level: CourseLevel) => void;
  onOpenVideosTab: () => void;
}

export function PlanTab({ overview, onOpenVideo, onOpenStage, onOpenVideosTab }: PlanTabProps) {
  const currentStage = overview.stages.find((stage) => stage.state === "current") ?? null;
  const [primary, ...alternatives] = overview.recommendations;

  return (
    <div className="panel-in space-y-6">
      <CourseGoalCard overview={overview} onOpenStage={onOpenStage} />

      {primary && (
        <PlanHeroCard
          recommendation={primary}
          alternatives={alternatives}
          onOpenVideo={onOpenVideo}
          onOpenVideosTab={onOpenVideosTab}
        />
      )}

      <StageList
        stages={overview.stages}
        targetLevel={overview.target_level}
        onOpenStage={onOpenStage}
      />

      <Roadmap365Card currentLevel={overview.current_level} />

      {currentStage && (
        <section className="space-y-3">
          <header className="px-1">
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
              {currentStage.level} · ритм
            </p>
            <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
              Неделя, которая двигает
            </h2>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
              Четыре направления — понимание, высказывание, форма, беглость. Время распределено
              примерно поровну.
            </p>
          </header>

          <div className="surface-l1 rounded-[24px] px-4 pb-2 pt-4">
            {currentStage.plan.map((step, index) => {
              const last = index === currentStage.plan.length - 1;
              return (
                <div key={`${step.when}-${step.title}`} className={`flex gap-3 ${last ? "" : "pb-4"}`}>
                  <div className="relative flex w-4 shrink-0 justify-center">
                    {!last && (
                      <span
                        aria-hidden="true"
                        className="absolute top-4 h-[calc(100%+16px)] w-px bg-gradient-to-b from-white/15 to-white/[0.04]"
                      />
                    )}
                    <span
                      className={`relative z-10 mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#111A16] ${
                        index === 0 ? "course-glow bg-brand-soft" : "bg-[#41564C]"
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
                      <span>{step.when}</span>
                      <span className="text-[#F2C879]">{step.minutes} мин</span>
                    </div>
                    <div className="mt-1 text-[13px] font-medium leading-snug text-ink-primary">
                      {step.title}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                      {step.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="px-1 text-[10px] leading-relaxed text-ink-tertiary">
            Если день сорвался — сделайте мини-режим на 5 карточек. Серия важнее идеальной недели.
          </p>
        </section>
      )}
    </div>
  );
}
