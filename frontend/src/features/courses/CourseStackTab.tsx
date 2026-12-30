import { useMemo, useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { CourseOverview, CourseProvider } from "../../shared/types/courses";

interface ProviderStyle {
  mark: string;
  tile: string;
}

const PROVIDER_STYLE: Record<string, ProviderStyle> = {
  usalearns: { mark: "US", tile: "from-[#5B3F1D] to-[#2A1C0D] text-[#F2C879]" },
  bbc: { mark: "BBC", tile: "from-[#52232B] to-[#261116] text-[#FFB3BE]" },
  britishcouncil: { mark: "BC", tile: "from-[#1D2C56] to-[#0E1630] text-[#9EB8FF]" },
  voa: { mark: "VOA", tile: "from-[#18413B] to-[#0B201E] text-[#8FE0D1]" },
  elllo: { mark: "EL", tile: "from-[#2E2E58] to-[#15152C] text-[#B9B8FF]" },
  cambridge: { mark: "CE", tile: "from-[#382B50] to-[#1B1428] text-[#D8B8FF]" },
  ted: { mark: "TED", tile: "from-[#54201C] to-[#29100D] text-[#FF9D8A]" },
};

const KIND_LABEL: Record<string, string> = {
  course: "курс",
  library: "библиотека",
  tool: "инструмент",
};

function providerStyle(provider: CourseProvider): ProviderStyle {
  return (
    PROVIDER_STYLE[provider.id] ?? {
      mark: provider.name.slice(0, 2).toUpperCase(),
      tile: "from-[#163B2E] to-[#0B1F18] text-brand-soft",
    }
  );
}

export function CourseStackTab({ overview }: { overview: CourseOverview }) {
  const currentStage = overview.stages.find((stage) => stage.state === "current");
  const prioritized = useMemo(() => {
    const order = currentStage?.courses.map((course) => course.provider_id) ?? [];
    const sorted = overview.providers
      .slice()
      .sort((a, b) => {
        const aIdx = order.indexOf(a.id);
        const bIdx = order.indexOf(b.id);
        if (aIdx === -1 && bIdx === -1) return 0;
        if (aIdx === -1) return 1;
        if (bIdx === -1) return -1;
        return aIdx - bIdx;
      });
    return sorted;
  }, [overview.providers, currentStage]);
  const [openId, setOpenId] = useState<string | null>(prioritized[0]?.id ?? null);

  return (
    <div className="panel-in space-y-5">
      <header className="space-y-1.5">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
          Один путь · без дублей
        </p>
        <h2 className="font-display text-[29px] leading-none tracking-[-0.01em] text-ink-primary">
          Курсы в одном месте
        </h2>
        <p className="text-[11px] leading-relaxed text-ink-secondary">
          {overview.stats.providers_total} бесплатных источника, отобранных под маршрут до{" "}
          {overview.target_level}. На ступени — один основной курс, остальное поддерживает его.
        </p>
      </header>

      <div className="rounded-[20px] border border-[#F2C879]/15 bg-[#F2C879]/[0.045] p-3.5 text-[11px] leading-relaxed text-ink-secondary">
        <span className="font-medium text-[#F2C879]">Как не утонуть: </span>
        не проходите всё сразу. Держите основной курс ступени, добавляйте один короткий блок
        произношения или слушания и ежедневно возвращайтесь в приложение.
      </div>

      <div className="space-y-2.5">
        {prioritized.map((provider) => {
          const open = openId === provider.id;
          const style = providerStyle(provider);
          const onStage = currentStage?.courses.some(
            (course) => course.provider_id === provider.id,
          );
          return (
            <article
              key={provider.id}
              className={`overflow-hidden rounded-[24px] border transition-colors ${
                open
                  ? "border-[#86C7AE]/25 bg-[#0F1B16]"
                  : "border-white/[0.065] bg-[#0D1613]"
              }`}
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : provider.id)}
                className="tap-press flex w-full items-start gap-3 p-4 text-left"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br font-display text-[13px] font-bold tracking-tight ${style.tile}`}
                >
                  {style.mark}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[15px] font-semibold text-ink-primary">
                      {provider.name}
                    </span>
                    <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-tertiary">
                      {KIND_LABEL[provider.kind] ?? provider.kind}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-ink-secondary">
                    {provider.tagline}
                  </span>
                  <span className="mt-2 flex flex-wrap items-center gap-1">
                    {provider.levels.map((level) => (
                      <span
                        key={level}
                        className="rounded-full bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] text-ink-secondary"
                      >
                        {level}
                      </span>
                    ))}
                    {onStage && (
                      <span className="rounded-full bg-[#142B22] px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wide text-brand-soft">
                        на вашей ступени
                      </span>
                    )}
                  </span>
                </span>
                <span
                  className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 transition-transform ${
                    open ? "rotate-180 bg-[#142B22] text-brand-soft" : "bg-black/15 text-ink-tertiary"
                  }`}
                >
                  <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                </span>
              </button>

              {open && (
                <div className="space-y-3 border-t border-white/[0.06] px-4 pb-4 pt-3">
                  <p className="text-[12px] leading-relaxed text-ink-secondary">
                    {provider.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-ink-secondary">
                    <span className="rounded-full bg-white/[0.05] px-2 py-1">{provider.price}</span>
                    <span className="rounded-full bg-white/[0.05] px-2 py-1">{provider.accent}</span>
                    <span className="rounded-full bg-white/[0.05] px-2 py-1">
                      {provider.best_for}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {provider.modules.map((module) => (
                      <a
                        key={module.id}
                        href={module.url}
                        target="_blank"
                        rel="noreferrer"
                        className="tap-press block rounded-2xl border border-white/[0.06] bg-black/20 p-3 hover:border-[#86C7AE]/25"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] font-medium leading-snug text-ink-primary">
                              {module.title}
                            </span>
                            {module.core && (
                              <span className="rounded bg-[#142B22] px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wide text-brand-soft">
                                основной
                              </span>
                            )}
                          </span>
                          <ExternalLink
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-tertiary"
                            strokeWidth={1.75}
                          />
                        </span>
                        <span className="mt-1 block font-mono text-[9px] uppercase tracking-wide text-ink-tertiary">
                          {module.level} · {module.format}
                        </span>
                        <span className="mt-1.5 block text-[11px] leading-relaxed text-ink-secondary">
                          {module.summary}
                        </span>
                      </a>
                    ))}
                  </div>

                  <p className="text-[10px] leading-relaxed text-ink-tertiary">{provider.note}</p>

                  <a
                    href={provider.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-brand-soft"
                  >
                    Открыть сайт
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                  </a>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
