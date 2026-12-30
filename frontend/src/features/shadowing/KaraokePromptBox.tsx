import { Repeat, Square, Volume2 } from "lucide-react";
import type { WordTimestamp } from "../../shared/types/mvp";
import type { ShadowingItem } from "./shadowingItems";

export type HamadaStep = "listen" | "karaoke" | "record";

interface KaraokePromptBoxProps {
  item: ShadowingItem;
  timestamps: WordTimestamp[] | null;
  step: HamadaStep;
  isPlaying: boolean;
  currentTime: number;
  rate: number;
  loop: boolean;
  onChangeStep: (step: HamadaStep) => void;
  onChangeRate: (rate: number) => void;
  onToggleLoop: () => void;
  onTogglePlay: () => void;
}

export function KaraokePromptBox({
  item,
  timestamps,
  step,
  isPlaying,
  currentTime,
  rate,
  loop,
  onChangeStep,
  onChangeRate,
  onToggleLoop,
  onTogglePlay,
}: KaraokePromptBoxProps) {
  const steps: Array<{ id: HamadaStep; label: string }> = [
    { id: "listen", label: "1. Слушать" },
    { id: "karaoke", label: "2. Повторять" },
    { id: "record", label: "3. Записать" },
  ];

  const resolvedTs = timestamps && timestamps.length > 0 ? timestamps : item.timestamps;
  const hasRealTs = Boolean(resolvedTs && resolvedTs.length > 0);
  const words = item.textEn.split(/\s+/).filter(Boolean);

  return (
    <div className="surface-l1 space-y-4 rounded-card p-4">
      <div className="surface-track grid grid-cols-3 gap-1 rounded-control p-1">
        {steps.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onChangeStep(s.id)}
            className={`tap-press touch-target h-9 rounded-[9px] text-xs font-medium ${
              step === s.id
                ? "surface-active text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="truncate rounded-full bg-[#142B22] px-2.5 py-1 text-xs font-medium text-brand-soft">
          {item.chunkLabel}
        </span>
        <button
          type="button"
          onClick={onToggleLoop}
          aria-pressed={loop}
          title="Повторять фразу по кругу"
          className={`tap-press touch-target inline-flex h-9 items-center gap-1 rounded-control px-2.5 text-xs font-medium ${
            loop ? "surface-active text-brand-soft" : "bg-surface-l2 text-ink-secondary"
          }`}
        >
          <Repeat className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Повтор</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
          Скорость
        </span>
        <div className="flex gap-1.5">
          {[
            { value: 0.85, label: "Медленно" },
            { value: 1.0, label: "Обычно" },
          ].map((speed) => (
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

      <div className="surface-well space-y-3 rounded-control p-4">
        <p className="text-[19px] font-medium leading-[1.6] text-ink-primary">
          {hasRealTs && resolvedTs
            ? resolvedTs.map((tok, i) => {
                const active = isPlaying && currentTime >= tok.start && currentTime <= tok.end;
                return (
                  <span key={`${tok.word}-${i}`}>
                    <span
                      className={`rounded-[5px] px-0.5 transition-colors ${
                        active ? "bg-[#146B4E]/38 text-ink-primary" : ""
                      }`}
                    >
                      {tok.word}
                    </span>{" "}
                  </span>
                );
              })
            : words.join(" ")}
        </p>

        {step === "listen" && (
          <p className="border-t border-white/[0.065] pt-2.5 text-sm text-ink-secondary">
            {item.textRu}
          </p>
        )}

        {step === "karaoke" && (
          <div className="space-y-1.5 border-t border-white/[0.065] pt-2.5">
            <p className="text-xs text-brand-soft">
              {hasRealTs
                ? "Говори вместе с диктором. Попробуй повторить ритм и интонацию."
                : "Включи запись диктора и повторяй вслух в её темпе."}
            </p>
            {isPlaying && !hasRealTs && (
              <div className="surface-track h-1 w-full overflow-hidden rounded-full">
                <div className="shimmer h-full w-full rounded-full" />
              </div>
            )}
          </div>
        )}

        {step === "record" && (
          <p className="border-t border-white/[0.065] pt-2.5 text-xs text-brand-success">
            Запиши свой голос в обычном темпе — проверим слова и окончания.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onTogglePlay}
        className="btn-secondary touch-manipulation flex h-11 w-full items-center justify-center gap-2 rounded-control text-xs font-medium"
      >
        {isPlaying ? (
          <>
            <Square className="h-4 w-4 text-brand-soft" strokeWidth={1.75} />
            <span>Остановить</span>
          </>
        ) : loop ? (
          <>
            <Repeat className="h-4 w-4 text-brand-soft" strokeWidth={1.75} />
            <span>Слушать по кругу</span>
          </>
        ) : (
          <>
            <Volume2 className="h-4 w-4 text-brand-soft" strokeWidth={1.75} />
            <span>Послушать диктора</span>
          </>
        )}
      </button>
    </div>
  );
}
