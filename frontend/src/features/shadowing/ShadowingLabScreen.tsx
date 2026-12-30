import { Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPostForm } from "../../shared/api/client";
import { useAudioRecorder } from "../../shared/hooks/useAudioRecorder";
import type { UnitDetailResponse, WordTimestamp } from "../../shared/types/mvp";
import type { ShadowingEvaluateResponse } from "../../shared/types/shadowing";
import { CardSkeleton } from "../../shared/ui/SkeletonCard";
import { TopAppBar } from "../../shared/ui/TopAppBar";
import { hapticTap } from "../../shared/utils/haptics";
import { KaraokePromptBox, type HamadaStep } from "./KaraokePromptBox";
import { MicRecorderPanel } from "./MicRecorderPanel";
import { PronunciationResultCard } from "./PronunciationResultCard";
import { buildUnitShadowingItems, type ShadowingItem } from "./shadowingItems";

interface ShadowingLabScreenProps {
  unitId: number | null;
  voice: string;
  shadowingDone: boolean;
  isPlaying: boolean;
  currentTime: number;
  onPlayAudio: (
    audioUrl: string | null,
    fallbackText: string,
    rate?: number,
    loop?: boolean,
    onEnded?: () => void
  ) => void;
  onStopAudio: () => void;
  onProgressChanged: () => void;
  onBack: () => void;
}

const shadowingCache = new Map<number, ShadowingItem[]>();
const timestampsCache = new Map<string, WordTimestamp[]>();

