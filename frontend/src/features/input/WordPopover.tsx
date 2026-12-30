import { useState } from "react";
import { Check, Lightbulb, Plus, Volume2, X } from "lucide-react";
import { apiPost } from "../../shared/api/client";
import type { FSRSEnrollResponse, UnitLexiconOut } from "../../shared/types/mvp";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface WordPopoverProps {
  item: UnitLexiconOut;
  enrolledIds: number[];
  onEnrolled: (lexiconItemId: number) => void;
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onClose: () => void;
}

export function WordPopover({
  item,
  enrolledIds,
  onEnrolled,
  onPlayAudio,
  onClose,
}: WordPopoverProps) {
  const [busy, setBusy] = useState(false);
  const isEnrolled = enrolledIds.includes(item.id);

  const handleEnroll = async () => {
    if (busy || isEnrolled) return;
    setBusy(true);
    try {
      await apiPost<undefined, FSRSEnrollResponse>(`/api/v1/fsrs/enroll/${item.id}`);
      onEnrolled(item.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Слово ${item.chunk_en}`}
        onClick={onClose}
        className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-up surface-l1 w-full max-w-md space-y-3.5 rounded-t-[20px] border-b-0 p-4 pb-[max(env(safe-area-inset-bottom),16px)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-[17px] font-semibold text-brand-soft">{item.chunk_en}</span>
              {item.ipa && (
                <span className="text-[13px] font-normal tracking-[0.01em] text-ink-secondary">
                  {item.ipa}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-sm text-ink-primary">{item.chunk_ru}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть слово"
            className="tap-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {item.usage_tip_ru && (
          <p className="flex items-start gap-2 rounded-control bg-surface-well p-3 text-xs leading-relaxed text-ink-secondary">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-warn" strokeWidth={1.75} />
            <span>{item.usage_tip_ru}</span>
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => onPlayAudio(item.audio_path, item.chunk_en)}
            className="btn-secondary touch-manipulation inline-flex h-11 items-center justify-center gap-2 rounded-control text-xs font-medium"
          >
            <Volume2 className="h-4 w-4 text-brand-soft" strokeWidth={1.75} />
            <span>Послушать</span>
          </button>
          <button
            type="button"
            disabled={busy || isEnrolled}
            onClick={() => void handleEnroll()}
            className={`tap-press touch-manipulation inline-flex h-11 items-center justify-center gap-1.5 rounded-control text-xs font-semibold ${
              isEnrolled ? "bg-[#146B4E]/22 text-brand-success" : "btn-primary"
            }`}
          >
            {isEnrolled ? (
              <>
                <Check className="h-4 w-4" strokeWidth={2} />
                <span>Уже в словах</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" strokeWidth={2} />
                <span>{busy ? "Добавляем..." : "Добавить в слова"}</span>
              </>
            )}
          </button>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
