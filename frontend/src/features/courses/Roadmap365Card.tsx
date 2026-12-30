import { Calendar, ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiGet } from "../../shared/api/client";
import type { Roadmap365 } from "../../shared/types/roadmap";

const STRAND_COLOR: Record<string, string> = {
  input: "bg-sky-400",
  output: "bg-rose-300",
  form: "bg-amber-300",
  fluency: "bg-emerald-400",
};

const STRAND_LABEL: Record<string, string> = {
  input: "Вход",
  output: "Выход",
  form: "Форма",
  fluency: "Беглость",
};

export function Roadmap365Card({ currentLevel }: { currentLevel: string }) {
  const [roadmap, setRoadmap] = useState<Roadmap365 | null>(null);
  const [showAllWeeks, setShowAllWeeks] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<Roadmap365>("/api/v1/courses/roadmap-365", { signal: controller.signal })
      .then(setRoadmap)
      .catch(() => setRoadmap(null));
    return () => controller.abort();
  }, []);

  const visibleWeeks = useMemo(() => {
    const weeks = roadmap?.weeks ?? [];
    if (showAllWeeks) return weeks;
    const filtered = weeks.filter((w) => w.level === currentLevel);
    return filtered.length > 0 ? filtered : weeks.slice(0, 8);
  }, [roadmap, currentLevel, showAllWeeks]);

  if (!roadmap) return null;
  const totalWeeks = roadmap.weeks?.length ?? 0;

  return (
    <section className="space-y-3">
      <header className="px-1">
        <p className="flex items-center gap-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
          <Calendar className="h-3 w-3 text-brand-soft" strokeWidth={1.8} />
          <span>План · {roadmap.total_days} дней</span>
        </p>
        <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
          Маршрут A0 → B2 за год
        </h2>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
          {roadmap.daily_minutes_range} · {roadmap.estimated_hours_range}
        </p>
      </header>

      <div className="surface-l1 space-y-3 rounded-[22px] p-4">
        <div className="text-[11px] font-medium text-ink-primary">Баланс Four Strands (по 25%)</div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-well">
          {roadmap.strands.map((s) => (
            <div
              key={s.id}
              className={STRAND_COLOR[s.id] ?? "bg-brand-soft"}
              style={{ width: `${s.share_pct}%` }}
              title={`${s.label}: ${s.share_pct}%`}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {roadmap.daily_template.map((block) => (
            <div key={block.order} className="surface-well rounded-control p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-ink-primary">{block.title}</span>
                <span className="font-mono text-[9px] text-brand-soft">{block.minutes}м</span>
              </div>
              <p className="mt-1 text-[10px] leading-snug text-ink-tertiary">{block.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {roadmap.phases.map((phase) => {
          const isCurrent = phase.level === currentLevel;
          return (
            <details
              key={phase.level}
              open={isCurrent}
              className={`group overflow-hidden rounded-[20px] border ${
                isCurrent ? "border-[#86C7AE]/30 bg-[#0F1E18]" : "surface-l1 border-white/[0.06]"
              }`}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3.5 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#142B22] px-2 py-0.5 font-mono text-[10px] font-semibold text-brand-soft">
                      {phase.level}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-ink-tertiary">
                      Дни {phase.day_start}–{phase.day_end} · ~{phase.estimated_hours} ч
                    </span>
                  </div>
                  <div className="mt-1 truncate text-sm font-medium text-ink-primary">{phase.title}</div>
                </div>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-ink-tertiary transition-transform group-open:rotate-180"
                  strokeWidth={1.75}
                />
              </summary>

              <div className="space-y-3 border-t border-white/[0.06] px-3.5 pb-3.5 pt-3 text-xs">
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider text-ink-tertiary">
                    Грамматический силлабус
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ink-secondary">
                    {phase.grammar_syllabus.map((topic) => (
                      <li key={topic}>{topic}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider text-ink-tertiary">
                    Бесплатные опоры
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {phase.free_anchors.map((a) => (
                      <a
                        key={`${phase.level}-${a.provider}-${a.title}`}
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        title={a.role}
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-black/20 px-2.5 py-1 text-[10px] font-medium text-brand-soft hover:border-[#86C7AE]/40"
                      >
                        <span>{a.provider}</span>
                        <ExternalLink className="h-2.5 w-2.5" strokeWidth={1.8} />
                      </a>
                    ))}
                  </div>
                </div>

                <p className="rounded-control bg-black/20 px-3 py-2 text-[11px] text-ink-secondary">
                  <strong className="text-ink-primary">Итог этапа:</strong> {phase.milestone_ru}
                </p>
              </div>
            </details>
          );
        })}
      </div>

      {totalWeeks > 0 && (
        <details className="group surface-l1 overflow-hidden rounded-[20px] border border-white/[0.06]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3.5 [&::-webkit-details-marker]:hidden">
            <div className="min-w-0">
              <div className="font-mono text-[9px] uppercase tracking-wider text-ink-tertiary">
                Понедельный график
              </div>
              <div className="mt-0.5 text-sm font-medium text-ink-primary">
                План на {totalWeeks} недель
              </div>
            </div>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-ink-tertiary transition-transform group-open:rotate-180"
              strokeWidth={1.75}
            />
          </summary>

          <div className="space-y-2.5 border-t border-white/[0.06] px-3.5 pb-3.5 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-ink-secondary">
                {showAllWeeks ? `Все недели (${totalWeeks})` : `Только уровень ${currentLevel}`}
              </span>
              <button
                type="button"
                onClick={() => setShowAllWeeks((v) => !v)}
                className="btn-secondary h-8 rounded-full px-3 text-[10px] font-medium text-brand-soft"
              >
                {showAllWeeks ? `Фильтр: ${currentLevel}` : `Показать все ${totalWeeks}`}
              </button>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {visibleWeeks.map((w) => (
                <div key={w.week} className="surface-well flex items-start gap-2.5 rounded-control px-3 py-2">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${STRAND_COLOR[w.focus_strand] ?? "bg-brand-soft"}`}
                    title={STRAND_LABEL[w.focus_strand] ?? w.focus_strand}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-ink-tertiary">
                      <span className="font-mono font-semibold text-ink-primary">Нед. {w.week}</span>
                      <span className="font-mono">дн. {w.day_start}–{w.day_end}</span>
                      <span>· {STRAND_LABEL[w.focus_strand] ?? w.focus_strand}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">{w.goal_ru}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
