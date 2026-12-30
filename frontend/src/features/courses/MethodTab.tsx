import { ChevronDown, ExternalLink } from "lucide-react";
import type { CourseOverview } from "../../shared/types/courses";

const STRAND_COLORS = ["#8FD0FF", "#F4B5D0", "#F2C879", "#86C7AE"];

function formatDate(iso: string): string {
  const parts = iso.split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : iso;
}

export function MethodTab({ overview }: { overview: CourseOverview }) {
  const ring = overview.strands
    .map((_, index) => {
      const start = index * 25;
      return `${STRAND_COLORS[index % STRAND_COLORS.length]} ${start}% ${start + 25}%`;
    })
    .join(", ");

  return (
    <div className="panel-in space-y-6">
      <header className="space-y-1.5">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
          Как это работает
        </p>
        <h2 className="font-display text-[30px] leading-[1.02] tracking-[-0.01em] text-ink-primary">
          Не «пройти курс»,
          <br />
          а построить язык.
        </h2>
        <p className="text-[11px] leading-relaxed text-ink-secondary">
          Каждую неделю время делится между четырьмя опорами примерно поровну. Внешние курсы и
          BBC дают материал, приложение — цикл практики и обратной связи.
        </p>
      </header>

      <section className="surface-l1 space-y-4 rounded-[26px] p-4">
        <div className="flex items-center gap-4">
          <div
            className="course-glow relative h-[118px] w-[118px] shrink-0 rounded-full p-[7px]"
            style={{ background: `conic-gradient(${ring})` }}
            aria-hidden="true"
          >
            <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[#0B1410]">
              <span className="font-display text-[27px] leading-none text-ink-primary">4 × 25</span>
              <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
                % времени
              </span>
            </div>
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-[22px] leading-[1.08] text-ink-primary">
              Четыре опоры
              <br />
              каждой недели
            </h3>
            <p className="mt-2 text-[10px] leading-relaxed text-ink-tertiary">
              Метод Пола Нейшена: примерно поровну времени на понимание, речь, форму и скорость.
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/[0.06] pt-3">
          {overview.strands.map((strand, index) => (
            <div key={strand.id} className="flex gap-2.5">
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: STRAND_COLORS[index % STRAND_COLORS.length] }}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[13px] font-medium text-ink-primary">{strand.title}</span>
                  <span className="font-mono text-[10px] text-ink-tertiary">{strand.app}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                  {strand.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <header className="px-1">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Что помогает
          </p>
          <h2 className="mt-1.5 font-display text-[27px] leading-none text-ink-primary">
            Что именно работает
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
            Каждый приём уже встроен в конкретный тренажёр Bringl. Нажмите, чтобы увидеть, как это
            работает и почему помогает.
          </p>
        </header>

        <div className="space-y-2">
          {overview.methods.map((method, index) => (
            <details key={method.id} className="group surface-l1 overflow-hidden rounded-[20px]">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                <span className="font-display text-[26px] leading-none text-[#F2C879]/80">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium leading-snug text-ink-primary">
                    {method.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">
                    {method.summary}
                  </span>
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-ink-tertiary transition-transform group-open:rotate-180"
                  strokeWidth={1.75}
                />
              </summary>
              <div className="border-t border-white/[0.06] px-4 pb-4 pt-3">
                <p className="text-[12px] leading-relaxed text-ink-secondary">{method.body}</p>
                <p className="mt-3 inline-flex rounded-full bg-[#142B22] px-2.5 py-1 text-[10px] font-medium text-brand-soft">
                  В приложении: {method.app}
                </p>
                <p className="mt-3 text-[10px] leading-relaxed text-ink-tertiary">
                  {method.source_url ? (
                    <a
                      href={method.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-white/20 underline-offset-2"
                    >
                      {method.source}
                    </a>
                  ) : (
                    method.source
                  )}
                </p>
              </div>
            </details>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <header className="px-1">
          <h2 className="font-display text-[23px] leading-none text-ink-primary">
            Источники и проверка
          </h2>
          <p className="mt-1.5 text-[10px] leading-relaxed text-ink-tertiary">
            Официальные страницы курсов и методические публикации. Каталог v{overview.version} ·
            проверено {formatDate(overview.verified_on)}.
          </p>
        </header>
        <div className="surface-l1 divide-y divide-white/[0.06] overflow-hidden rounded-[22px]">
          {overview.sources.map((source) => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="tap-press flex items-start gap-3 px-4 py-3 hover:bg-white/[0.03]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-medium leading-snug text-ink-primary">
                  {source.title}
                </span>
                <span className="mt-0.5 block text-[10px] leading-relaxed text-ink-tertiary">
                  {source.note}
                </span>
              </span>
              <ExternalLink
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-tertiary"
                strokeWidth={1.75}
              />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
