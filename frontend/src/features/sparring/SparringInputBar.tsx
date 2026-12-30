import { ArrowRight, Keyboard, Lightbulb, Mic, Square } from "lucide-react";
import { useState } from "react";
import { AudioWaveBars } from "../../shared/ui/AudioWaveBars";

interface SparringInputBarProps {
  disabled: boolean;
  sending: boolean;
  isRecording: boolean;
  volumeLevel: number;
  durationSec: number;
  nudgeHintEn: string | null;
  onStartVoice: () => void;
  onStopVoiceAndSend: () => void;
  onSendText: (text: string) => void;
}

export function SparringInputBar({
  disabled,
  sending,
  isRecording,
  volumeLevel,
  durationSec,
  nudgeHintEn,
  onStartVoice,
  onStopVoiceAndSend,
  onSendText,
}: SparringInputBarProps) {
  const [textMode, setTextMode] = useState(false);
  const [draft, setDraft] = useState("");
  const [showHint, setShowHint] = useState(false);

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || disabled || sending) return;
    onSendText(clean);
    setDraft("");
    setShowHint(false);
  };

  return (
    <section className="space-y-2.5">
      {nudgeHintEn && showHint && (
        <div className="panel-in surface-active flex items-start gap-2 rounded-control px-3 py-2 text-xs text-brand-soft">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-warn" strokeWidth={1.75} />
          <span>
            Подсказка: <strong className="font-semibold text-ink-primary">{nudgeHintEn}</strong>
          </span>
        </div>
      )}

      {isRecording && (
        <div className="surface-well flex items-center justify-between gap-3 rounded-control px-3 py-2">
          <span className="text-xs font-medium text-brand-danger">Говори...</span>
          <AudioWaveBars volumeLevel={volumeLevel} active={isRecording} />
          <span className="tabular-nums text-xs text-ink-secondary">{durationSec.toFixed(1)}с</span>
        </div>
      )}

      {textMode ? (
        <form onSubmit={handleSubmitText} className="flex gap-2">
          <input
            type="text"
            value={draft}
            disabled={disabled || sending}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Напиши ответ по-английски..."
            className="surface-well h-12 flex-1 rounded-control px-3.5 text-sm text-ink-primary placeholder:text-ink-tertiary"
          />
          <button
            type="submit"
            disabled={disabled || sending || !draft.trim()}
            aria-label="Отправить ответ"
            className="btn-primary inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-control disabled:opacity-50"
          >
            <ArrowRight className="h-5 w-5" strokeWidth={2} />
          </button>
        </form>
      ) : (
        <button
          type="button"
          disabled={disabled || sending}
          onClick={isRecording ? onStopVoiceAndSend : onStartVoice}
          className={`touch-manipulation flex h-[52px] w-full items-center justify-center gap-2 rounded-control text-[15px] font-semibold disabled:opacity-50 ${
            isRecording ? "record-btn-active" : "record-btn-idle"
          }`}
        >
          {sending ? (
            <span>Собеседник отвечает...</span>
          ) : isRecording ? (
            <>
              <Square className="h-4 w-4" strokeWidth={1.75} />
              <span>Отправить ответ</span>
            </>
          ) : (
            <>
              <Mic className="h-4 w-4 text-[#BE123C]" strokeWidth={1.75} />
              <span>Нажми и скажи</span>
            </>
          )}
        </button>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setTextMode((v) => !v)}
          className="tap-press touch-target inline-flex h-9 items-center gap-1.5 rounded-control bg-surface-l1 px-3 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          {textMode ? (
            <>
              <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Голосом</span>
            </>
          ) : (
            <>
              <Keyboard className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Текстом</span>
            </>
          )}
        </button>
        {nudgeHintEn && (
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="tap-press touch-target inline-flex h-9 items-center gap-1.5 rounded-control bg-[#142B22] px-3 text-xs font-medium text-brand-soft"
          >
            <Lightbulb className="h-3.5 w-3.5 text-brand-warn" strokeWidth={1.75} />
            <span>{showHint ? "Скрыть подсказку" : "Подсказка"}</span>
          </button>
        )}
      </div>
    </section>
  );
}
