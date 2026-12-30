import { Mic, Play, Repeat, RotateCcw, Square } from "lucide-react";
import { AudioWaveBars } from "../../shared/ui/AudioWaveBars";

interface MicRecorderPanelProps {
  isRecording: boolean;
  volumeLevel: number;
  durationSec: number;
  hasRecordedBlob: boolean;
  recordedUrl: string | null;
  evaluating: boolean;
  errorMessage: string | null;
  onStartRecord: () => void;
  onStopRecord: () => void;
  onPlaySelf: () => void;
  onCompareModelThenSelf: () => void;
  onEvaluate: () => void;
}

export function MicRecorderPanel({
  isRecording,
  volumeLevel,
  durationSec,
  hasRecordedBlob,
  recordedUrl,
  evaluating,
  errorMessage,
  onStartRecord,
  onStopRecord,
  onPlaySelf,
  onCompareModelThenSelf,
  onEvaluate,
}: MicRecorderPanelProps) {
  return (
    <section className="surface-l1 space-y-3 rounded-card p-4">
      <div className="flex items-center justify-between text-xs text-ink-secondary">
        <span className="font-medium">Твой голос</span>
        <span className="tabular-nums text-ink-tertiary">
          {isRecording
            ? `Идёт запись · ${durationSec.toFixed(1)}с`
            : hasRecordedBlob
              ? `Готово · ${durationSec.toFixed(1)}с`
              : "Нажми и повтори"}
        </span>
      </div>

      {isRecording && (
        <div className="surface-well rounded-control py-2.5">
          <AudioWaveBars volumeLevel={volumeLevel} active={isRecording} />
        </div>
      )}

      {!isRecording && recordedUrl ? (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onStartRecord}
            className="record-btn-idle touch-manipulation flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-control px-2 text-xs font-medium"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#BE123C]" strokeWidth={1.75} />
            <span>Ещё раз</span>
          </button>
          <button
            type="button"
            onClick={onPlaySelf}
            className="btn-secondary touch-manipulation flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-control px-2 text-xs font-medium"
          >
            <Play className="h-3.5 w-3.5 shrink-0 text-brand-soft" strokeWidth={1.75} />
            <span>Мой голос</span>
          </button>
          <button
            type="button"
            onClick={onCompareModelThenSelf}
            title="Сначала запись диктора, сразу за ней твой голос"
            className="btn-secondary touch-manipulation flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-control px-2 text-xs font-medium text-brand-soft"
          >
            <Repeat className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span>Диктор → я</span>
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          {!isRecording ? (
            <button
              type="button"
              onClick={onStartRecord}
              className="record-btn-idle touch-manipulation flex h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-control text-[15px] font-semibold"
            >
              <Mic className="h-4 w-4 text-[#BE123C]" strokeWidth={1.75} />
              <span>Записать голос</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopRecord}
              className="record-btn-active touch-manipulation flex h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-control text-[15px] font-semibold"
            >
              <Square className="h-4 w-4" strokeWidth={1.75} />
              <span>Стоп</span>
            </button>
          )}
        </div>
      )}

      {hasRecordedBlob && !isRecording && (
        <button
          type="button"
          disabled={evaluating}
          onClick={onEvaluate}
          className="btn-primary touch-manipulation flex h-[52px] w-full items-center justify-center rounded-control text-[15px] font-semibold disabled:opacity-50"
        >
           {evaluating ? "Проверяем произношение..." : "Проверить произношение"}
        </button>
      )}

      {errorMessage && <p className="text-xs text-brand-danger">{errorMessage}</p>}
    </section>
  );
}
