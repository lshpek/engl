import { AlertTriangle, RefreshCw, Search, Volume2, X } from "lucide-react";
import { useState } from "react";
import type { VaultLexiconRow, VocabStatus } from "../../shared/types/vault";

export type LexiconSectionFilter = "all" | "word" | "phrase" | "slang";

interface VaultLexiconListProps {
  items: VaultLexiconRow[];
  totalCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  search: string;
  statusFilter: string;
  sectionFilter?: LexiconSectionFilter;
  onSectionChange?: (val: LexiconSectionFilter) => void;
  cefrFilter?: string;
  onCefrChange?: (val: string) => void;
  onSearchChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onRewriteLeech?: (lexiconItemId: number) => void;
}

const STATUS_META: Record<VocabStatus, { label: string; hint: string; style: string }> = {
  new: { label: "Новое", hint: "Ещё не встречалось в тренировках", style: "bg-white/[0.04] text-ink-tertiary" },
  learning: { label: "Учу", hint: "Слово уже в тренировках", style: "bg-[#142B22] text-brand-soft" },
  passive: { label: "Узнаю", hint: "Понимаю, когда слышу или читаю", style: "bg-[#C6A76E]/12 text-[#E5CFA3]" },
  active: { label: "Говорю", hint: "Использую сам в речи", style: "bg-[#146B4E]/22 text-brand-success" },
};

