import { Check, Compass, X } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type {
  PlacementAnswer,
  PlacementLevel,
  PlacementQuestion,
  PlacementQuestionsResponse,
  PlacementResult,
} from "../../shared/types/placement";
import { ModalPortal } from "../../shared/ui/ModalPortal";
import { placementSkillLabel } from "./skillLabels";

interface PlacementTestSheetProps {
  onClose: () => void;
  onApplied: (level: PlacementLevel) => void;
}

export function PlacementTestSheet({ onClose, onApplied }: PlacementTestSheetProps) {
  const [questions, setQuestions] = useState<PlacementQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<PlacementQuestionsResponse>("/api/v1/placement/questions", { signal: controller.signal })
      .then((res) => {
        setQuestions(res.questions);
        setError(null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Не удалось загрузить тест.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const current = questions[index] ?? null;
  const answeredCount = Object.keys(answers).length;
  const progressPct = questions.length > 0 ? Math.round(((index + 1) / questions.length) * 100) : 0;

  const submitAnswers = async (applyLevel: boolean) => {
    setSubmitting(true);
    setError(null);
    const payload: { answers: PlacementAnswer[]; apply_level: boolean } = {
      answers: questions.map((q) => ({
        question_id: q.id,
        selected_index: answers[q.id] ?? 0,
      })),
      apply_level: applyLevel,
    };
    try {
      const res = await apiPost<typeof payload, PlacementResult>("/api/v1/placement/submit", payload);
      setResult(res);
      if (applyLevel && res.applied) {
        onApplied(res.recommended_level);
      }
    } catch {
      setError("Ошибка проверки. Попробуй ещё раз.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Диагностика уровня английского"
        onClick={onClose}
        className="fade-in fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="sheet-up surface-l1 flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-[26px]"
        >
          <header className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-brand-soft" strokeWidth={1.8} />
              <h2 className="text-sm font-semibold text-ink-primary">
                Диагностика уровня{questions.length > 0 ? ` · ${questions.length}` : ""}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть диагностику"
              className="tap-press inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </header>

          {!loading && !result && questions.length > 0 && (
            <div className="h-1 w-full bg-surface-well">
              <div
                className="h-full bg-brand-soft transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
            {loading && <p className="py-8 text-center text-xs text-ink-secondary">Загружаем вопросы…</p>}
            {error && <p className="text-xs text-brand-danger">{error}</p>}

            {!loading && !result && current && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                  <span>
                    Вопрос {index + 1}/{questions.length} · Отвечено {answeredCount}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-ink-secondary">
                      {placementSkillLabel(current.skill)}
                    </span>
                    <span className="rounded-full bg-[#142B22] px-2 py-0.5 text-brand-soft">
                      {current.level}
                    </span>
                  </span>
                </div>

                <div className="surface-well space-y-2 rounded-control p-3.5">
                  <p className="text-xs text-ink-secondary">{current.prompt_ru}</p>
                  {current.prompt_en && (
                    <p className="text-base font-medium text-ink-primary">{current.prompt_en}</p>
                  )}
                </div>

                <div className="space-y-2">
                  {current.options.map((opt, optIdx) => {
                    const selected = answers[current.id] === optIdx;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: optIdx }))}
                        className={`tap-press flex min-h-[46px] w-full items-center justify-between rounded-control border px-3.5 py-2 text-left text-sm ${
                          selected
                            ? "surface-active text-ink-primary"
                            : "border-white/[0.08] bg-surface-l2 text-ink-secondary"
                        }`}
                      >
                        <span>{opt}</span>
                        {selected && <Check className="h-4 w-4 shrink-0 text-brand-soft" strokeWidth={2.2} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {result && (
              <div className="space-y-4">
                <div className="surface-active rounded-card p-4 text-center">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-brand-soft">
                    Рекомендованный старт
                  </div>
                  <div className="mt-1 font-display text-[40px] leading-none text-ink-primary">
                    {result.recommended_level}
                  </div>
                  <p className="mt-2 text-xs text-ink-secondary">
                    {result.score} из {result.total} ({Math.round(result.accuracy_pct)}%)
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-ink-primary">{result.summary_ru}</p>
                </div>

                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {result.breakdown.map((b) => (
                    <div key={b.level} className="surface-well rounded-control py-2">
                      <div className="font-mono text-[10px] text-ink-tertiary">{b.level}</div>
                      <div className="mt-0.5 text-xs font-semibold tabular-nums text-ink-primary">
                        {b.correct}/{b.total}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <footer className="shrink-0 border-t border-white/[0.06] p-4">
            {!result && current && (
              <div className="flex gap-2">
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() => setIndex((i) => Math.max(0, i - 1))}
                    className="btn-secondary h-11 rounded-control px-4 text-xs font-medium"
                  >
                    Назад
                  </button>
                )}
                {index < questions.length - 1 ? (
                  <button
                    type="button"
                    disabled={answers[current.id] === undefined}
                    onClick={() => setIndex((i) => i + 1)}
                    className="btn-primary h-11 flex-1 rounded-control text-xs font-semibold disabled:opacity-40"
                  >
                    Дальше
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting || answers[current.id] === undefined}
                    onClick={() => void submitAnswers(false)}
                    className="btn-primary h-11 flex-1 rounded-control text-xs font-semibold disabled:opacity-40"
                  >
                    {submitting ? "Считаем…" : "Показать результат"}
                  </button>
                )}
              </div>
            )}

            {result && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary h-11 flex-1 rounded-control text-xs font-medium"
                >
                  Закрыть
                </button>
                <button
                  type="button"
                  disabled={submitting || result.applied}
                  onClick={() => void submitAnswers(true)}
                  className="btn-primary h-11 flex-1 rounded-control text-xs font-semibold disabled:opacity-60"
                >
                  {result.applied ? "Применено" : `Выбрать ${result.recommended_level}`}
                </button>
              </div>
            )}
          </footer>
        </div>
      </div>
    </ModalPortal>
  );
}
