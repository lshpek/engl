import { useState } from "react";
import { Check, ChevronRight, ExternalLink, X } from "lucide-react";
import type { CourseLevel, CourseStage } from "../../shared/types/courses";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface StageSheetProps {
  stage: CourseStage;
  onClose: () => void;
  onApplyLevel: (level: CourseLevel) => Promise<boolean>;
}

function stateText(stage: CourseStage): string {
  if (stage.state === "current") return "ваш уровень";
  if (stage.state === "passed") return "позади";
  return "следующая ступень";
}

function SectionLabel({ children }: { children: string }) {
  return (
    <h3 className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-ink-tertiary">
      {children}
    </h3>
  );
}

export function StageSheet({ stage, onClose, onApplyLevel }: StageSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyLevel = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await onApplyLevel(stage.level);
      if (!ok) setError("Не удалось сменить уровень. Попробуйте ещё раз.");
    } catch {
      setError("Не удалось сменить уровень. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Ступень ${stage.level}: ${stage.name}`}
        onClick={onClose}
        className="fade-in fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center"
      >
      <div
        onClick={(event) => event.stopPropagation()}
        className="sheet-up surface-l1 flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-[26px]"
      >
        <header className="relative flex shrink-0 items-start justify-between gap-3 overflow-hidden border-b border-white/[0.06] px-4 pb-4 pt-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -top-8 select-none font-display text-[116px] leading-none text-white/[0.04]"
          >
            {stage.level}
          </div>
          <div className="relative min-w-0">
            <div className="flex items-center gap-2">
              <span className="tabular-nums rounded-full bg-[#142B22] px-2.5 py-0.5 text-[11px] font-semibold text-brand-soft">
                {stage.level}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-tertiary">
                {stateText(stage)}
              </span>
            </div>
            <h2 className="mt-2 font-display text-[29px] leading-[1.02] tracking-[-0.01em] text-ink-primary">
              {stage.name}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-secondary">{stage.tagline}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="tap-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </header>

        <div className="no-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
          <p className="text-[11px] leading-snug text-ink-tertiary">
            {stage.hours}. Ориентир включает всё время практики, а не только приложение.
          </p>

          <section className="space-y-2.5">
            <SectionLabel>Что вы сможете</SectionLabel>
            <ul className="space-y-2.5">
              {stage.can_do.map((item) => (
                <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-secondary">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#142B22] text-brand-soft">
                    <Check className="h-2.5 w-2.5" strokeWidth={2.6} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2.5">
            <SectionLabel>Курсы на этой ступени</SectionLabel>
            <div className="space-y-2">
              {stage.courses.map((course) => (
                <a
                  key={`${course.provider_id}-${course.module_title}`}
                  href={course.url}
                  target="_blank"
                  rel="noreferrer"
                  className="tap-press block rounded-[18px] border border-white/[0.06] bg-black/20 p-3 hover:border-[#86C7AE]/25"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-brand-soft">
                        {course.provider_name}
                      </div>
                      <div className="mt-1 text-[13px] font-medium leading-snug text-ink-primary">
                        {course.module_title}
                      </div>
                    </div>
                    <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-tertiary" strokeWidth={1.75} />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-secondary">{course.why}</p>
                  <p className="mt-1.5 font-mono text-[9px] uppercase tracking-wide text-[#F2C879]/80">
                    {course.when}
                  </p>
                </a>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <SectionLabel>{`Темы в приложении · ${stage.units.length}`}</SectionLabel>
            {stage.units.length > 0 ? (
              <div className="surface-well divide-y divide-white/[0.06] overflow-hidden rounded-[18px]">
                {stage.units.map((unit) => (
                  <div key={unit.id} className="flex items-start gap-2.5 px-3 py-2.5">
                    <span className="tabular-nums mt-0.5 w-6 shrink-0 font-display text-[19px] leading-none text-ink-tertiary">
                      {String(unit.order_idx).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium leading-snug text-ink-primary">
                        {unit.title}
                      </div>
                      <div className="mt-0.5 text-[10px] leading-snug text-ink-tertiary">
                        {unit.grammar_topic}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-secondary">Для этой ступени темы ещё не добавлены.</p>
            )}
          </section>

          <section className="space-y-2.5">
            <SectionLabel>Ритм недели</SectionLabel>
            <div className="space-y-3">
              {stage.plan.map((step) => (
                <div key={`${step.when}-${step.title}`} className="flex gap-3">
                  <div className="w-[64px] shrink-0">
                    <div className="font-mono text-[9px] uppercase leading-tight tracking-wide text-ink-tertiary">
                      {step.when}
                    </div>
                    <div className="tabular-nums mt-1 font-mono text-[10px] font-semibold text-[#F2C879]">
                      {step.minutes} мин
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium leading-snug text-ink-primary">
                      {step.title}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                      {step.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <SectionLabel>Контрольная точка</SectionLabel>
            <ul className="space-y-2">
              {stage.checkpoint.map((item) => (
                <li key={item} className="flex gap-2 text-[12px] leading-relaxed text-ink-secondary">
                  <ChevronRight className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[#F2C879]" strokeWidth={2} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="shrink-0 border-t border-white/[0.06] p-4">
          {stage.state === "current" ? (
            <p className="text-center text-[11px] text-ink-tertiary">
              Это ваш текущий уровень. Каждый день начинайте с раздела «Сегодня».
            </p>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void applyLevel()}
              className="btn-primary touch-manipulation flex h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold disabled:opacity-60"
            >
              {busy ? "Переключаем…" : `Сделать моим уровнем · ${stage.level}`}
            </button>
          )}
          {stage.state !== "current" && (
            <p className="mt-2 text-center text-[10px] text-ink-tertiary">
              Уровень в настройках сменится, откроется первая тема ступени.
            </p>
          )}
          {error && <p className="mt-2 text-center text-[11px] text-brand-danger">{error}</p>}
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
