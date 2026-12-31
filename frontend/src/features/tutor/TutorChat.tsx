import { ArrowUp, BookOpenText, FileText, Loader2, Paperclip, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { tutorApi, type TutorAttachmentUpload } from "../../shared/api/tutor";
import type { TutorMessage } from "../../shared/types/tutor";
import { TutorMessageItem } from "./TutorMessageItem";

interface TutorChatProps {
  sessionId: number | null;
  messages: TutorMessage[];
  sending: boolean;
  error: string | null;
  focused: Record<number, string>;
  explainingIds: number[];
  onSend: (text: string, attachmentIds: number[], activeMs: number) => Promise<boolean>;
  onExplainFull: (messageId: number) => void;
  onExplainFocus: (messageId: number, focus: string) => void;
  onClearFocus: (messageId: number) => void;
}

const SUGGESTIONS = [
  { title: "Разбери мою фразу", text: "Проверь фразу: I very like to drink coffee in morning. Объясни ошибки кратко." },
  { title: "Present Perfect простыми словами", text: "Объясни Present Perfect простыми словами с 3 примерами." },
  { title: "Что я учил сегодня?", text: "Посмотри мою статистику и скажи, что я уже выучил сегодня и на что обратить внимание." },
  { title: "План на 15 минут", text: "Составь мне короткий план тренировки английского на 15 минут по моей статистике." },
];

export function TutorChat({
  sessionId,
  messages,
  sending,
  error,
  focused,
  explainingIds,
  onSend,
  onExplainFull,
  onExplainFocus,
  onClearFocus,
}: TutorChatProps) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<TutorAttachmentUpload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const startedAtRef = useRef(Date.now());

  useEffect(() => {
    startedAtRef.current = Date.now();
    setLocalError(null);
  }, [sessionId]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const pickFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    setLocalError(null);
    const added: TutorAttachmentUpload[] = [];
    for (const file of Array.from(list).slice(0, 3)) {
      if (file.size > 10 * 1024 * 1024) {
        setLocalError(`Файл «${file.name}» больше 10 МБ.`);
        continue;
      }
      try {
        added.push(await tutorApi.uploadAttachment(file));
      } catch (err: unknown) {
        setLocalError(err instanceof Error ? err.message : "Не удалось загрузить файл.");
      }
    }
    if (added.length) setFiles((prev) => [...prev, ...added]);
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const submit = async (override?: string) => {
    const value = (override ?? text).trim();
    if ((!value && files.length === 0) || sending || uploading) return;
    const activeMs = Math.min(600_000, Math.max(0, Date.now() - startedAtRef.current));
    const ok = await onSend(value, files.map((file) => file.id), activeMs);
    if (ok) {
      setText("");
      setFiles([]);
      startedAtRef.current = Date.now();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="no-scrollbar flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-3">
        {messages.length === 0 && !sending ? (
          <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-[20px] border border-brand-soft/25 bg-gradient-to-br from-brand-soft/20 to-brand-soft/[0.04] text-brand-soft shadow-[0_14px_35px_-18px_rgba(134,199,174,0.7)]">
              <Sparkles className="h-6 w-6" strokeWidth={1.7} />
            </div>
            <h2 className="mt-4 font-display text-[26px] leading-tight tracking-[-0.01em] text-ink-primary">Твой English-тренер</h2>
            <p className="mt-2 max-w-[290px] text-[12px] leading-relaxed text-ink-secondary">
              Объяснит грамматику, разберёт ошибки, проверит фразу, составит план по твоей статистике или просто поболтает по-английски.
            </p>
            <div className="mt-6 grid w-full max-w-[350px] grid-cols-1 gap-2">
              {SUGGESTIONS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => void submit(item.text)}
                  className="tap-press flex w-full min-w-0 items-center gap-3 rounded-[16px] border border-white/[0.06] bg-white/[0.025] px-3.5 py-3 text-left transition-colors hover:border-brand-soft/25 hover:bg-white/[0.045]"
                >
                  <BookOpenText className="h-4 w-4 shrink-0 text-brand-soft" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-medium text-ink-primary">{item.title}</span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-ink-tertiary">{item.text}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-5 text-[10px] leading-relaxed text-ink-tertiary">Под каждым ответом есть кнопка «Объяснить подробнее» — разбор по запросу.</p>
          </div>
        ) : (
          <div className="space-y-6 py-3">
            {messages.map((message) => (
              <TutorMessageItem
                key={message.id}
                message={message}
                focusedText={focused[message.id]}
                explaining={explainingIds.includes(message.id)}
                onExplainFull={onExplainFull}
                onExplainFocus={onExplainFocus}
                onClearFocus={onClearFocus}
              />
            ))}
            {sending && (
              <div className="flex gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px] border border-brand-soft/20 bg-brand-soft/10 text-brand-soft">
                  <Sparkles className="h-4 w-4" strokeWidth={1.8} />
                </div>
                <div className="flex items-center gap-1.5 pt-2 text-ink-tertiary">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-soft/70 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-soft/70 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-soft/70" />
                  <span className="ml-1 text-[11px]">Тренер думает…</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {(error || localError) && (
        <div className="mx-4 mb-2 rounded-[14px] border border-brand-danger/20 bg-brand-danger/10 px-3 py-2 text-[11px] leading-relaxed text-brand-danger" role="alert">
          {localError || error}
        </div>
      )}

      <div className="shrink-0 border-t border-white/[0.06] bg-[#080d0b]/90 px-3 pb-2 pt-2.5 backdrop-blur-xl">
        {files.length > 0 && (
          <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
            {files.map((file) => (
              <div key={file.id} className="relative shrink-0">
                {file.kind === "image" ? (
                  <img src={file.url} alt={file.filename} className="h-14 w-14 rounded-[13px] border border-white/10 object-cover" />
                ) : (
                  <span className="flex h-14 max-w-[170px] items-center gap-2 rounded-[13px] border border-white/10 bg-white/[0.05] px-3 text-[10.5px] text-ink-secondary">
                    <FileText className="h-4 w-4 shrink-0 text-brand-soft" strokeWidth={1.75} />
                    <span className="truncate">{file.filename}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((item) => item.id !== file.id))}
                  aria-label={`Убрать ${file.filename}`}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#101a16] text-ink-secondary ring-1 ring-white/15"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 rounded-[22px] border border-white/[0.08] bg-white/[0.035] p-1.5 pl-2 transition-colors focus-within:border-brand-soft/30">
          <input ref={inputRef} type="file" className="hidden" multiple accept="image/*,.txt,.md,.csv,.json,.pdf" onChange={(event) => void pickFiles(event.target.files)} aria-label="Прикрепить фото или файл" />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading || sending}
            aria-label="Прикрепить фото или файл"
            className="tap-press mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-brand-soft disabled:opacity-50"
          >
            {uploading ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Paperclip className="h-[18px] w-[18px]" strokeWidth={1.8} />}
          </button>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submit();
              }
            }}
            rows={1}
            placeholder="Спроси тренера…"
            aria-label="Сообщение учителю"
            className="max-h-28 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[14px] leading-relaxed text-ink-primary outline-none placeholder:text-ink-tertiary"
          />
          <button
            type="button"
            onClick={() => void submit()}
            disabled={(!text.trim() && files.length === 0) || sending || uploading}
            aria-label="Отправить сообщение"
            className="tap-press mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[#07120e] shadow-lg shadow-brand-soft/20 transition-opacity disabled:opacity-30"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.2} />}
          </button>
        </div>
        <p className="mt-1.5 text-center text-[9.5px] text-ink-tertiary">ИИ может ошибаться — важное перепроверяй. Вложения до 10 МБ.</p>
      </div>
    </div>
  );
}
