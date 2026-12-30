import { ChevronDown } from "lucide-react";
import type { VaultOverviewResponse } from "../../shared/types/vault";
import { errorCategoryLabel } from "../../shared/utils/errorLabels";

export function VaultMetricsPanel({ overview }: { overview: VaultOverviewResponse }) {
  const passive = overview.passive_count;
  const active = overview.active_count;
  const s21 = overview.stable_21d_count ?? 0;
  const s90 = overview.stable_90d_count ?? 0;
  const wpm = overview.estimated_wpm ?? null;
  const density = overview.error_density_per_100_words ?? 0;
  const hasProgress = passive + active > 0;

  return (
    <section className="app-hero relative overflow-hidden rounded-[26px] p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-1 -top-7 select-none font-display text-[126px] leading-none tracking-[-0.08em] text-white/[0.045]"
      >
        {overview.cefr_level}
      </div>

      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-[#F2C879]">
          Твой запас слов
        </p>
        <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-secondary">
          уровень {overview.cefr_level}
        </span>
      </div>

      <h2 className="mt-5 font-display text-[28px] leading-[1.05] tracking-[-0.01em] text-ink-primary">
        Слова, которые уже с тобой
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
        {hasProgress
          ? `Ты уже узнаёшь ${passive} и говоришь ${active}. Продолжай — и цифры будут расти.`
          : "Здесь собраны слова и фразы из твоих историй. Нажми на любую — услышишь, как она звучит."}
      </p>

      <div className="mt-4 grid grid-cols-3 divide-x divide-white/[0.08] border-y border-white/[0.08] py-3 text-center">
        <div className="px-1" title="Сколько слов и фраз уже есть в словаре">
          <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-tertiary">
            Всего
          </div>
          <div className="tabular-nums mt-1 text-lg font-semibold text-ink-primary">
            {overview.total_lexicon}
          </div>
        </div>
        <div
          className="px-1"
          title="Узнаю: понимаю, когда слышу или читаю"
          aria-label="Узнаю: понимаю, когда слышу или читаю"
        >
          <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-tertiary">
            Узнаю
          </div>
          <div className="tabular-nums mt-1 text-lg font-semibold text-[#E5CFA3]">{passive}</div>
        </div>
        <div
          className="px-1"
          title="Говорю: использую сам в речи"
          aria-label="Говорю: использую сам в речи"
        >
          <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-tertiary">
            Говорю
          </div>
          <div className="tabular-nums mt-1 text-lg font-semibold text-brand-success">{active}</div>
        </div>
      </div>

      {overview.top_error_categories.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-ink-tertiary">Что стоит подтянуть:</span>
          {overview.top_error_categories.map((cat) => (
            <span
              key={cat.category}
              className="tabular-nums rounded-full bg-[#C6A76E]/12 px-2.5 py-0.5 text-[11px] text-brand-warn"
            >
              {errorCategoryLabel(cat.category)} · {cat.count}
            </span>
          ))}
        </div>
      )}

      <details className="group mt-4 border-t border-white/[0.08] pt-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-medium text-ink-secondary [&::-webkit-details-marker]:hidden">
          <span>Подробные цифры</span>
          <ChevronDown
            className="h-3.5 w-3.5 text-ink-tertiary transition-transform group-open:rotate-180"
            strokeWidth={1.75}
          />
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-control border border-white/[0.06] bg-black/15 px-3 py-2">
            <div className="text-ink-tertiary">Помнишь уже 3 недели</div>
            <div className="tabular-nums mt-0.5 font-semibold text-ink-primary">{s21}</div>
          </div>
          <div className="rounded-control border border-white/[0.06] bg-black/15 px-3 py-2">
            <div className="text-ink-tertiary">Помнишь уже 3 месяца</div>
            <div className="tabular-nums mt-0.5 font-semibold text-ink-primary">{s90}</div>
          </div>
          <div className="rounded-control border border-white/[0.06] bg-black/15 px-3 py-2">
            <div className="text-ink-tertiary">Скорость речи</div>
            <div className="tabular-nums mt-0.5 font-semibold text-brand-soft">
              {wpm !== null ? `${wpm} слов/мин` : "—"}
            </div>
          </div>
          <div
            className="rounded-control border border-white/[0.06] bg-black/15 px-3 py-2"
            title="Среднее число ошибок в речи на 100 слов"
          >
            <div className="text-ink-tertiary">Ошибок на 100 слов</div>
            <div className="tabular-nums mt-0.5 font-semibold text-brand-warn">
              {density.toFixed(1)}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
