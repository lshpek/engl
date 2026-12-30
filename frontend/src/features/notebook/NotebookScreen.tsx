import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { notebookApi } from "../../shared/api/notebook";
import type { NotebookState, ReminderCategory } from "../../shared/types/notebook";
import { hapticSuccess, hapticTap } from "../../shared/utils/haptics";
import { NotesPanel } from "./NotesPanel";
import { RemindersPanel } from "./RemindersPanel";

interface NotebookScreenProps {
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onProgressChanged: () => void;
}

export function NotebookScreen({ onPlayAudio, onProgressChanged }: NotebookScreenProps) {
  const [state, setState] = useState<NotebookState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [promotedIds, setPromotedIds] = useState<number[]>([]);
  const [promotingId, setPromotingId] = useState<number | null>(null);

  const loadState = useCallback(async () => {
    setError(null);
    try {
      setState(await notebookApi.getState());
    } catch {
      setError("Не удалось загрузить блокнот. Проверь соединение и попробуй снова.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const addReminder = async (text: string, category: ReminderCategory) => {
    try {
      const created = await notebookApi.createReminder(text, category);
      setState((prev) => (prev ? { ...prev, reminders: [...prev.reminders, created] } : prev));
      hapticTap();
    } catch {
      setError("Не удалось добавить напоминание. Попробуй ещё раз.");
    }
  };

  const toggleReminder = async (id: number, currentDone: boolean) => {
    hapticTap();
    setState((prev) =>
      prev
        ? { ...prev, reminders: prev.reminders.map((r) => (r.id === id ? { ...r, done: !currentDone } : r)) }
        : prev
    );
    try {
      const updated = await notebookApi.toggleReminder(id, !currentDone);
      setState((prev) =>
        prev ? { ...prev, reminders: prev.reminders.map((r) => (r.id === id ? updated : r)) } : prev
      );
    } catch {
      void loadState();
    }
  };

  const deleteReminder = async (id: number) => {
    hapticTap();
    setState((prev) => (prev ? { ...prev, reminders: prev.reminders.filter((r) => r.id !== id) } : prev));
    try {
      await notebookApi.deleteReminder(id);
    } catch {
      void loadState();
    }
  };

  const resetDoneReminders = async () => {
    hapticTap();
    try {
      await notebookApi.resetDoneReminders();
      await loadState();
    } catch {
      setError("Не удалось начать новый день. Попробуй ещё раз.");
    }
  };

  const addNote = async (input: { title: string; phrase_en?: string; body: string }) => {
    try {
      const created = await notebookApi.createNote(input);
      setState((prev) => (prev ? { ...prev, notes: [created, ...prev.notes] } : prev));
      hapticSuccess();
    } catch {
      setError("Не удалось сохранить заметку. Попробуй ещё раз.");
    }
  };

  const updateNote = async (
    id: number,
    input: { title: string; phrase_en?: string; body: string }
  ) => {
    try {
      const updated = await notebookApi.updateNote(id, input);
      setState((prev) =>
        prev ? { ...prev, notes: prev.notes.map((n) => (n.id === id ? updated : n)) } : prev
      );
      hapticSuccess();
    } catch {
      setError("Не удалось обновить заметку. Попробуй ещё раз.");
    }
  };

  const togglePin = async (id: number, currentPinned: boolean) => {
    hapticTap();
    try {
      await notebookApi.togglePinNote(id, !currentPinned);
      await loadState();
    } catch {
      setError("Не удалось закрепить заметку. Попробуй ещё раз.");
    }
  };

  const deleteNote = async (id: number) => {
    hapticTap();
    setState((prev) => (prev ? { ...prev, notes: prev.notes.filter((n) => n.id !== id) } : prev));
    try {
      await notebookApi.deleteNote(id);
    } catch {
      void loadState();
    }
  };

  const promoteNote = async (id: number) => {
    if (promotingId !== null || promotedIds.includes(id)) return;
    setPromotingId(id);
    try {
      await notebookApi.promoteNoteToFSRS(id);
      setPromotedIds((prev) => [...prev, id]);
      hapticSuccess();
      onProgressChanged();
    } catch {
      setError("Не удалось добавить фразу в слова. Попробуй ещё раз.");
    } finally {
      setPromotingId(null);
    }
  };

  return (
    <div className="panel-in space-y-6 pb-2">
      <header>
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-ink-tertiary">
          Твой блокнот
        </p>
        <h1 className="mt-1.5 font-display text-[36px] leading-none tracking-[-0.02em] text-ink-primary">
          Блокнот
        </h1>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
          Живые фразы, заметки и маленькие шаги. Всё, что помогает говорить свободнее.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-brand-danger"
        >
          {error}
        </div>
      )}

      <section className="app-hero relative overflow-hidden rounded-[26px] p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 top-2 select-none font-display text-[96px] leading-none tracking-[-0.08em] text-white/[0.045]"
        >
          Aa
        </div>
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-[#F2C879]">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>Как заниматься</span>
          </p>
          <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-secondary">
            каждый день
          </span>
        </div>
        <h2 className="mt-4 font-display text-[28px] leading-[1.05] tracking-[-0.01em] text-ink-primary">
          Простые правила
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
          Без спешки и зубрёжки. Эти четыре привычки делают почти всю работу.
        </p>
        <ul className="mt-4 divide-y divide-white/[0.08] border-t border-white/[0.08]">
          {(state?.strict_rules ?? []).map((rule, idx) => (
            <li key={idx} className="flex gap-3 py-3 last:pb-0">
              <span className="tabular-nums font-mono text-[10px] font-semibold text-[#F2C879]">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span className="text-[12px] leading-relaxed text-ink-secondary">{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <header className="px-1">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Чек-лист
          </p>
          <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
            Что сделать сегодня?
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
            Отмечай шаги — и они сами сложатся в привычку.
          </p>
        </header>

        <RemindersPanel
          reminders={state?.reminders ?? []}
          loading={loading}
          onAdd={addReminder}
          onToggle={toggleReminder}
          onDelete={deleteReminder}
          onResetDone={resetDoneReminders}
        />
      </section>

      <section className="space-y-3">
        <header className="px-1">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Заметки
          </p>
          <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
            Живые фразы и мысли
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
            Записывай то, что зацепило. Фразу можно потом добавить в слова.
          </p>
        </header>

        <NotesPanel
          notes={state?.notes ?? []}
          promotedIds={promotedIds}
          promotingId={promotingId}
          onAdd={addNote}
          onUpdate={updateNote}
          onTogglePin={togglePin}
          onDelete={deleteNote}
          onPromote={promoteNote}
          onPlayAudio={onPlayAudio}
        />
      </section>
    </div>
  );
}
