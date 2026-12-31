import { BookOpen, ChevronRight, Loader2, MessagesSquare, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import { ModalPortal } from "../../shared/ui/ModalPortal";

export type StudySection = "word" | "phrase" | "slang";
export type StudyLevel = "A1" | "A2" | "B1" | "B2";
export interface StudyFilter {
  unitType: StudySection;
  cefr: StudyLevel;
}

interface StudyStartResponse {
  unit_type: StudySection;
  cefr_level: StudyLevel;
  mode: "review" | "new" | "empty";
  due_in_scope: number;
  enrolled_new: number;
  available_new: number;
  daily_new_limit: number;
  detail: string;
}

interface StudyStartSheetProps {
  currentLevel: string;
  onClose: () => void;
  onStart: (filter: StudyFilter) => void;
}

const LEVELS: readonly StudyLevel[] = ["A1", "A2", "B1", "B2"];
const SECTIONS: readonly { id: StudySection; label: string; hint: string; icon: typeof BookOpen }[] = [
  { id: "word", label: "Слова", hint: "База для понимания", icon: BookOpen },
  { id: "phrase", label: "Фразы", hint: "Готовые выражения", icon: MessagesSquare },
  { id: "slang", label: "Сленг", hint: "Живая речь", icon: Sparkles },
];

function normalizeLevel(value: string): StudyLevel {
  return LEVELS.includes(value as StudyLevel) ? (value as StudyLevel) : "A1";
}

export function StudyStartSheet({ currentLevel, onClose, onStart }: StudyStartSheetProps) {
  const [section, setSection] = useState<StudySection>("word");
  const [level, setLevel] = useState<StudyLevel>(() => normalizeLevel(currentLevel));
  const [counts, setCounts] = useState<Partial<Record<StudySection, number>>>({});
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      SECTIONS.map(async (item) => {
        try {
          const res = await apiGet<{ total: number }>(
            `/api/v1/vault/lexicon?cefr=${level}&unit_type=${item.id}&limit=1`
          );
          return [item.id, res.total] as const;
        } catch {
          return [item.id, 0] as const;
        }
      })
    ).then((pairs) => {
      if (!cancelled) setCounts(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
  }, [level]);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiPost<Record<string, unknown>, StudyStartResponse>("/api/v1/fsrs/start-study", {
        unit_type: section,
        cefr_level: level,
        limit: 30,
      });
      if (res.mode === "empty") {
        setNotice(res.detail);
        return;
      }
      onStart({ unitType: section, cefr: level });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Не удалось начать обучение. Попробуй ещё раз.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" aria-label="Начать учить" onClick={onClose} className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-md sm:items-center sm:p-4">
        <div onClick={(event) => event.stopPropagation()} className="sheet-up surface-l1 flex max-h-[92dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[26px]">
          <header className="flex shrink-0 items-start justify-between gap-3 px-5 pb-2 pt-5">
            <div>
              <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">Словарь</p>
              <h3 className="mt-1 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">Что учим сегодня?</h3>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">Повторения всегда идут первыми. Новые единицы добавим только после них.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Закрыть" className="tap-press -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </header>

          <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-3">
            <div className="space-y-2">
              <div className="text-xs font-medium text-ink-secondary">Материал</div>
              <div className="grid grid-cols-3 gap-2">
                {SECTIONS.map((item) => {
                  const active = section === item.id;
                  const Icon = item.icon;
                  return (
                    <button key={item.id} type="button" onClick={() => setSection(item.id)} aria-pressed={active} className={`tap-press rounded-[18px] border p-3 text-left transition-colors ${active ? "border-brand-soft/50 bg-brand-soft/15" : "border-white/[0.06] bg-white/[0.025]"}`}>
                      <Icon className={`h-4 w-4 ${active ? "text-brand-soft" : "text-ink-tertiary"}`} strokeWidth={1.75} />
                      <div className={`mt-2 text-xs font-semibold ${active ? "text-brand-soft" : "text-ink-primary"}`}>{item.label}</div>
                      <div className="mt-0.5 text-[10px] leading-tight text-ink-tertiary">{counts[item.id] ?? "…"}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-ink-secondary">Уровень</div>
              <div className="grid grid-cols-4 gap-1.5">
                {LEVELS.map((value) => (
                  <button key={value} type="button" onClick={() => setLevel(value)} aria-pressed={level === value} className={`tap-press h-10 rounded-[12px] border text-xs font-semibold ${level === value ? "border-brand-soft/50 bg-brand-soft/15 text-brand-soft" : "border-white/[0.06] bg-white/[0.025] text-ink-secondary"}`}>
                    {value}
                  </button>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-ink-tertiary">Фразы и сленг начинаются с A2. Если на выбранном уровне пусто — попробуй другой уровень.</p>
            </div>

            {notice && <p role="status" className="rounded-[14px] border border-brand-soft/20 bg-brand-soft/10 px-3 py-2.5 text-xs leading-relaxed text-brand-soft">{notice}</p>}
            {error && <p role="alert" className="rounded-[14px] border border-brand-danger/20 bg-brand-danger/10 px-3 py-2.5 text-xs leading-relaxed text-brand-danger">{error}</p>}
          </div>

          <footer className="shrink-0 border-t border-white/[0.06] bg-[#0b110e]/60 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
            <button type="button" onClick={() => void start()} disabled={starting} className="btn-primary relative flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] text-[15px] font-semibold disabled:opacity-60">
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
              {starting ? "Готовим тренировку..." : "Начать учить"}
              {!starting && <ChevronRight className="absolute right-4 h-4 w-4 opacity-70" />}
            </button>
          </footer>
        </div>
      </div>
    </ModalPortal>
  );
}
