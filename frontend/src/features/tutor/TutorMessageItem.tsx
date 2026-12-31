import { BookOpenCheck, Crosshair, FileText, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import type { TutorMessage } from "../../shared/types/tutor";

function richText(value: string): ReactNode[] {
  return value.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index} className="font-semibold text-ink-primary">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

interface TutorMessageItemProps {
  message: TutorMessage;
  focusedText?: string;
  explaining: boolean;
  onExplainFull: (messageId: number) => void;
  onExplainFocus: (messageId: number, focus: string) => void;
  onClearFocus: (messageId: number) => void;
}

export function TutorMessageItem({
  message,
  focusedText,
  explaining,
  onExplainFull,
  onExplainFocus,
  onClearFocus,
}: TutorMessageItemProps) {
  const [expanded, setExpanded] = useState(true);
  const [focusOpen, setFocusOpen] = useState(false);
  const [focus, setFocus] = useState("");

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[86%] space-y-2">
          {message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.attachments.map((file) =>
                file.kind === "image" ? (
                  <img
                    key={file.id}
                    src={file.url}
                    alt={file.filename}
                    className="h-28 w-28 rounded-[18px] border border-white/10 object-cover"
                  />
                ) : (
                  <span key={file.id} className="inline-flex max-w-[220px] items-center gap-2 rounded-[14px] border border-white/10 bg-white/[0.05] px-3 py-2 text-[11px] text-ink-secondary">
                    <FileText className="h-4 w-4 shrink-0 text-brand-soft" strokeWidth={1.75} />
                    <span className="truncate">{file.filename}</span>
                  </span>
                )
              )}
            </div>
          )}
          {message.content && (
            <div className="rounded-[22px] rounded-br-[8px] border border-brand-soft/20 bg-[#173d31] px-3.5 py-2.5 text-[14px] leading-relaxed text-ink-primary shadow-[0_10px_30px_-20px_rgba(134,199,174,0.5)]">
              <p className="whitespace-pre-wrap break-words">{richText(message.content)}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const hasExplanation = Boolean(message.explanation);
  const shown = focusedText ?? message.explanation;
  const showPanel = hasExplanation && expanded;

  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px] border border-brand-soft/20 bg-brand-soft/10 text-brand-soft">
        <Sparkles className="h-4 w-4" strokeWidth={1.8} />
      </div>
      <div className="min-w-0 flex-1 space-y-2.5">
        <p className="whitespace-pre-wrap break-words pt-0.5 text-[14px] leading-[1.65] text-ink-primary">{richText(message.content)}</p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              if (hasExplanation) {
                setExpanded((value) => !value);
              } else {
                onExplainFull(message.id);
              }
            }}
            disabled={explaining}
            className="tap-press inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 text-[11px] font-medium text-ink-secondary transition-colors hover:border-brand-soft/25 hover:text-brand-soft disabled:opacity-60"
          >
            {explaining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpenCheck className="h-3.5 w-3.5" strokeWidth={1.75} />}
            {explaining ? "Готовим разбор..." : hasExplanation ? (expanded ? "Скрыть разбор" : "Объяснить подробнее") : "Объяснить подробнее"}
          </button>

          {showPanel && (
            <div className="rounded-[18px] border border-brand-soft/15 bg-gradient-to-b from-brand-soft/[0.07] to-white/[0.02] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-brand-soft">
                  {focusedText ? "Точечный разбор" : "Подробный разбор"}
                </span>
                {focusedText && message.explanation && (
                  <button
                    type="button"
                    onClick={() => onClearFocus(message.id)}
                    className="text-[10px] font-medium text-ink-tertiary underline-offset-2 hover:underline"
                  >
                    Полное объяснение
                  </button>
                )}
              </div>
              {focusedText && message.explanation && (
                <p className="mb-3 rounded-[12px] border border-white/[0.06] bg-black/15 p-3 text-[12.5px] leading-relaxed text-ink-secondary whitespace-pre-wrap">{richText(message.explanation)}</p>
              )}
              <div className="whitespace-pre-wrap break-words text-[12.5px] leading-[1.7] text-ink-secondary">{shown ? richText(shown) : null}</div>

              {!focusOpen ? (
                <button
                  type="button"
                  onClick={() => setFocusOpen(true)}
                  disabled={explaining}
                  className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-brand-soft disabled:opacity-60"
                >
                  <Crosshair className="h-3.5 w-3.5" strokeWidth={1.8} />
                  Разобрать точечно
                </button>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const question = focus.trim();
                    if (!question || explaining) return;
                    onExplainFocus(message.id, question);
                    setFocus("");
                    setFocusOpen(false);
                  }}
                  className="mt-3 flex gap-1.5"
                >
                  <input
                    value={focus}
                    onChange={(event) => setFocus(event.target.value)}
                    placeholder="Что именно объяснить?"
                    aria-label="Точечный вопрос к ответу"
                    className="surface-well h-10 min-w-0 flex-1 rounded-[13px] px-3 text-xs text-ink-primary placeholder:text-ink-tertiary"
                  />
                  <button
                    type="submit"
                    disabled={!focus.trim() || explaining}
                    className="btn-primary h-10 shrink-0 rounded-[13px] px-3 text-[11px] font-semibold disabled:opacity-50"
                  >
                    Разобрать
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
