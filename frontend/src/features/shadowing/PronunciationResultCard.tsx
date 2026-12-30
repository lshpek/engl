import { useState } from "react";
import type { ShadowingEvaluateResponse, WordPronunciationDetail } from "../../shared/types/shadowing";

interface PronunciationResultCardProps {
  result: ShadowingEvaluateResponse;
  onPlayWord: (word: string) => void;
}

const ERROR_LABEL: Record<string, string> = {
  None: "хорошо",
  Omission: "пропущено",
  Mispronunciation: "звучит не так",
  Insertion: "лишний звук",
  Monotone: "без интонации",
};

function errorLabel(errorType: string): string {
  return ERROR_LABEL[errorType] ?? "можно лучше";
}

function getWordBadgeStyle(item: WordPronunciationDetail): string {
  if (
    item.error_type === "Omission" ||
    item.error_type === "Mispronunciation" ||
    item.accuracy_score < 60
  ) {
    return "border-[var(--danger-border)] bg-[var(--danger-bg)] text-brand-danger";
  }
  if (item.error_type === "Insertion" || item.error_type === "Monotone" || item.accuracy_score < 80) {
    return "border-[#C6A76E]/35 bg-[#C6A76E]/14 text-brand-warn";
  }
  return "border-[#34A882]/35 bg-[#146B4E]/22 text-brand-soft";
}

function verdict(score: number): string {
  if (score >= 80) return "Отлично! Звучишь уверенно.";
  if (score >= 60) return "Хорошо! Ещё немного практики — и станет легче.";
  return "Не переживай: послушай слова и попробуй ещё раз.";
}

export function PronunciationResultCard({ result, onPlayWord }: PronunciationResultCardProps) {
  const [selectedWord, setSelectedWord] = useState<WordPronunciationDetail | null>(null);

  const scoreColor =
    result.pron_score >= 80
      ? "text-brand-success"
      : result.pron_score >= 60
        ? "text-brand-warn"
        : "text-brand-danger";

  return (
    <section className="panel-in surface-l1 space-y-4 rounded-card p-4">
      <div className="space-y-1">
        <span className="text-xs font-medium text-ink-secondary">Как получилось</span>
        <div className={`tabular-nums text-[28px] font-bold tracking-[-0.03em] ${scoreColor}`}>
          {Math.round(result.pron_score)}
          <span className="text-sm font-normal text-ink-tertiary"> из 100</span>
        </div>
        <p className="text-[12px] leading-relaxed text-ink-secondary">{verdict(result.pron_score)}</p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-white/[0.06] rounded-control bg-surface-well py-2.5 text-center">
        <div>
          <div className="text-xs text-ink-tertiary">Слова</div>
          <div className="tabular-nums mt-0.5 text-sm font-semibold text-ink-primary">
            {Math.round(result.accuracy_score)}%
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-tertiary">Темп</div>
          <div className="tabular-nums mt-0.5 text-sm font-semibold text-ink-primary">
            {Math.round(result.fluency_score)}%
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-tertiary">
            {result.prosody_score !== null ? "Интонация" : "Все слова"}
          </div>
          <div className="tabular-nums mt-0.5 text-sm font-semibold text-ink-primary">
            {Math.round(result.prosody_score ?? result.completeness_score)}%
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs text-ink-secondary">
          Нажми на слово, чтобы услышать, как его произносит диктор:
        </div>
        <div className="flex flex-wrap gap-1.5">
          {result.words.map((w, idx) => (
            <button
              key={`${w.word}-${idx}`}
              type="button"
              onClick={() => {
                setSelectedWord(w);
                onPlayWord(w.word);
              }}
              className={`tap-press touch-target min-h-[36px] rounded-control border px-2.5 py-1 text-sm font-medium ${getWordBadgeStyle(w)}`}
            >
              {w.word}
              {w.error_type === "Omission" && (
                <span className="ml-1 text-[11px] opacity-80">(пропущено)</span>
              )}
            </button>
          ))}
        </div>
        <p className="text-[10px] leading-relaxed text-ink-tertiary">
          Зелёные слова — получилось, жёлтые — почти, красные — попробуй ещё раз.
        </p>
      </div>

      {selectedWord && (
        <div className="surface-well space-y-2 rounded-control p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-ink-primary">
              «{selectedWord.word}» ·{" "}
              <span className="tabular-nums">{Math.round(selectedWord.accuracy_score)}%</span>
            </span>
            <span className="text-ink-tertiary">{errorLabel(selectedWord.error_type)}</span>
          </div>
          {selectedWord.phonemes.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] text-ink-tertiary">Звуки слова</div>
              <div className="flex flex-wrap gap-1.5">
                {selectedWord.phonemes.map((ph, i) => (
                  <span
                    key={`${ph.phoneme}-${i}`}
                    className={`tabular-nums rounded-full px-2 py-0.5 text-xs ${
                      ph.accuracy_score >= 75
                        ? "bg-[#146B4E]/24 text-brand-soft"
                        : "bg-[var(--danger-bg)] text-brand-danger"
                    }`}
                  >
                    /{ph.phoneme}/ {Math.round(ph.accuracy_score)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {result.transcript && (
        <p className="text-xs text-ink-tertiary">
          Мы услышали: <span className="italic text-ink-secondary">«{result.transcript}»</span>
        </p>
      )}
    </section>
  );
}
