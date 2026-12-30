interface NoteFormProps {
  title: string;
  phraseEn: string;
  body: string;
  editing: boolean;
  busy: boolean;
  onTitleChange: (value: string) => void;
  onPhraseEnChange: (value: string) => void;
  onBodyChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export function NoteForm({
  title,
  phraseEn,
  body,
  editing,
  busy,
  onTitleChange,
  onPhraseEnChange,
  onBodyChange,
  onSubmit,
  onCancel,
}: NoteFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span className="block text-[10px] font-medium text-ink-tertiary">Тема</span>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="О чём?"
            className="surface-well h-10 w-full rounded-control px-3 text-sm text-ink-primary placeholder:text-ink-tertiary"
          />
        </label>
        <label className="block space-y-1">
          <span className="block text-[10px] font-medium text-ink-tertiary">Фраза по-английски</span>
          <input
            type="text"
            value={phraseEn}
            onChange={(e) => onPhraseEnChange(e.target.value)}
            placeholder="Например: I'd like..."
            className="surface-well h-10 w-full rounded-control px-3 text-sm text-ink-primary placeholder:text-ink-tertiary"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="block text-[10px] font-medium text-ink-tertiary">Заметка</span>
        <textarea
          rows={2}
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          placeholder="Мысль, пример из видео или диалога..."
          className="surface-well w-full rounded-control px-3.5 py-2.5 text-sm leading-relaxed text-ink-primary placeholder:text-ink-tertiary"
        />
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || !body.trim()}
          className="btn-primary touch-manipulation flex h-11 flex-1 items-center justify-center rounded-control text-xs font-semibold disabled:opacity-50"
        >
          {busy ? "Сохраняем..." : editing ? "Обновить заметку" : "Сохранить заметку"}
        </button>
        {editing && (
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary tap-press h-11 rounded-control px-4 text-xs font-medium text-ink-secondary"
          >
            Отмена
          </button>
        )}
      </div>
    </form>
  );
}
