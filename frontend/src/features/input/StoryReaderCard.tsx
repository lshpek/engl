import { Play, Square } from "lucide-react";
import { Fragment } from "react";
import type { UnitLexiconOut } from "../../shared/types/mvp";

export interface StoryToken {
  word: string;
  start: number;
  end: number;
}

interface StoryReaderCardProps {
  tokens: StoryToken[];
  translation: string;
  wordToLexMap: Map<string, UnitLexiconOut>;
  isPlaying: boolean;
  currentTime: number;
  rate: number;
  showTranslation: boolean;
  tappedIdx: number | null;
  onToggleAudio: () => void;
  onChangeRate: (rate: number) => void;
  onToggleTranslation: () => void;
  onWordClick: (rawWord: string, idx: number) => void;
}

const SPEEDS = [
  { value: 0.85, label: "Медленно" },
  { value: 1.0, label: "Обычно" },
];

export function StoryReaderCard({
  tokens,
  translation,
  wordToLexMap,
  isPlaying,
  currentTime,
  rate,
  showTranslation,
  tappedIdx,
  onToggleAudio,
  onChangeRate,
  onToggleTranslation,
  onWordClick,
}: StoryReaderCardProps) {
  return (
    <section className="surface-l1 space-y-4 rounded-card p-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleAudio}
          className={`touch-target touch-manipulation inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-control text-[13px] font-semibold ${
            isPlaying ? "record-btn-active" : "btn-primary"
          }`}
        >
          {isPlaying ? (
            <>
              <Square className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Остановить</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Слушать историю</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleTranslation}
          aria-pressed={showTranslation}
          className={`tap-press touch-target h-11 shrink-0 whitespace-nowrap rounded-control px-3 text-xs font-medium ${
            showTranslation ? "surface-active text-brand-soft" : "bg-surface-l2 text-ink-secondary"
          }`}
        >
          {showTranslation ? "Скрыть перевод" : "Перевод"}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
          Скорость
        </span>
        <div className="flex gap-1.5">
          {SPEEDS.map((speed) => (
            <button
              key={speed.value}
              type="button"
              onClick={() => onChangeRate(speed.value)}
              aria-pressed={rate === speed.value}
              className={`tap-press touch-target h-9 rounded-control px-3 text-xs font-medium ${
                rate === speed.value
                  ? "surface-active text-ink-primary"
                  : "bg-surface-l2 text-ink-secondary"
              }`}
            >
              {speed.label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-[17px] font-normal leading-[1.72] text-[#E6EEEA]">
        {tokens.map((tok, idx) => {
          const clean = tok.word.replace(/[^a-zA-Z']/g, "").toLowerCase();
          const isTarget = wordToLexMap.has(clean);
          const isKaraoke =
            isPlaying && tok.start >= 0 && currentTime >= tok.start && currentTime <= tok.end;
          const isHighlighted = isKaraoke || tappedIdx === idx;
          return (
            <Fragment key={`${tok.word}-${idx}`}>
              <button
                type="button"
                onClick={() => onWordClick(tok.word, idx)}
                className={`inline rounded-[5px] px-0.5 text-left transition-colors ${
                  isHighlighted ? "bg-[#146B4E]/38 text-ink-primary" : "hover:bg-white/[0.06]"
                } ${
                  isTarget
                    ? "underline decoration-[#34A882]/65 decoration-dashed underline-offset-4"
                    : ""
                }`}
              >
                {tok.word}
              </button>{" "}
            </Fragment>
          );
        })}
      </p>

      <p className="text-[11px] leading-relaxed text-ink-tertiary">
        Нажми на слово — услышишь его. Слова с пунктиром можно открыть и добавить в слова.
      </p>

      {showTranslation && (
        <p className="border-t border-white/[0.065] pt-3 text-sm leading-relaxed text-ink-secondary">
          {translation}
        </p>
      )}
    </section>
  );
}