export function ShadowingLabScreen({
  unitId,
  voice,
  shadowingDone,
  isPlaying,
  currentTime,
  onPlayAudio,
  onStopAudio,
  onProgressChanged,
  onBack,
}: ShadowingLabScreenProps) {
  const [items, setItems] = useState<ShadowingItem[]>(() =>
    unitId !== null ? shadowingCache.get(unitId) ?? [] : []
  );
  const [currentIdx, setCurrentIdx] = useState(0);
  const [step, setStep] = useState<HamadaStep>("listen");
  const [rate, setRate] = useState<number>(1.0);
  const [loop, setLoop] = useState<boolean>(false);
  const [loading, setLoading] = useState(() => (unitId !== null ? !shadowingCache.has(unitId) : false));
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<ShadowingEvaluateResponse | null>(null);
  const [completedIndices, setCompletedIndices] = useState<number[]>([]);
  const [wordTimestamps, setWordTimestamps] = useState<WordTimestamp[] | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recorder = useAudioRecorder();

  const loadUnit = useCallback(async () => {
    abortRef.current?.abort();
    if (unitId === null) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const cached = shadowingCache.get(unitId);
    if (cached) {
      setItems(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const unit = await apiGet<UnitDetailResponse>(`/api/v1/units/${unitId}`, { signal: controller.signal });
      const built = buildUnitShadowingItems(unit);
      shadowingCache.set(unitId, built);
      setItems(built);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setItems([]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [unitId]);

  useEffect(() => {
    void loadUnit();
    return () => abortRef.current?.abort();
  }, [loadUnit]);

  const activeItem = items[currentIdx] ?? null;

  useEffect(() => {
    if (!activeItem) {
      setWordTimestamps(null);
      return;
    }
    if (activeItem.timestamps && activeItem.timestamps.length > 0) {
      setWordTimestamps(activeItem.timestamps);
      return;
    }
    if (activeItem.audioPath) {
      setWordTimestamps(null);
      return;
    }
    const key = `${voice}:${activeItem.textEn}`;
    const cached = timestampsCache.get(key);
    if (cached) {
      setWordTimestamps(cached);
      return;
    }
    const controller = new AbortController();
    const qs = new URLSearchParams({ text: activeItem.textEn, voice });
    apiGet<WordTimestamp[]>(`/api/v1/tts/timestamps?${qs.toString()}`, { signal: controller.signal })
      .then((ts) => {
        timestampsCache.set(key, ts);
        setWordTimestamps(ts);
      })
      .catch(() => {
        if (!controller.signal.aborted) setWordTimestamps(null);
      });
    return () => controller.abort();
  }, [activeItem, voice]);

  const selectSentence = (idx: number) => {
    onStopAudio();
    setLoop(false);
    recorder.resetRecording();
    setEvalResult(null);
    setEvalError(null);
    setStep("listen");
    setCurrentIdx(idx);
  };

  const handleEvaluate = async () => {
    if (!activeItem || !recorder.recordedBlob || unitId === null || evaluating) return;
    setEvaluating(true);
    setEvalError(null);
    const nextCount = completedIndices.includes(currentIdx)
      ? completedIndices.length
      : completedIndices.length + 1;
    const ext = recorder.mimeType.includes("mp4") ? "m4a" : "webm";
    const form = new FormData();
    form.append("audio", recorder.recordedBlob, `shadowing.${ext}`);
    form.append("reference_text", activeItem.textEn);
    form.append("unit_id", String(unitId));
    form.append("sentence_idx", String(activeItem.idx));
    form.append("mark_quest_done", nextCount >= 3 ? "true" : "false");
    try {
      const res = await apiPostForm<ShadowingEvaluateResponse>("/api/v1/shadowing/evaluate", form);
      setEvalResult(res);
      if (res.pron_score >= 50 && !completedIndices.includes(currentIdx)) {
        setCompletedIndices((prev) => [...prev, currentIdx]);
      }
      if (res.shadowing_done_today) onProgressChanged();
    } catch {
        setEvalError("Не удалось проверить запись. Попробуй записать ещё раз.");
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="panel-in space-y-4">
      <TopAppBar
        title="Произношение"
        onBack={onBack}
        rightSlot={
          items.length > 0 ? (
            <span className="tabular-nums text-xs font-medium text-brand-soft">
              Готово {Math.min(completedIndices.length, Math.min(3, items.length))} из {Math.min(3, items.length)}
            </span>
          ) : undefined
        }
      />

      {loading && <CardSkeleton />}
      {!loading && !activeItem && (
        <div className="py-12 text-center text-sm text-ink-secondary">Фразы не найдены.</div>
      )}

      {!loading && activeItem && (
        <>
          <div className="rounded-[18px] border border-white/[0.06] bg-white/[0.02] p-3 text-[11px] leading-relaxed text-ink-secondary">
            <span className="font-medium text-ink-primary">Слушай → повторяй → записывай.</span>{" "}
            Для зачёта хватит {Math.min(3, items.length)} фраз с оценкой от 50 из 100.
          </div>

          <div className="no-scrollbar scroll-fade-x flex gap-1.5 overflow-x-auto pb-1 pr-6">
            {items.map((it, idx) => {
              const done = completedIndices.includes(idx);
              const current = idx === currentIdx;
              return (
                <button
                  key={it.idx}
                  type="button"
                  onClick={() => selectSentence(idx)}
                  className={`tap-press touch-target tabular-nums inline-flex h-9 shrink-0 items-center gap-1 rounded-control px-3 text-xs font-medium ${
                    current
                      ? "surface-active text-ink-primary"
                      : done
                        ? "bg-[#146B4E]/22 text-brand-success"
                        : "surface-l1 text-ink-secondary"
                  }`}
                >
                  <span>Фраза {idx + 1}</span>
                  {done && <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                </button>
              );
            })}
          </div>

          <KaraokePromptBox
            item={activeItem}
            timestamps={wordTimestamps}
            step={step}
            isPlaying={isPlaying}
            currentTime={currentTime}
            rate={rate}
            loop={loop}
            onChangeStep={(nextStep) => {
              onStopAudio();
              setStep(nextStep);
            }}
            onChangeRate={setRate}
            onToggleLoop={() => {
              onStopAudio();
              setLoop((v) => !v);
            }}
            onTogglePlay={() =>
              isPlaying ? onStopAudio() : onPlayAudio(activeItem.audioPath, activeItem.textEn, rate, loop)
            }
          />

          <MicRecorderPanel
            isRecording={recorder.isRecording}
            volumeLevel={recorder.volumeLevel}
            durationSec={recorder.durationSec}
            hasRecordedBlob={recorder.recordedBlob !== null}
            recordedUrl={recorder.recordedUrl}
            evaluating={evaluating}
            errorMessage={recorder.error || evalError}
            onStartRecord={() => {
              hapticTap();
              onStopAudio();
              setLoop(false);
              setStep("record");
              void recorder.startRecording();
            }}
            onStopRecord={recorder.stopRecording}
            onPlaySelf={() => onPlayAudio(recorder.recordedUrl, "", 1.0, false)}
            onCompareModelThenSelf={() => {
              if (!recorder.recordedUrl) return;
              const selfUrl = recorder.recordedUrl;
              onPlayAudio(activeItem.audioPath, activeItem.textEn, rate, false, () =>
                onPlayAudio(selfUrl, "", 1.0, false)
              );
            }}
            onEvaluate={() => void handleEvaluate()}
          />

          {evalResult && (
            <PronunciationResultCard
              result={evalResult}
              onPlayWord={(word) => onPlayAudio(null, word, 0.9, false)}
            />
          )}

          {evalResult && currentIdx < items.length - 1 && (
            <button
              type="button"
              onClick={() => selectSentence(currentIdx + 1)}
              className="btn-secondary touch-manipulation flex h-11 w-full items-center justify-center rounded-control text-xs font-medium"
            >
              Следующая фраза →
            </button>
          )}

          {(shadowingDone || completedIndices.length >= 3) && (
            <button
              type="button"
              onClick={onBack}
              className="btn-primary touch-manipulation flex h-[52px] w-full items-center justify-center gap-2 rounded-control text-[15px] font-semibold"
            >
              <Check className="h-4 w-4" strokeWidth={2} />
              <span>Готово · вернуться</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
