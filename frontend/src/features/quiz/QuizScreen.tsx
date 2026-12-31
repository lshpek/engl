import { Check, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type { QuizAnswerRequest, QuizAnswerResponse, QuizQuestion, QuizSessionResponse } from "../../shared/types/quiz";
import { CardSkeleton } from "../../shared/ui/SkeletonCard";
import { TopAppBar } from "../../shared/ui/TopAppBar";
import { hapticSuccess, hapticTap, hapticWarning } from "../../shared/utils/haptics";
import { QuizQuestionCard } from "./QuizQuestionCard";
import type { StudyFilter } from "../vault/StudyStartSheet";

interface QuizScreenProps {
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onProgressChanged: () => void;
  onGoToInput: () => void;
  onBack: () => void;
  studyFilter?: StudyFilter | null;
}

interface QuizStats {
  firstAttempts: number;
  firstCorrect: number;
  mistakes: number;
}

export function QuizScreen({ onPlayAudio, onProgressChanged, onGoToInput, onBack, studyFilter = null }: QuizScreenProps) {
  const [limit] = useState(() => {
    if (typeof window === "undefined") return 20;
    const stored = Number(window.localStorage.getItem("bringl_quiz_limit"));
    return [10, 15, 20, 25, 30].includes(stored) ? stored : 20;
  });
  const [queue, setQueue] = useState<QuizQuestion[]>([]);
  const [initialTotal, setInitialTotal] = useState(0);
  const [totalWork, setTotalWork] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [chosen, setChosen] = useState("");
  const [feedback, setFeedback] = useState<QuizAnswerResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedAnswer, setFailedAnswer] = useState<string | null>(null);
  const [stats, setStats] = useState<QuizStats>({ firstAttempts: 0, firstCorrect: 0, mistakes: 0 });
  const abortRef = useRef<AbortController | null>(null);
  const shownAtRef = useRef(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadQuiz = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: String(limit) });
      if (studyFilter) {
        params.set("unit_type", studyFilter.unitType);
        params.set("cefr", studyFilter.cefr);
      }
      const data = await apiGet<QuizSessionResponse>(`/api/v1/fsrs/quiz?${params.toString()}`, {
        signal: controller.signal,
      });
      setQueue(data.questions);
      setInitialTotal(data.questions.length);
      setTotalWork(data.questions.length);
      setFeedback(null);
      setFailedAnswer(null);
      setAnswer("");
      setChosen("");
      setStats({ firstAttempts: 0, firstCorrect: 0, mistakes: 0 });
      shownAtRef.current = Date.now();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Не удалось загрузить тренировку.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [limit, studyFilter]);

  useEffect(() => {
    void loadQuiz();
    return () => abortRef.current?.abort();
  }, [loadQuiz]);

  const current = queue[0] ?? null;

  const submitAnswer = useCallback(
    async (value: string) => {
      if (!current || submitting || feedback) return;
      setSubmitting(true);
      setError(null);
      setFailedAnswer(null);
      const duration = Math.min(600_000, Math.max(200, Date.now() - shownAtRef.current));
      try {
        const res = await apiPost<QuizAnswerRequest, QuizAnswerResponse>("/api/v1/fsrs/quiz/answer", {
          card_id: current.card_id,
          kind: current.kind,
          answer: value,
          review_duration_ms: duration,
          is_retry: current.is_retry,
        });
        setFeedback(res);
        setChosen(value);
        setFailedAnswer(null);
        if (res.correct) hapticSuccess();
        else hapticWarning();
        setStats((prev) => ({
          firstAttempts: prev.firstAttempts + (current.is_retry ? 0 : 1),
          firstCorrect: prev.firstCorrect + (!current.is_retry && res.correct ? 1 : 0),
          mistakes: prev.mistakes + (res.correct ? 0 : 1),
        }));
        if (!res.correct && res.retry_question) {
          const retry = res.retry_question;
          setQueue((prev) => [...prev, retry]);
          setTotalWork((prev) => prev + 1);
        }
        onProgressChanged();
      } catch (err: unknown) {
        setFailedAnswer(value);
        setError(err instanceof Error ? err.message : "Не удалось сохранить ответ.");
      } finally {
        setSubmitting(false);
      }
    },
    [current, feedback, onProgressChanged, submitting],
  );

  const goNext = useCallback(() => {
    if (!feedback) return;
    setQueue((prev) => prev.slice(1));
    setFeedback(null);
    setFailedAnswer(null);
    setAnswer("");
    setChosen("");
    shownAtRef.current = Date.now();
  }, [feedback]);

  useEffect(() => {
    if (current?.kind !== "typing_context" || feedback) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [current?.kind, current?.card_id, feedback]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (feedback && event.key === "Enter" && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [feedback, goNext]);

  const progress = totalWork > 0 ? Math.round(((totalWork - queue.length) / totalWork) * 100) : 0;
  const accuracy = stats.firstAttempts > 0 ? Math.round((stats.firstCorrect / stats.firstAttempts) * 100) : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopAppBar
          title={studyFilter ? "Повторение из словаря" : "Умная тренировка"}
        onBack={onBack}
        rightSlot={
          !loading && current ? (
            <span className="tabular-nums text-xs font-medium text-brand-soft">
              Осталось: {queue.length}
            </span>
          ) : undefined
        }
      />

      {loading && <CardSkeleton />}

      {!loading && error && (
        <div className="mb-3 space-y-3 rounded-card border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-brand-danger">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              if (failedAnswer !== null) {
                setError(null);
                void submitAnswer(failedAnswer);
              } else {
                void loadQuiz();
              }
            }}
            className="btn-secondary inline-flex h-11 items-center rounded-control px-4 text-xs font-medium"
          >
            {failedAnswer !== null ? "Повторить ответ" : "Повторить"}
          </button>
        </div>
      )}

      {!loading && !current && !error && (
        <div className="panel-in surface-l1 my-auto space-y-4 rounded-card p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#146B4E]/24 text-brand-success">
            <Check className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-primary">
            {initialTotal === 0 ? "На сегодня всё повторено" : "Тренировка завершена"}
          </h2>
          {initialTotal > 0 ? (
            <p className="text-sm leading-relaxed text-ink-secondary">
              С первого раза верно: <strong className="text-ink-primary">{stats.firstCorrect} из {stats.firstAttempts}</strong>
              <br />
              Точность: {accuracy}% · ошибок: {stats.mistakes}
            </p>
          ) : (
            <p className="text-sm text-ink-secondary">Следующее повторение придёт по расписанию.</p>
          )}
          <button
            type="button"
            onClick={onGoToInput}
            className="btn-primary flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold"
          >
            Дальше: слушать и читать
          </button>
          {initialTotal > 0 && (
            <button
              type="button"
              onClick={() => void loadQuiz()}
              className="btn-secondary flex h-11 w-full items-center justify-center gap-2 rounded-control text-xs font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} />
              Проверить очередь ещё раз
            </button>
          )}
        </div>
      )}

      {!loading && current && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 pb-3">
          <div className="surface-track h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="surface-fill h-full rounded-full transition-[width] duration-300"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
          <QuizQuestionCard
            current={current}
            answer={answer}
            chosen={chosen}
            feedback={feedback}
            submitting={submitting}
            inputRef={inputRef}
            queueLength={queue.length}
            onAnswerChange={setAnswer}
            onChoice={(option) => {
              hapticTap();
              void submitAnswer(option);
            }}
            onSubmitTyping={() => void submitAnswer(answer)}
            onDontKnow={() => void submitAnswer("")}
            onNext={goNext}
            onPlayFeedback={() => {
              if (!feedback) return;
              const text = current.kind === "choice_translation"
                ? feedback.correct_answer
                : current.prompt.replace("___", feedback.correct_answer);
              onPlayAudio(feedback.audio_path, text);
            }}
          />
        </div>
      )}
    </div>
  );
}
