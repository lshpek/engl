import { Check, ChevronRight, HelpCircle, Volume2, X } from "lucide-react";
import type { RefObject } from "react";
import type { QuizAnswerResponse, QuizQuestion } from "../../shared/types/quiz";

interface QuizQuestionCardProps {
  current: QuizQuestion;
  answer: string;
  chosen: string;
  feedback: QuizAnswerResponse | null;
  submitting: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  queueLength: number;
  onAnswerChange: (value: string) => void;
  onChoice: (option: string) => void;
  onSubmitTyping: () => void;
  onDontKnow: () => void;
  onNext: () => void;
  onPlayFeedback: () => void;
}

const KIND_LABELS: Record<QuizQuestion["kind"], string> = {
  choice_meaning: "Значение · выбор",
  choice_context: "Контекст · выбор",
  choice_translation: "Перевод · выбор",
  typing_context: "Контекст · ввод",
};

function PromptText({ text }: { text: string }) {
  const parts = text.split("___");
  return (
    <>
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 && (
            <span className="mx-1 inline-block min-w-[62px] rounded-md border-b-2 border-brand-soft/70 bg-[#146B4E]/24 px-2 text-center text-brand-soft">
              _____ 
            </span>
          )}
        </span>
      ))}
    </>
  );
}

export function QuizQuestionCard({
  current,
  answer,
  chosen,
  feedback,
  submitting,
  inputRef,
  queueLength,
  onAnswerChange,
  onChoice,
  onSubmitTyping,
  onDontKnow,
  onNext,
  onPlayFeedback,
}: QuizQuestionCardProps) {
  return (
    <>
      <div className="surface-l1 rounded-card p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#146B4E]/22 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-brand-soft">
            {KIND_LABELS[current.kind]}
          </span>
          <span className="font-mono text-[10px] text-ink-tertiary">
            {current.cefr_level} · {current.pos}
          </span>
        </div>

        <p className="mt-5 text-[19px] leading-snug tracking-[-0.01em] text-ink-primary">
          <PromptText text={current.prompt} />
        </p>
        {current.prompt_ru && (
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{current.prompt_ru}</p>
        )}
        {current.hint && (
          <p className="mt-4 text-[11px] leading-relaxed text-ink-tertiary">{current.hint}</p>
        )}
      </div>

      {current.kind === "typing_context" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmitTyping();
          }}
          className="space-y-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={answer}
            onChange={(event) => onAnswerChange(event.target.value)}
            disabled={Boolean(feedback) || submitting}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Напиши по-английски"
            aria-label="Ответ"
            className="surface-well h-12 w-full rounded-control px-4 text-base text-ink-primary placeholder:text-ink-tertiary disabled:opacity-70"
          />
          <button
            type="submit"
            disabled={Boolean(feedback) || submitting || !answer.trim()}
            className="btn-primary flex h-12 w-full items-center justify-center rounded-control text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? "Проверяем..." : "Проверить"}
          </button>
          {!feedback && (
            <button
              type="button"
              onClick={onDontKnow}
              disabled={submitting}
              className="tap-press flex h-9 w-full items-center justify-center gap-1.5 text-xs text-ink-tertiary disabled:opacity-50"
            >
              <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.8} />
              Не знаю — показать ответ
            </button>
          )}
        </form>
      ) : (
        <div className="grid gap-2">
          {current.options.map((option) => {
            const isCorrect = Boolean(feedback) && option === feedback?.correct_answer;
            const isWrong = Boolean(feedback) && !feedback?.correct && option === chosen;
            return (
              <button
                key={option}
                type="button"
                disabled={Boolean(feedback) || submitting}
                onClick={() => onChoice(option)}
                className={`tap-press touch-manipulation flex min-h-[52px] w-full items-center justify-between gap-3 rounded-control border px-4 py-3 text-left text-sm transition disabled:cursor-default ${
                  isCorrect
                    ? "border-[#34A882]/70 bg-[#146B4E]/28 text-ink-primary"
                    : isWrong
                      ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-brand-danger"
                      : "border-white/[0.08] bg-surface-l1 text-ink-primary hover:bg-white/[0.06]"
                }`}
              >
                <span>{option}</span>
                {isCorrect && <Check className="h-4 w-4 shrink-0 text-brand-success" strokeWidth={2.2} />}
                {isWrong && <X className="h-4 w-4 shrink-0" strokeWidth={2.2} />}
              </button>
            );
          })}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-card border p-4 ${
            feedback.correct
              ? "border-[#34A882]/45 bg-[#146B4E]/18"
              : "border-[var(--danger-border)] bg-[var(--danger-bg)]"
          }`}
        >
          <p className={`flex items-center gap-2 text-sm font-semibold ${feedback.correct ? "text-brand-success" : "text-brand-danger"}`}>
            {feedback.correct ? <Check className="h-4 w-4" strokeWidth={2.2} /> : <X className="h-4 w-4" strokeWidth={2.2} />}
            {feedback.correct ? "Верно" : "Неверно"}
          </p>
          {!feedback.correct && (
            <p className="mt-2 text-sm text-ink-primary">
              Правильно: <strong className="text-brand-soft">{feedback.correct_answer}</strong>
            </p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
            {feedback.headword} · {feedback.chunk_ru}
            {feedback.usage_tip_ru ? ` · ${feedback.usage_tip_ru}` : ""}
          </p>
          <button
            type="button"
            onClick={onPlayFeedback}
            className="tap-press touch-target mt-2 inline-flex h-9 items-center gap-2 rounded-control bg-surface-l2 px-3 text-xs text-ink-secondary"
          >
            <Volume2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            Послушать ответ
          </button>
          {!feedback.correct && feedback.retry_question && (
            <p className="mt-2 text-[11px] leading-relaxed text-ink-tertiary">
              Это слово вернётся в конце тренировки — ещё один короткий подход.
            </p>
          )}
          <button
            type="button"
            onClick={onNext}
            className="btn-primary touch-manipulation mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-control text-sm font-semibold"
          >
            {queueLength <= 1 ? "Завершить" : "Дальше"}
            <ChevronRight className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      )}
    </>
  );
}
