import { Check, Eye, EyeOff, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type {
  FSRSQueueCard,
  FSRSQueueResponse,
  FSRSReviewRequest,
  FSRSReviewResponse,
} from "../../shared/types/mvp";
import { CardSkeleton } from "../../shared/ui/SkeletonCard";
import { TopAppBar } from "../../shared/ui/TopAppBar";
import { hapticSuccess, hapticTap, hapticWarning } from "../../shared/utils/haptics";
import { FSRSDragCard } from "./FSRSDragCard";
import { FSRSRatingDock } from "./FSRSRatingDock";

interface FSRSReviewScreenProps {
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onProgressChanged: () => void;
  onGoToInput: () => void;
  onBack: () => void;
}

const AUTOPLAY_KEY = "bringl_fsrs_autoplay";
const BLIND_KEY = "bringl_fsrs_blind_mode";

export function FSRSReviewScreen({
  onPlayAudio,
  onProgressChanged,
  onGoToInput,
  onBack,
}: FSRSReviewScreenProps) {
  const [cards, setCards] = useState<FSRSQueueCard[]>([]);
  const [initialTotal, setInitialTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState<boolean>(
    () => typeof window !== "undefined" && window.localStorage.getItem(AUTOPLAY_KEY) === "true"
  );
  const [blindMode, setBlindMode] = useState<boolean>(
    () => typeof window !== "undefined" && window.localStorage.getItem(BLIND_KEY) === "true"
  );
  const shownAtRef = useRef<number>(Date.now());
  const abortRef = useRef<AbortController | null>(null);

  const toggleFlag = (setter: React.Dispatch<React.SetStateAction<boolean>>, key: string) => {
    setter((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") window.localStorage.setItem(key, String(next));
      return next;
    });
  };

  const loadQueue = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<FSRSQueueResponse>("/api/v1/fsrs/queue?limit=25", { signal: controller.signal });
      setCards(data.cards);
      setInitialTotal(data.cards.length);
      setRevealed(false);
      shownAtRef.current = Date.now();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Не удалось загрузить слова. Проверь соединение и попробуй снова.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    return () => abortRef.current?.abort();
  }, [loadQueue]);

  const currentCard = cards[0] ?? null;
  const autoBlind = Boolean(currentCard && currentCard.state === 2 && (currentCard.stability ?? 0) >= 7.0);
  const effectiveBlind = blindMode || autoBlind;
  const sessionPct = initialTotal > 0 ? Math.round((Math.max(0, initialTotal - cards.length) / initialTotal) * 100) : 100;

  const playCurrent = useCallback(() => {
    if (!currentCard) return;
    const full = currentCard.cloze_sentence_en
      .replace("___", currentCard.cloze_target)
      .replace(/\s+([,.;!?])/g, "$1");
    onPlayAudio(currentCard.audio_path, full);
  }, [currentCard, onPlayAudio]);

  useEffect(() => {
    if (autoPlay && currentCard && !loading) playCurrent();
  }, [autoPlay, currentCard, loading, playCurrent]);

  const handleReveal = useCallback(() => {
    hapticTap();
    setRevealed(true);
    playCurrent();
  }, [playCurrent]);

  const handleRate = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!currentCard || submitting) return;
      const rated = currentCard;
      const durationMs = Math.min(600_000, Math.max(200, Date.now() - shownAtRef.current));
      if (rating === 1) hapticWarning();
      else hapticSuccess();

      setCards((prev) => prev.slice(1));
      setRevealed(false);
      shownAtRef.current = Date.now();
      setSubmitting(true);
      try {
        await apiPost<FSRSReviewRequest, FSRSReviewResponse>("/api/v1/fsrs/review", {
          card_id: rated.card_id,
          rating,
          review_duration_ms: durationMs,
        });
        onProgressChanged();
      } catch (err: unknown) {
        setCards((prev) => [rated, ...prev]);
        setError(err instanceof Error ? err.message : "Не удалось сохранить ответ. Попробуй ещё раз.");
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, onProgressChanged, submitting]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCard || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!revealed) handleReveal();
        else playCurrent();
      } else if (e.key.toLowerCase() === "r") {
        playCurrent();
      } else if (revealed && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
        void handleRate(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, handleRate, handleReveal, playCurrent, revealed]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopAppBar
        title="Слова"
        onBack={onBack}
        rightSlot={
          !loading && currentCard ? (
            <span className="tabular-nums text-xs font-medium text-brand-soft">
              Осталось: {cards.length}
            </span>
          ) : undefined
        }
      />

      {loading && <CardSkeleton />}
      {!loading && error && (
        <div className="space-y-3 rounded-card border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-brand-danger">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="btn-secondary inline-flex h-11 items-center rounded-control px-4 text-xs font-medium"
          >
            Повторить
          </button>
        </div>
      )}

      {!loading && !error && !currentCard && (
        <div className="panel-in surface-l1 my-auto space-y-4 rounded-card p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#146B4E]/24 text-brand-success">
            <Check className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-primary">
            Слова на сегодня повторены
          </h2>
          <p className="text-sm text-ink-secondary">
            Отличная работа! Следующее повторение придёт по расписанию.
          </p>
          <button
            type="button"
            onClick={onGoToInput}
            className="btn-primary flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold"
          >
            Дальше: слушать и читать
          </button>
        </div>
      )}

      {!loading && !error && currentCard && (
        <>
          <div className="space-y-2.5 pb-3">
            <div className="surface-track h-1.5 w-full overflow-hidden rounded-full">
              <div
                className="surface-fill h-full rounded-full transition-[width] duration-300"
                style={{ width: `${Math.max(5, sessionPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => toggleFlag(setBlindMode, BLIND_KEY)}
                aria-pressed={effectiveBlind}
                title="Показывать русское предложение — нужно вспомнить английскую фразу"
                className={`tap-press touch-target inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-xs font-medium ${
                  effectiveBlind ? "surface-active text-brand-soft" : "bg-surface-l1 text-ink-secondary"
                }`}
              >
                {effectiveBlind ? <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} /> : <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                <span>{autoBlind && !blindMode ? "С русского · авто" : "С русского на английский"}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleFlag(setAutoPlay, AUTOPLAY_KEY)}
                aria-pressed={autoPlay}
                className={`tap-press touch-target inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-xs font-medium ${
                  autoPlay ? "surface-active text-brand-soft" : "bg-surface-l1 text-ink-secondary"
                }`}
              >
                {autoPlay ? <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} /> : <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />}
                <span>Звук сразу</span>
              </button>
            </div>
          </div>

          <div className="no-scrollbar flex min-h-0 flex-1 items-center overflow-y-auto py-1">
            <FSRSDragCard
              key={currentCard.card_id}
              card={currentCard}
              revealed={revealed}
              blindMode={effectiveBlind}
              onPlayAudio={playCurrent}
              onSwipeRate={(r) => void handleRate(r)}
            />
          </div>

          <FSRSRatingDock
            revealed={revealed}
            submitting={submitting}
            intervals={currentCard.intervals}
            onReveal={handleReveal}
            onRate={(r) => void handleRate(r)}
          />
        </>
      )}
    </div>
  );
}
