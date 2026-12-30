import { Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ReminderCategory, ReminderItem } from "../../shared/types/notebook";

interface RemindersPanelProps {
  reminders: ReminderItem[];
  loading: boolean;
  onAdd: (text: string, category: ReminderCategory) => Promise<void>;
  onToggle: (id: number, currentDone: boolean) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onResetDone: () => Promise<void>;
}

const CATEGORY_LABELS: Record<ReminderCategory, string> = {
  media: "Материалы",
  habit: "Привычка",
  rule: "Правило",
};

const QUICK_PRESETS: Array<{ label: string; text: string; category: ReminderCategory }> = [
  {
    label: "+ Видео на английском",
    text: "Посмотреть 3–5 коротких видео на английском и выписать 2 живые фразы",
    category: "media",
  },
  {
    label: "+ Подкаст 10 минут",
    text: "Послушать подкаст или видео на английском 10 минут",
    category: "media",
  },
  {
    label: "+ Повтор за диктором",
    text: "Повторить 3 фразы за диктором без опоры на текст",
    category: "habit",
  },
];

export function RemindersPanel({
  reminders,
  loading,
  onAdd,
  onToggle,
  onDelete,
  onResetDone,
}: RemindersPanelProps) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState<ReminderCategory>("media");
  const [filter, setFilter] = useState<"all" | ReminderCategory>("all");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      await onAdd(clean, category);
      setText("");
    } finally {
      setBusy(false);
    }
  };

  const activeCount = reminders.filter((r) => !r.done).length;
  const doneCount = reminders.length - activeCount;
  const visible = filter === "all" ? reminders : reminders.filter((r) => r.category === filter);

  return (
    <section className="surface-l1 space-y-4 rounded-[22px] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[#142B22] px-3 py-1 text-[11px] font-medium text-brand-soft">
            {reminders.length === 0 ? "Пока пусто" : `Осталось: ${activeCount}`}
          </span>
          {doneCount > 0 && (
            <span className="rounded-full bg-white/[0.04] px-3 py-1 text-[11px] text-ink-tertiary">
              Сделано: {doneCount}
            </span>
          )}
        </div>
        {doneCount > 0 && (
          <button
            type="button"
            onClick={() => void onResetDone()}
            className="btn-secondary tap-press touch-target touch-manipulation inline-flex h-9 shrink-0 items-center gap-1 rounded-control px-2.5 text-[11px] font-medium text-brand-soft"
            title="Снять галочки, чтобы начать новый день"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Новый день</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-ink-tertiary">
          Добавить в один клик
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={busy}
              onClick={() => void onAdd(p.text, p.category)}
              title={p.text}
              className="btn-secondary tap-press touch-target touch-manipulation inline-flex h-9 items-center rounded-control px-3 text-[11px] font-medium text-brand-soft disabled:opacity-50"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={(e) => void submit(e)} className="space-y-2.5">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Что сделать?"
          placeholder="Например: посмотреть видео на английском 10 минут"
          className="surface-well h-11 w-full rounded-control px-3.5 text-sm text-ink-primary placeholder:text-ink-tertiary"
        />
        <div className="surface-track grid grid-cols-3 gap-1 rounded-control p-1">
          {(["media", "habit", "rule"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`tap-press touch-manipulation h-9 rounded-[9px] text-xs font-medium ${
                category === cat ? "app-tab-active" : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="btn-primary touch-manipulation flex h-11 w-full items-center justify-center gap-1.5 rounded-control text-xs font-semibold disabled:opacity-50"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          <span>{busy ? "Добавляем..." : "Добавить напоминание"}</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
        <span className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-ink-tertiary">
          Показать
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "media", "habit", "rule"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              aria-pressed={filter === cat}
              className={`tap-press touch-target touch-manipulation h-8 shrink-0 rounded-control px-2.5 text-[11px] font-medium ${
                filter === cat ? "surface-active text-ink-primary" : "text-ink-secondary"
              }`}
            >
              {cat === "all" ? "Все" : CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="py-3 text-center text-xs text-ink-tertiary">Загружаем...</p>
      ) : visible.length === 0 ? (
        <p className="py-3 text-center text-xs leading-relaxed text-ink-tertiary">
          Пока пусто. Добавь первый шаг — он появится здесь.
        </p>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {visible.map((rem) => (
            <div key={rem.id} className="flex items-start justify-between gap-2 py-2">
              <button
                type="button"
                onClick={() => void onToggle(rem.id, rem.done)}
                aria-pressed={rem.done}
                className="touch-manipulation flex min-h-[44px] min-w-0 flex-1 items-start gap-3 py-1.5 text-left"
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors ${
                    rem.done
                      ? "border-[#34A882]/45 bg-[#146B4E]/28 text-brand-success"
                      : "border-white/20 bg-surface-well text-transparent"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[13px] leading-snug ${
                      rem.done ? "text-ink-tertiary line-through" : "text-ink-primary"
                    }`}
                  >
                    {rem.text}
                  </span>
                  <span className="mt-1 block text-[11px] text-ink-tertiary">
                    {CATEGORY_LABELS[rem.category]}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void onDelete(rem.id)}
                aria-label={`Удалить напоминание: ${rem.text}`}
                className="tap-press -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-tertiary hover:bg-white/[0.06] hover:text-brand-danger"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
