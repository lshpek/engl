import { MessageCircle, Plus, Trash2, X } from "lucide-react";
import type { TutorSession } from "../../shared/types/tutor";
import { ModalPortal } from "../../shared/ui/ModalPortal";

interface TutorHistorySheetProps {
  sessions: TutorSession[];
  activeId: number | null;
  onClose: () => void;
  onSelect: (id: number) => void;
  onNew: () => void;
  onDelete: (id: number) => void;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("ru-RU", { day: "2-digit", month: "short" });
}

export function TutorHistorySheet({ sessions, activeId, onClose, onSelect, onNew, onDelete }: TutorHistorySheetProps) {
  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" aria-label="История чатов" onClick={onClose} className="fade-in fixed inset-0 z-50 flex justify-start bg-black/70 backdrop-blur-sm">
        <aside onClick={(event) => event.stopPropagation()} className="panel-in surface-l1 flex h-full w-[86%] max-w-[340px] flex-col overflow-hidden rounded-r-[28px] border-r border-white/10">
          <header className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-4 pb-3 pt-5">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-tertiary">Твои диалоги</p>
              <h3 className="mt-1 font-display text-[24px] leading-none text-ink-primary">История чатов</h3>
            </div>
            <button type="button" onClick={onClose} aria-label="Закрыть историю" className="tap-press flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </header>

          <div className="p-3">
            <button type="button" onClick={onNew} className="btn-primary flex h-11 w-full items-center justify-center gap-2 rounded-[15px] text-xs font-semibold">
              <Plus className="h-4 w-4" strokeWidth={2} />
              Новый чат
            </button>
          </div>

          <div className="no-scrollbar flex-1 space-y-1.5 overflow-y-auto px-3 pb-5">
            {sessions.length === 0 && (
              <p className="px-2 py-8 text-center text-xs leading-relaxed text-ink-tertiary">Пока нет чатов. Напиши тренеру — диалог сохранится здесь.</p>
            )}
            {sessions.map((session) => {
              const active = session.id === activeId;
              return (
                <div key={session.id} className={`group flex items-center gap-2 rounded-[16px] border px-2.5 py-2.5 transition-colors ${active ? "border-brand-soft/30 bg-brand-soft/10" : "border-transparent hover:bg-white/[0.035]"}`}>
                  <button type="button" onClick={() => onSelect(session.id)} className="flex min-w-0 flex-1 items-start gap-2.5 text-left">
                    <MessageCircle className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-brand-soft" : "text-ink-tertiary"}`} strokeWidth={1.75} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[12.5px] font-medium ${active ? "text-brand-soft" : "text-ink-primary"}`}>{session.title || "Новый чат"}</span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-ink-tertiary">{session.preview || "Без сообщений"}</span>
                      <span className="mt-1 block font-mono text-[9px] text-ink-tertiary">{formatDate(session.updated_at)} · {session.message_count} сообщ.</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("Удалить этот чат?")) onDelete(session.id);
                    }}
                    aria-label={`Удалить чат ${session.title}`}
                    className="tap-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-tertiary opacity-70 hover:bg-white/[0.06] hover:text-brand-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </ModalPortal>
  );
}
