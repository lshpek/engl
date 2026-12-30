import { BookmarkPlus, NotebookPen, Pencil, Pin, Search, Trash2, Volume2 } from "lucide-react";
import { useState } from "react";
import type { NoteItem } from "../../shared/types/notebook";
import { NoteForm } from "./NoteForm";

interface NotesPanelProps {
  notes: NoteItem[];
  promotedIds: number[];
  promotingId: number | null;
  onAdd: (input: { title: string; phrase_en?: string; body: string }) => Promise<void>;
  onUpdate: (
    id: number,
    input: { title: string; phrase_en?: string; body: string }
  ) => Promise<void>;
  onTogglePin: (id: number, currentPinned: boolean) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onPromote: (id: number) => Promise<void>;
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
}

export function NotesPanel({
  notes,
  promotedIds,
  promotingId,
  onAdd,
  onUpdate,
  onTogglePin,
  onDelete,
  onPromote,
  onPlayAudio,
}: NotesPanelProps) {
  const [title, setTitle] = useState("");
  const [phraseEn, setPhraseEn] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const startEdit = (note: NoteItem) => {
    setEditingId(note.id);
    setTitle(note.title);
    setPhraseEn(note.phrase_en ?? "");
    setBody(note.body);
    setQuery("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setTitle("");
    setPhraseEn("");
    setBody("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = body.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const payload = { title: title.trim(), phrase_en: phraseEn.trim() || undefined, body: clean };
      if (editingId !== null) await onUpdate(editingId, payload);
      else await onAdd(payload);
      cancelEdit();
    } finally {
      setBusy(false);
    }
  };

  const q = query.trim().toLowerCase();
  const visibleNotes = q
    ? notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          (n.phrase_en ?? "").toLowerCase().includes(q)
      )
    : notes;

  return (
    <section className="surface-l1 space-y-3 rounded-[22px] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#2E2A50] to-[#15132A] text-[#C6BEFF]">
            <NotebookPen className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <div className="text-[13px] font-semibold text-ink-primary">
              {editingId !== null ? "Редактируем заметку" : "Новая заметка"}
            </div>
            <div className="text-[11px] text-ink-secondary">
              Тема и фраза — по желанию
            </div>
          </div>
        </div>
        <span className="tabular-nums shrink-0 rounded-full bg-white/[0.04] px-2.5 py-1 text-[10px] text-ink-tertiary">
          Заметок: {notes.length}
        </span>
      </div>

      <NoteForm
        title={title}
        phraseEn={phraseEn}
        body={body}
        editing={editingId !== null}
        busy={busy}
        onTitleChange={setTitle}
        onPhraseEnChange={setPhraseEn}
        onBodyChange={setBody}
        onSubmit={(e) => void submit(e)}
        onCancel={cancelEdit}
      />

      {notes.length > 2 && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Найти заметку"
            placeholder="Найти заметку..."
            className="surface-well h-11 w-full rounded-control pl-10 pr-3 text-sm text-ink-primary placeholder:text-ink-tertiary"
          />
        </div>
      )}

      {notes.length === 0 ? (
        <p className="rounded-[18px] border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs leading-relaxed text-ink-tertiary">
          Пока нет заметок. Запиши фразу или мысль — она появится здесь.
        </p>
      ) : visibleNotes.length === 0 ? (
        <p className="py-4 text-center text-xs leading-relaxed text-ink-tertiary">
          Ничего не нашлось. Попробуй другое слово.
        </p>
      ) : (
        <div className="space-y-2.5">
          {visibleNotes.map((note) => {
            const isPromoted = promotedIds.includes(note.id);
            const phraseCandidate = note.phrase_en || note.title;
            return (
              <article key={note.id} className="surface-l2 space-y-2.5 rounded-[18px] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {note.title ? (
                      <h3 className="text-sm font-semibold text-ink-primary">{note.title}</h3>
                    ) : (
                      <h3 className="text-sm font-semibold text-ink-secondary">Заметка</h3>
                    )}
                  </div>
                  <div className="-mr-2 -mt-1.5 flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => startEdit(note)}
                      aria-label={`Редактировать заметку${note.title ? `: ${note.title}` : ""}`}
                      className="tap-press inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-tertiary hover:bg-white/[0.06] hover:text-ink-primary"
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onTogglePin(note.id, note.pinned)}
                      aria-label={note.pinned ? "Открепить заметку" : "Закрепить заметку"}
                      aria-pressed={note.pinned}
                      title={note.pinned ? "Открепить" : "Закрепить"}
                      className={`tap-press inline-flex h-11 w-11 items-center justify-center rounded-control ${
                        note.pinned
                          ? "bg-[#146B4E]/24 text-brand-soft"
                          : "text-ink-tertiary hover:bg-white/[0.06] hover:text-ink-primary"
                      }`}
                    >
                      <Pin className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDelete(note.id)}
                      aria-label={`Удалить заметку${note.title ? `: ${note.title}` : ""}`}
                      className="tap-press inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-tertiary hover:bg-white/[0.06] hover:text-brand-danger"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {note.phrase_en && (
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 break-words text-sm font-medium leading-relaxed text-brand-soft">
                      {note.phrase_en}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPlayAudio(null, note.phrase_en!)}
                      aria-label={`Послушать фразу: ${note.phrase_en}`}
                      className="tap-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-brand-soft hover:bg-white/[0.06]"
                    >
                      <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                )}

                <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-secondary">
                  {note.body}
                </p>

                {phraseCandidate && (
                  <button
                    type="button"
                    disabled={isPromoted || promotingId === note.id}
                    onClick={() => void onPromote(note.id)}
                    className={`tap-press touch-manipulation inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-[11px] font-medium ${
                      isPromoted
                        ? "bg-[#146B4E]/22 text-brand-success"
                        : "surface-active text-brand-soft"
                    }`}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      {isPromoted
                        ? "Уже в словах"
                        : promotingId === note.id
                          ? "Добавляем..."
                          : "Добавить в слова"}
                    </span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
