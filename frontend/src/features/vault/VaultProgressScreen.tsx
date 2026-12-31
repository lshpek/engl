import { ChevronRight, Play, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type {
  FSRSOptimizeResponse,
  VaultLexiconResponse,
  VaultLexiconRow,
  VaultOverviewResponse,
} from "../../shared/types/vault";
import { VaultLexiconList, type LexiconSectionFilter } from "./VaultLexiconList";
import { VaultMetricsPanel } from "./VaultMetricsPanel";
import { VaultSettingsSheet } from "./VaultSettingsSheet";
import { StudyStartSheet, type StudyFilter } from "./StudyStartSheet";

interface VaultProgressScreenProps {
  currentVoice: string;
  onSelectVoice: (voice: string) => void;
  onPlayAudio: (audioUrl: string | null, fallbackText: string, voice?: string) => void;
  onStartStudy?: (filter: StudyFilter) => void;
}

const PAGE_SIZE = 50;

export function VaultProgressScreen({
  currentVoice,
  onSelectVoice,
  onPlayAudio,
  onStartStudy,
}: VaultProgressScreenProps) {
  const [overview, setOverview] = useState<VaultOverviewResponse | null>(null);
  const [lexicon, setLexicon] = useState<VaultLexiconRow[]>([]);
  const [lexiconTotal, setLexiconTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState<LexiconSectionFilter>("all");
  const [cefrFilter, setCefrFilter] = useState("ALL");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [optMsg, setOptMsg] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);

  const overviewAbortRef = useRef<AbortController | null>(null);
  const lexiconAbortRef = useRef<AbortController | null>(null);
  const lexiconRequestIdRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 260);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadOverview = useCallback(async () => {
    overviewAbortRef.current?.abort();
    const controller = new AbortController();
    overviewAbortRef.current = controller;
    try {
      const data = await apiGet<VaultOverviewResponse>("/api/v1/vault/overview", {
        signal: controller.signal,
      });
      setOverview(data);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }, []);

  const loadLexicon = useCallback(
    async (offset = 0, append = false) => {
      const requestId = ++lexiconRequestIdRef.current;
      lexiconAbortRef.current?.abort();
      const controller = new AbortController();
      lexiconAbortRef.current = controller;
      const qs = new URLSearchParams({
        search: debouncedSearch,
        status: statusFilter,
        cefr: cefrFilter,
        unit_type: sectionFilter,
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (append) setLoadingMore(true);
      if (!append) {
        setLoadingMore(false);
        setLexicon([]);
        setLexiconTotal(0);
      }
      try {
        const data = await apiGet<VaultLexiconResponse>(`/api/v1/vault/lexicon?${qs.toString()}`, {
          signal: controller.signal,
        });
        if (requestId !== lexiconRequestIdRef.current) return;
        setLexiconTotal(data.total);
        setLexicon((prev) => (append ? [...prev, ...data.items] : data.items));
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (requestId === lexiconRequestIdRef.current) setLoadingMore(false);
      }
    },
    [debouncedSearch, statusFilter, cefrFilter, sectionFilter],
  );

  useEffect(() => {
    void loadOverview();
    return () => overviewAbortRef.current?.abort();
  }, [loadOverview]);

  useEffect(() => {
    void loadLexicon(0, false);
    return () => lexiconAbortRef.current?.abort();
  }, [loadLexicon]);

  const handleRewriteLeech = async (lexiconItemId: number) => {
    setOptMsg(null);
    try {
      const res = await apiPost<undefined, { detail: string }>(
        `/api/v1/vault/leeches/${lexiconItemId}/rewrite`
      );
      setOptMsg(res.detail);
      await loadLexicon(0, false);
    } catch (err: unknown) {
      setOptMsg(
        err instanceof Error
          ? err.message
          : "Не удалось подобрать новый пример. Попробуй ещё раз."
      );
    }
  };

  const handleOptimize = async () => {
    if (optimizing) return;
    setOptimizing(true);
    setOptMsg(null);
    try {
      const res = await apiPost<undefined, FSRSOptimizeResponse>("/api/v1/fsrs/optimize");
      setOptMsg(res.detail);
      await loadOverview();
    } catch (err: unknown) {
      setOptMsg(
        err instanceof Error ? err.message : "Не удалось обновить расписание. Попробуй ещё раз."
      );
    } finally {
      setOptimizing(false);
    }
  };

  return (
    <div className="panel-in space-y-4 pb-2">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-ink-tertiary">
            Твой словарь
          </p>
          <h1 className="mt-1.5 font-display text-[36px] leading-none tracking-[-0.02em] text-ink-primary">
            Словарь
          </h1>
        </div>
        {overview && (
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Настройки голоса и повторений"
            className="tap-press surface-l1 mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] text-ink-secondary hover:text-ink-primary"
          >
            <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        )}
      </header>

      <p className="-mt-2 text-[11px] leading-relaxed text-ink-secondary">
        Слова и фразы из твоих текстов и разговоров — в одном месте.
      </p>

      <button
        type="button"
        onClick={() => setStudyOpen(true)}
        className="tap-press group relative flex w-full items-center gap-3.5 overflow-hidden rounded-[24px] border border-brand-soft/25 bg-gradient-to-br from-[#173d31] via-[#102a22] to-[#0b1512] p-4 text-left shadow-[0_18px_45px_-22px_rgba(134,199,174,0.55)]"
      >
        <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-brand-soft/10 blur-2xl" />
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-brand-soft text-[#07120e] shadow-lg shadow-brand-soft/20">
          <Play className="ml-0.5 h-5 w-5" fill="currentColor" strokeWidth={1.5} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold tracking-[-0.01em] text-ink-primary">Начать учить</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">Сначала повторение · потом новые слова, фразы или сленг</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-brand-soft transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
      </button>

      {optMsg && !settingsOpen && (
        <div
          role="status"
          className="surface-active rounded-control px-3 py-2 text-xs leading-relaxed text-brand-soft"
        >
          {optMsg}
        </div>
      )}

      {overview && <VaultMetricsPanel overview={overview} />}

      <section className="space-y-3">
        <header className="px-1">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Слова и фразы
          </p>
          <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
            Что уже собрано
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
            Нажми на слово, чтобы услышать. Справа — как далеко оно у тебя.
          </p>
        </header>

        <VaultLexiconList
          items={lexicon}
          totalCount={lexiconTotal}
          hasMore={lexicon.length < lexiconTotal}
          loadingMore={loadingMore}
          onLoadMore={() => void loadLexicon(lexicon.length, true)}
          search={search}
          statusFilter={statusFilter}
        sectionFilter={sectionFilter}
        onSectionChange={setSectionFilter}
        cefrFilter={cefrFilter}
        onCefrChange={setCefrFilter}
        onSearchChange={setSearch}
          onStatusChange={setStatusFilter}
          onPlayAudio={(url, txt) => onPlayAudio(url, txt)}
          onRewriteLeech={(id) => void handleRewriteLeech(id)}
        />
      </section>

      {settingsOpen && overview && (
        <VaultSettingsSheet
          overview={overview}
          currentVoice={currentVoice}
          optimizing={optimizing}
          optMsg={optMsg}
          onSelectVoice={onSelectVoice}
          onPreviewVoice={(v) => onPlayAudio(null, "Ready to practice English today?", v)}
          onOptimize={() => void handleOptimize()}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {studyOpen && overview && (
        <StudyStartSheet
          currentLevel={overview.cefr_level}
          onClose={() => setStudyOpen(false)}
          onStart={(filter) => {
            setStudyOpen(false);
            onStartStudy?.(filter);
          }}
        />
      )}
    </div>
  );
}
