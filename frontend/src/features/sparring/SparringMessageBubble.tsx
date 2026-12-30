import { Check, Plus, Volume2 } from "lucide-react";
import { useState } from "react";
import type { SparringMessageOut } from "../../shared/types/sparring";
import { errorCategoryLabel } from "../../shared/utils/errorLabels";

interface SparringMessageBubbleProps {
  message: SparringMessageOut;
  hideTutorText: boolean;
  suppressInlineErrors?: boolean;
  promotedGapIds: number[];
  promotingGapId: number | null;
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onPromoteGap: (gapId: number) => void;
}

export function SparringMessageBubble({
  message,
  hideTutorText,
  suppressInlineErrors = false,
  promotedGapIds,
  promotingGapId,
  onPlayAudio,
  onPromoteGap,
}: SparringMessageBubbleProps) {
  const [revealedLocally, setRevealedLocally] = useState(false);
  const isAssistant = message.role === "assistant";
  const shouldBlur = isAssistant && hideTutorText && !revealedLocally;
  const crit = message.critical_error;
  const gapId = crit?.gap_id ?? null;
  const isPromoted =
    crit?.promoted_to_card_id !== null && crit?.promoted_to_card_id !== undefined
      ? true
      : gapId !== null && promotedGapIds.includes(gapId);

  return (
    <div className={`panel-in flex flex-col ${isAssistant ? "items-start" : "items-end"}`}>
      <div
        className={`max-w-[88%] rounded-[18px] px-3.5 py-2.5 text-[15px] leading-[1.5] ${
          isAssistant
            ? "surface-l1 rounded-tl-[6px] text-ink-primary"
            : "rounded-tr-[6px] border border-[#86C7AE]/20 bg-gradient-to-b from-[#146B4E] to-[#0D533C] text-[#F2F8F5]"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <p
            onClick={() => {
              if (shouldBlur) setRevealedLocally(true);
            }}
            className={shouldBlur ? "cursor-pointer select-none blur-sm" : undefined}
          >
            {message.content_text}
          </p>
          {isAssistant && (
            <button
              type="button"
              onClick={() => onPlayAudio(message.audio_path, message.content_text)}
              className="tap-press -mr-2 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-brand-soft hover:bg-white/[0.06]"
              aria-label="Послушать реплику"
            >
              <Volume2 className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
        {shouldBlur && (
          <button
            type="button"
            onClick={() => setRevealedLocally(true)}
            className="touch-target mt-1.5 text-xs font-medium text-brand-warn underline underline-offset-4"
          >
            Показать текст
          </button>
        )}
      </div>

      {crit && !suppressInlineErrors && (
        <div className="mt-2 max-w-[88%] space-y-1.5 rounded-card border border-[#C6A76E]/28 bg-[#C6A76E]/10 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-brand-warn">Лучше сказать:</span>
            <span className="rounded-full bg-surface-well px-2 py-0.5 text-[11px] text-ink-secondary">
              {errorCategoryLabel(crit.error_category)}
            </span>
          </div>
          <p className="text-[13px] font-medium text-brand-soft">«{crit.natural_recast}»</p>
          <p className="leading-relaxed text-ink-secondary">{crit.rule_ru}</p>
          {gapId !== null && (
            <div className="pt-1">
              <button
                type="button"
                disabled={isPromoted || promotingGapId === gapId}
                onClick={() => onPromoteGap(gapId)}
                className={`tap-press touch-target inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-xs font-medium ${
                  isPromoted ? "bg-[#146B4E]/24 text-brand-success" : "surface-active text-brand-soft"
                }`}
              >
                {isPromoted ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Уже в словах</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>{promotingGapId === gapId ? "Добавляем..." : "Добавить в слова"}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
