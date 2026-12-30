import { Flame, SlidersHorizontal } from "lucide-react";
import type { QuestTodayResponse } from "../../shared/types/mvp";

interface QuestHeaderProps {
  quest: QuestTodayResponse;
  onOpenSettings?: () => void;
}

export function QuestHeader({ quest, onOpenSettings }: QuestHeaderProps) {
  const allDone =
    (quest.fsrs_done || quest.due_cards_count === 0) &&
    quest.input_done &&
    quest.shadowing_done &&
    quest.sparring_done;
  const hasStreak = quest.streak_days > 0;

  return (
    <div className="space-y-2">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-ink-tertiary">
            Твой день
          </p>
          <h1 className="mt-1.5 font-display text-[36px] leading-none tracking-[-0.02em] text-ink-primary">
            Сегодня
          </h1>
        </div>

        <div className="mt-1 flex items-center gap-1.5">
          <span className="rounded-full border border-white/10 bg-surface-l1 px-3 py-2 font-mono text-[10px] text-ink-secondary">
            уровень <span className="text-brand-soft">{quest.cefr_level}</span>
          </span>
          <span
            className="surface-l1 inline-flex h-9 items-center gap-1 rounded-full px-2.5"
            aria-label={`Серия ${quest.streak_days} дней`}
            title="Сколько дней подряд ты занимаешься"
          >
            <Flame
              className={`h-4 w-4 ${hasStreak ? "text-brand-warn" : "text-ink-tertiary"}`}
              strokeWidth={1.75}
            />
            <span
              className={`tabular-nums text-xs font-semibold ${
                hasStreak ? "text-brand-warn" : "text-ink-secondary"
              }`}
            >
              {quest.streak_days}
            </span>
          </span>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Настройки обучения"
              className="tap-press surface-l1 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:text-ink-primary"
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </header>

      <p className="text-[11px] leading-relaxed text-ink-secondary">
        {allDone
          ? "На сегодня всё готово. Можно закрепить результат или просто отдохнуть."
          : "Четыре небольших шага — и день засчитан. Начни с того, что важнее."}
      </p>
    </div>
  );
}
