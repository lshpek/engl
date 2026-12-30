import { ChevronDown, RotateCcw, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type { UnitDetailResponse } from "../../shared/types/mvp";
import type { FluencyCompleteRequest, FluencyCompleteResponse } from "../../shared/types/push";
import { TopAppBar } from "../../shared/ui/TopAppBar";

const ROUNDS_SEC = [30, 20, 15] as const;
const RING_RADIUS = 96;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface FluencyDrillScreenProps {
  unitId: number | null;
  onProgressChanged: () => void;
  onBack: () => void;
}

export function FluencyDrillScreen({
  unitId,
  onProgressChanged,
  onBack,
}: FluencyDrillScreenProps) {
  const [unit, setUnit] = useState<UnitDetailResponse | null>(null);
  const [roundIdx, setRoundIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(ROUNDS_SEC[0]);
  const [running, setRunning] = useState(false);
  const [transitionTargetIdx, setTransitionTargetIdx] = useState<number | null>(null);
  const [finishedAll, setFinishedAll] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (unitId === null) return;
    apiGet<UnitDetailResponse>(`/api/v1/units/${unitId}`)
      .then(setUnit)
      .catch(() => setUnit(null));
  }, [unitId]);

  useEffect(() => {
    if (!running) return;
    if (secondsLeft <= 0) {
      setRunning(false);
      if (roundIdx + 1 < ROUNDS_SEC.length) {
        setTransitionTargetIdx(roundIdx + 1);
      } else {
        setFinishedAll(true);
      }
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [roundIdx, running, secondsLeft]);

  useEffect(() => {
    if (transitionTargetIdx === null) return;
    const switchTimer = window.setTimeout(() => {
      setRoundIdx(transitionTargetIdx);
      setSecondsLeft(ROUNDS_SEC[transitionTargetIdx]);
      setTransitionTargetIdx(null);
    }, 1500);
    return () => window.clearTimeout(switchTimer);
  }, [transitionTargetIdx]);

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await apiPost<FluencyCompleteRequest, FluencyCompleteResponse>(
        "/api/v1/quest/fluency-complete",
        { unit_id: unitId, rounds_completed: 3, duration_sec: 65 }
      );
      onProgressChanged();
      onBack();
    } finally {
      setSaving(false);
    }
  };

  const restart = (): void => {
    setRunning(false);
    setTransitionTargetIdx(null);
    setFinishedAll(false);
    setRoundIdx(0);
    setSecondsLeft(ROUNDS_SEC[0]);
  };

  const totalForRound = ROUNDS_SEC[roundIdx];
  const fraction = finishedAll ? 0 : Math.max(0, Math.min(1, secondsLeft / totalForRound));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - fraction);
  const isUrgent = secondsLeft <= 5 && running;
  const transitionBanner =
    transitionTargetIdx !== null
      ? `Попытка ${transitionTargetIdx + 1} · ${ROUNDS_SEC[transitionTargetIdx]} секунд — попробуй быстрее!`
      : null;

  return (
    <div className="panel-in space-y-4">
      <TopAppBar
        title="Скорость речи"
        onBack={onBack}
        rightSlot={
          <span className="tabular-nums font-mono text-[10px] font-medium text-brand-soft">
            Попытка {Math.min(roundIdx + 1, 3)} из 3
          </span>
        }
      />

      <section className="surface-l1 space-y-4 rounded-card p-5 text-center">
        <div className="space-y-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-tertiary">
            Пересказ без пауз
          </p>
          <h2 className="font-display text-[25px] leading-tight text-ink-primary">
            Скажи это быстрее
          </h2>
        </div>

        <div className="flex justify-center gap-2">
          {ROUNDS_SEC.map((sec, idx) => (
            <span
              key={sec}
              className={`tabular-nums rounded-full px-3 py-1 text-xs font-medium ${
                idx < roundIdx || finishedAll
                  ? "bg-[#146B4E]/24 text-brand-success"
                  : idx === roundIdx
                    ? "surface-active text-ink-primary"
                    : "bg-surface-l2 text-ink-secondary"
              }`}
            >
              {sec} сек
            </span>
          ))}
        </div>

        <div className="relative mx-auto flex h-[208px] w-[208px] items-center justify-center">
          <svg width="208" height="208" viewBox="0 0 208 208" className="-rotate-90" aria-hidden="true">
            <circle cx="104" cy="104" r={RING_RADIUS} fill="none" stroke="rgba(255, 255, 255, 0.06)" strokeWidth="4" />
            <circle
              cx="104"
              cy="104"
              r={RING_RADIUS}
              fill="none"
              stroke={isUrgent ? "#C6A76E" : "#34A882"}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: "stroke-dashoffset 1s linear, stroke 300ms ease" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div
              className={`tabular-nums text-[44px] font-bold tracking-[-0.03em] transition-colors ${
                isUrgent ? "text-brand-warn" : "text-ink-primary"
              }`}
            >
              00:{String(secondsLeft).padStart(2, "0")}
            </div>
            <span className="text-xs text-ink-tertiary">
              {finishedAll ? "Все три попытки готовы" : `Попытка ${roundIdx + 1} из 3`}
            </span>
          </div>
        </div>

        {transitionBanner ? (
          <div className="panel-in surface-active rounded-control px-3.5 py-2.5 text-xs font-medium text-brand-warn">
            {transitionBanner}
          </div>
        ) : running ? (
          <div className="surface-active inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-brand-soft">
            <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Говори без пауз и не исправляй себя.</span>
          </div>
        ) : finishedAll ? (
          <p className="text-[12px] leading-relaxed text-ink-secondary">
            Три попытки готовы. Одна и та же история звучит всё быстрее — сохрани результат.
          </p>
        ) : (
          <p className="text-[12px] leading-relaxed text-ink-secondary">
            Расскажи историю вслух. Сначала 30 секунд, потом 20, потом 15. Главное — говорить
            без долгих пауз.
          </p>
        )}

        {!finishedAll ? (
          <button
            type="button"
            disabled={transitionBanner !== null}
            onClick={() => setRunning((r) => !r)}
            className={`touch-manipulation flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold disabled:opacity-50 ${
              running ? "btn-secondary border-[#C6A76E]/35 text-brand-warn" : "btn-primary"
            }`}
          >
            {running ? "Пауза" : `Начать попытку ${roundIdx + 1} · ${ROUNDS_SEC[roundIdx]} секунд`}
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="btn-primary touch-manipulation flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold disabled:opacity-50"
            >
              {saving ? "Сохраняем..." : "Сохранить и завершить"}
            </button>
            <button
              type="button"
              onClick={restart}
              className="btn-secondary touch-manipulation inline-flex h-10 items-center justify-center gap-1.5 rounded-control px-4 text-xs font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              Пройти ещё раз
            </button>
          </div>
        )}
      </section>

      {unit && !running && (
        <section className="surface-l1 space-y-2.5 rounded-card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
              Фразы, которые помогут
            </div>
            <span className="truncate text-[10px] text-ink-tertiary">{unit.title}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unit.lexicon_items.map((item) => (
              <span key={item.id} className="rounded-full bg-surface-l2 px-3 py-1 text-xs font-medium text-brand-soft">
                {item.chunk_en}
              </span>
            ))}
          </div>
          <details className="group border-t border-white/[0.06] pt-2">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-medium text-brand-soft [&::-webkit-details-marker]:hidden">
              <span>Показать текст истории</span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-tertiary transition-transform group-open:rotate-180" strokeWidth={1.75} />
            </summary>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-secondary">{unit.story_text}</p>
          </details>
        </section>
      )}
    </div>
  );
}
