import { Lightbulb, Volume2 } from "lucide-react";
import type { FSRSQueueCard } from "../../shared/types/mvp";

interface ClozeDisplayProps {
  card: FSRSQueueCard;
  revealed: boolean;
  blindMode?: boolean;
  onPlayAudio: () => void;
}

const POS_RU_MAP: Record<string, string> = {
  noun: "сущ.",
  verb: "глаг.",
  adjective: "прил.",
  adverb: "нареч.",
  preposition: "предл.",
  pronoun: "мест.",
  determiner: "опр.",
  conjunction: "союз",
  interjection: "межд.",
  phrase: "фраза",
};

export function ClozeDisplay({
  card,
  revealed,
  blindMode = false,
  onPlayAudio,
}: ClozeDisplayProps) {
  const parts = card.cloze_sentence_en.split("___");
  const before = parts[0] ?? "";
  const rawAfter = (parts[1] ?? "").replace(/^\s+([,.;!?])/, "$1");
  const punctMatch = rawAfter.match(/^([,.;!?]+)(.*)$/);
  const leadingPunct = punctMatch ? punctMatch[1] : "";
  const restAfter = punctMatch ? punctMatch[2] : rawAfter;
  const posLabel = POS_RU_MAP[card.pos.toLowerCase()] ?? card.pos;

  return (
    <div className="flex min-h-[250px] flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[#142B22] px-2.5 py-0.5 text-[11px] font-medium text-brand-soft ring-1 ring-inset ring-[#86C7AE]/20">
            {card.cefr_level} · {posLabel}
          </span>
          {card.production_ready && (
            <span className="rounded-full bg-[#146B4E]/22 px-2.5 py-0.5 text-[11px] font-medium text-brand-success">
              В речи
            </span>
          )}
          {card.is_leech && (
            <span className="rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-0.5 text-[11px] font-medium text-brand-danger">
              Трудное слово
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onPlayAudio}
          className="btn-secondary touch-manipulation inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control px-3 text-xs font-medium"
        >
          <Volume2 className="h-4 w-4 text-brand-soft" strokeWidth={1.75} />
          <span>Послушать</span>
        </button>
      </div>

      <div className="surface-well flex min-h-[144px] flex-col justify-center rounded-control p-4">
        {blindMode && !revealed ? (
          <div className="space-y-2 py-1 text-center">
            <div className="text-xs font-medium text-brand-warn">
              Скажи эту фразу по-английски
            </div>
            <p className="text-[18px] font-medium leading-[1.5] text-ink-primary">
              {card.sentence_ru}
            </p>
          </div>
        ) : (
          <>
            <p className="text-[19px] font-medium leading-[1.55] text-ink-primary">
              {before}
              <span className="inline-flex items-baseline whitespace-nowrap">
                {revealed ? (
                  <span className="rounded-[6px] bg-[#146B4E]/28 px-2 py-0.5 font-semibold text-brand-soft underline decoration-[#34A882]/60 underline-offset-4">
                    {card.cloze_target}
                  </span>
                ) : (
                  <span className="inline-block min-w-[74px] rounded-[6px] border border-dashed border-[#86C7AE]/35 bg-[#142B22] px-2 py-0.5 text-center text-brand-soft">
                    ···
                  </span>
                )}
                {leadingPunct}
              </span>
              {restAfter}
            </p>
            {revealed ? (
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">{card.sentence_ru}</p>
            ) : (
              <p className="mt-3 text-xs text-ink-tertiary">
                Вспомни слово и нажми «Показать ответ»
              </p>
            )}
          </>
        )}
      </div>

      <div className="reveal-grid" data-open={revealed ? "true" : "false"}>
        <div>
          <div className="surface-active space-y-2 rounded-control p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[15px] font-semibold text-brand-soft">{card.chunk_en}</span>
              {card.ipa && (
                <span className="text-[13px] font-normal tracking-[0.01em] text-ink-secondary">
                  {card.ipa}
                </span>
              )}
            </div>
            <div className="text-sm font-normal text-ink-primary">{card.chunk_ru}</div>
            {card.usage_tip_ru && (
              <p className="flex items-start gap-2 border-t border-white/[0.065] pt-2 text-xs leading-relaxed text-ink-secondary">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-warn" strokeWidth={1.75} />
                <span>{card.usage_tip_ru}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
