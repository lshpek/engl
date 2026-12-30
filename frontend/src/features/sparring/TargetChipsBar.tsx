import { Check, Eye, EyeOff } from "lucide-react";
import type { TargetChunkChip } from "../../shared/types/sparring";

interface TargetChipsBarProps {
  scenarioTitle: string;
  userGoalRu: string;
  cefrLevel: string;
  turnCount: number;
  maxTurns: number;
  targets: TargetChunkChip[];
  hideTutorText: boolean;
  onToggleHideTutorText: () => void;
}

function pluralTargetPhrases(n: number): string {
  const m100 = Math.abs(n) % 100;
  const m10 = m100 % 10;
  if (m100 >= 11 && m100 <= 14) return `${n} нужных фраз`;
  if (m10 === 1) return `${n} нужную фразу`;
  if (m10 >= 2 && m10 <= 4) return `${n} нужные фразы`;
  return `${n} нужных фраз`;
}

export function TargetChipsBar({
  scenarioTitle,
  userGoalRu,
  cefrLevel,
  turnCount,
  maxTurns,
  targets,
  hideTutorText,
  onToggleHideTutorText,
}: TargetChipsBarProps) {
  const usedCount = targets.filter((t) => t.used).length;
  const answerNumber = Math.min(turnCount + 1, maxTurns);
  const syncedGoal =
    targets.length > 0
      ? userGoalRu.replace(
          /\d+\s+целев(?:ую|ые|ых)\s+фраз(?:у|ы)?/i,
          pluralTargetPhrases(targets.length)
        )
      : userGoalRu;

  return (
    <section className="surface-l1 shrink-0 space-y-2.5 rounded-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="rounded-full bg-[#142B22] px-2 py-0.5 text-[10px] font-medium text-brand-soft">
              Уровень {cefrLevel}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-wide text-ink-secondary">
              Ответ {answerNumber} из {maxTurns}
            </span>
          </div>
          <h2 className="mt-1 truncate text-sm font-semibold text-ink-primary">{scenarioTitle}</h2>
          <p className="mt-0.5 line-clamp-3 text-[11px] leading-snug text-ink-secondary">
            Задача: {syncedGoal}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleHideTutorText}
          aria-pressed={hideTutorText}
          className={`tap-press touch-target touch-manipulation inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control px-2.5 text-xs font-medium ${
            hideTutorText
              ? "border border-[#C6A76E]/35 bg-[#C6A76E]/12 text-brand-warn"
              : "btn-secondary text-ink-secondary"
          }`}
        >
          {hideTutorText ? (
            <>
              <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Показать текст</span>
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Скрыть текст</span>
            </>
          )}
        </button>
      </div>

      {targets.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] text-ink-tertiary">
            <span>Используй эти фразы в ответе:</span>
            <span className="font-medium text-brand-success">
              {usedCount} из {targets.length}
            </span>
          </div>
          <div className="no-scrollbar scroll-fade-x flex gap-1.5 overflow-x-auto pr-5">
            {targets.map((chip) => (
              <div
                key={chip.lexicon_item_id}
                title={chip.chunk_ru}
                className={`inline-flex shrink-0 flex-col items-start gap-0.5 rounded-control border px-2.5 py-1.5 text-left transition-colors ${
                  chip.used
                    ? "border-[#34A882]/35 bg-[#146B4E]/22 text-brand-soft"
                    : "border-white/[0.08] bg-surface-l2 text-ink-primary"
                }`}
              >
                <span className="flex items-center gap-1 text-xs font-medium">
                  {chip.used && <Check className="h-3 w-3 text-brand-success" strokeWidth={2.25} />}
                  <span className={chip.used ? "line-through decoration-[#34A882]/70" : ""}>
                    {chip.chunk_en}
                  </span>
                </span>
                <span className="text-[10px] leading-tight text-ink-tertiary">{chip.chunk_ru}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