export function VaultLexiconList({
  items,
  totalCount,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  search,
  statusFilter,
  sectionFilter: controlledSection,
  onSectionChange,
  cefrFilter = "ALL",
  onCefrChange,
  onSearchChange,
  onStatusChange,
  onPlayAudio,
  onRewriteLeech,
}: VaultLexiconListProps) {
  const [internalSection, setInternalSection] = useState<LexiconSectionFilter>("all");
  const section = controlledSection ?? internalSection;
  const setSection = (next: LexiconSectionFilter) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  const overallTotal = totalCount ?? items.length;
  const sections: Array<{ id: LexiconSectionFilter; label: string }> = [
    { id: "all", label: "Всё" },
    { id: "word", label: "Слова" },
    { id: "phrase", label: "Фразы" },
    { id: "slang", label: "Сленг" },
  ];
  const sectionTitles: Record<LexiconSectionFilter, string> = {
    all: "Всё",
    word: "Слова",
    phrase: "Фразы",
    slang: "Сленг",
  };
  const filters: Array<{ id: string; label: string; isLeech?: boolean }> = [
    { id: "all", label: "Все" },
    { id: "active", label: "Говорю" },
    { id: "passive", label: "Узнаю" },
    { id: "learning", label: "Учу" },
    { id: "leech", label: "Трудные", isLeech: true },
    { id: "new", label: "Новые" },
  ];
  const levelTabs: Array<{ id: string; label: string }> = [
    { id: "ALL", label: "Все" },
    { id: "A1", label: "A1" },
    { id: "A2", label: "A2" },
    { id: "B1", label: "B1" },
    { id: "B2", label: "B2" },
  ];

  const renderGroup = (title: string, rows: VaultLexiconRow[]) => (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <h3 className="font-display text-[24px] leading-none tracking-[-0.01em] text-ink-primary">
          {title}
        </h3>
        <span className="tabular-nums font-mono text-[10px] text-ink-tertiary">{rows.length}</span>
      </div>
      <div className="surface-l1 divide-y divide-white/[0.06] overflow-hidden rounded-[22px]">
        {rows.map((item) => {
          const status = STATUS_META[item.status];
          const phraseLike =
            item.pos.toLowerCase() === "slang" ||
            ["phrase", "phrasal_verb", "collocation", "idiom"].includes(item.pos.toLowerCase()) ||
            item.headword.includes(" ");
          const title = item.headword || item.chunk_en;
          const subtitle = phraseLike
            ? item.chunk_ru
            : `${item.chunk_en} · ${item.chunk_ru}`;
          return (
            <div key={item.lexicon_item_id} className="flex items-center gap-2 px-3 py-2.5">
              <button
                type="button"
                onClick={() => onPlayAudio(item.audio_path, item.chunk_en)}
                aria-label={`Послушать: ${item.chunk_en}`}
                className="tap-press touch-manipulation flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-lg py-0.5 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-surface-l2 text-brand-soft">
                  <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink-primary">
                    {title}
                  </span>
                  <span className="block truncate text-xs text-ink-secondary">
                    {subtitle} · <span className="text-ink-tertiary">{item.cefr_level}</span>
                  </span>
                </span>
              </button>

              {item.is_leech ? (
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full bg-[#C6A76E]/12 px-2 py-0.5 text-[10px] font-medium text-brand-warn">
                    Трудное
                  </span>
                  <button
                    type="button"
                    onClick={() => onRewriteLeech?.(item.lexicon_item_id)}
                    title={`Забывалось ${item.lapses_count} раз — показать в новом примере`}
                    aria-label={`Показать слово «${item.chunk_en}» в новом примере`}
                    className="tap-press touch-target touch-manipulation inline-flex h-8 items-center gap-1 rounded-control border border-[#C6A76E]/25 bg-[#C6A76E]/10 px-2 text-[10px] font-medium text-brand-warn"
                  >
                    <RefreshCw className="h-3 w-3" strokeWidth={1.9} />
                    <span>Ещё пример</span>
                  </button>
                </div>
              ) : (
                <span
                  title={status.hint}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium ${status.style}`}
                >
                  {status.label}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const remaining = Math.max(0, overallTotal - items.length);
  const hasActiveFilters = section !== "all" || cefrFilter !== "ALL" || statusFilter !== "all" || search.trim().length > 0;
  const resetFilters = () => {
    setSection("all");
    onCefrChange?.("ALL");
    onStatusChange("all");
    onSearchChange("");
  };

  return (
    <section className="space-y-3">
      <div className="sticky top-0 z-10 -mx-1 space-y-2.5 rounded-[22px] border border-white/[0.06] bg-[#080d0b]/95 p-2 shadow-[0_14px_30px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl">
      <div className="surface-l1 grid grid-cols-4 gap-1 rounded-[18px] p-1">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            aria-pressed={section === s.id}
            className={`tap-press touch-manipulation flex h-10 items-center justify-center gap-1 rounded-[14px] text-[11px] font-medium ${
              section === s.id ? "app-tab-active" : "text-ink-tertiary"
            }`}
          >
            <span>{s.label}</span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
          strokeWidth={1.75}
        />
      <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Найти слово или фразу"
          placeholder="Найди слово или фразу..."
          className="surface-well h-11 w-full rounded-control pl-10 pr-3.5 text-sm text-ink-primary placeholder:text-ink-tertiary"
      />
      </div>

      <div className="no-scrollbar -mx-0.5 flex items-center gap-1.5 overflow-x-auto px-0.5">
        <span className="shrink-0 pr-0.5 text-[9px] font-medium uppercase tracking-[0.12em] text-ink-tertiary">Уровень</span>
        {levelTabs.map((lv) => (
          <button
            key={lv.id}
            type="button"
            onClick={() => onCefrChange?.(lv.id)}
            aria-pressed={cefrFilter === lv.id}
            className={`tap-press touch-target touch-manipulation inline-flex h-9 shrink-0 items-center rounded-control px-3 text-[11px] font-semibold ${
              cefrFilter === lv.id
                ? "surface-active text-ink-primary"
                : "surface-l1 text-ink-secondary"
            }`}
          >
            {lv.label}
          </button>
        ))}
      </div>

      <div className="no-scrollbar -mx-0.5 flex items-center gap-1.5 overflow-x-auto px-0.5">
        <span className="shrink-0 pr-0.5 text-[9px] font-medium uppercase tracking-[0.12em] text-ink-tertiary">Статус</span>
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onStatusChange(f.id)}
            aria-pressed={statusFilter === f.id}
            className={`tap-press touch-target touch-manipulation inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control px-3 text-[11px] font-medium ${
              statusFilter === f.id
                ? "surface-active text-ink-primary"
                : "surface-l1 text-ink-secondary"
            }`}
          >
            {f.isLeech && <AlertTriangle className="h-3.5 w-3.5 text-brand-warn" strokeWidth={1.75} />}
            <span>{f.label}</span>
          </button>
        ))}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            aria-label="Сбросить все фильтры словаря"
            className="tap-press inline-flex h-9 shrink-0 items-center gap-1 rounded-control px-2.5 text-[10px] font-medium text-ink-tertiary hover:text-ink-primary"
          >
            <X className="h-3 w-3" />
            Сбросить
          </button>
        )}
      </div>
      </div>

      <div className="flex items-center justify-between px-1">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
          {sectionTitles[section]} · по частоте
        </span>
        <span className="tabular-nums font-mono text-[9px] text-ink-tertiary">
          показано {items.length} из {overallTotal}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="surface-l1 rounded-[22px] px-4 py-8 text-center text-xs leading-relaxed text-ink-tertiary">
          Пока ничего не найдено. Попробуй другое слово или сбрось фильтр.
        </p>
      ) : (
        <div className="space-y-4">
          {renderGroup(sectionTitles[section], items)}
        </div>
      )}

      {hasMore && onLoadMore && (
        <button
          type="button"
          disabled={loadingMore}
          onClick={onLoadMore}
          className="btn-secondary touch-manipulation flex h-11 w-full items-center justify-center rounded-control text-xs font-medium disabled:opacity-50"
        >
          {loadingMore ? "Загружаем..." : `Показать ещё · осталось ${remaining}`}
        </button>
      )}
    </section>
  );
}
