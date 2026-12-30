import { Check, Lightbulb, Minus, Plus, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type { CompleteInputResponse, UnitDetailResponse, UnitLexiconOut } from "../../shared/types/mvp";
import { TextSkeleton } from "../../shared/ui/SkeletonCard";
import { TopAppBar } from "../../shared/ui/TopAppBar";
import { hapticSuccess, hapticTap } from "../../shared/utils/haptics";
import { CoverageBadge } from "./CoverageBadge";
import { StoryReaderCard, type StoryToken } from "./StoryReaderCard";
import { WordPopover } from "./WordPopover";

interface UnitInputScreenProps {
  unitId: number | null;
  inputDone: boolean;
  isPlaying: boolean;
  currentTime: number;
  onPlayAudio: (audioUrl: string | null, fallbackText: string, rate?: number) => void;
  onStopAudio: () => void;
  onProgressChanged: () => void;
  onBack: () => void;
}

const unitCache = new Map<number, UnitDetailResponse>();

export function UnitInputScreen({
  unitId,
  inputDone,
  isPlaying,
  currentTime,
  onPlayAudio,
  onStopAudio,
  onProgressChanged,
  onBack,
}: UnitInputScreenProps) {
  const [unit, setUnit] = useState<UnitDetailResponse | null>(() =>
    unitId !== null ? unitCache.get(unitId) ?? null : null
  );
  const [loading, setLoading] = useState(() => (unitId !== null ? !unitCache.has(unitId) : false));
  const [showTranslation, setShowTranslation] = useState(false);
  const [showGrammar, setShowGrammar] = useState(false);
  const [rate, setRate] = useState<number>(1.0);
  const [completing, setCompleting] = useState(false);
  const [selectedLex, setSelectedLex] = useState<UnitLexiconOut | null>(null);
  const [enrolledIds, setEnrolledIds] = useState<number[]>([]);
  const [tappedIdx, setTappedIdx] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  const loadUnit = useCallback(async () => {
    abortRef.current?.abort();
    if (unitId === null) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const cached = unitCache.get(unitId);
    if (cached) {
      setUnit(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setSelectedLex(null);
    try {
      const data = await apiGet<UnitDetailResponse>(`/api/v1/units/${unitId}`, { signal: controller.signal });
      unitCache.set(unitId, data);
      setUnit(data);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setUnit(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [unitId]);

  useEffect(() => {
    void loadUnit();
    return () => {
      abortRef.current?.abort();
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    };
  }, [loadUnit]);

  const wordToLexMap = useMemo(() => {
    const map = new Map<string, UnitLexiconOut>();
    if (!unit) return map;
    for (const item of unit.lexicon_items) {
      map.set(item.headword.toLowerCase(), item);
      for (const part of item.cloze_target.toLowerCase().split(/\s+/)) {
        const clean = part.replace(/[^a-z']/g, "");
        if (clean.length >= 3 && !map.has(clean)) map.set(clean, item);
      }
    }
    return map;
  }, [unit]);

  const tokens = useMemo<StoryToken[]>(() => {
    if (!unit) return [];
    if (unit.story_timestamps_json && unit.story_timestamps_json.length > 0) {
      return unit.story_timestamps_json.map((t) => ({ word: t.word, start: t.start, end: t.end }));
    }
    return unit.story_text.split(/\s+/).filter(Boolean).map((word) => ({ word, start: -1, end: -1 }));
  }, [unit]);

  const handleWordClick = (rawWord: string, idx: number) => {
    hapticTap();
    const clean = rawWord.replace(/[^a-zA-Z']/g, "");
    if (!clean) return;
    setTappedIdx(idx);
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => setTappedIdx(null), 900);
    onPlayAudio(null, clean, 0.95);
    const matched = wordToLexMap.get(clean.toLowerCase()) ?? null;
    if (matched) setSelectedLex(matched);
  };

  const handleComplete = async () => {
    if (!unit || completing) return;
    setCompleting(true);
    try {
      await apiPost<undefined, CompleteInputResponse>(`/api/v1/units/${unit.id}/complete-input`);
      hapticSuccess();
      onProgressChanged();
      onBack();
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="panel-in space-y-4">
      <TopAppBar
        title="Слушать и читать"
        onBack={onBack}
        rightSlot={
          unit ? (
            <>
              <CoverageBadge unitId={unit.id} />
              <span className="tabular-nums text-xs font-medium text-brand-soft">Тема {unit.order_idx}</span>
            </>
          ) : undefined
        }
      />

      {loading && <TextSkeleton />}
      {!loading && !unit && <div className="py-12 text-center text-sm text-ink-secondary">Этот текст не найден.</div>}

      {!loading && unit && (
        <>
          <div className="space-y-1">
            <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-primary">{unit.title}</h2>
            <p className="text-xs text-ink-secondary">{unit.grammar_topic}</p>
          </div>

          <div className="flex items-start gap-2 rounded-[18px] border border-white/[0.06] bg-white/[0.025] p-3 text-[11px] leading-relaxed text-ink-secondary">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-warn" strokeWidth={1.8} />
            <p>
              <span className="font-medium text-ink-primary">Сначала послушай.</span> Потом прочитай
              и нажми на незнакомое слово — оно прозвучит отдельно.
            </p>
          </div>

          <section className="surface-l1 rounded-card border-l-[3px] border-l-[#146B4E] p-4">
            <button
              type="button"
              onClick={() => setShowGrammar((v) => !v)}
              className="touch-target flex min-h-[36px] w-full items-center justify-between text-left text-xs font-medium text-brand-soft"
            >
              <span>Подсказка по грамматике · 30 секунд</span>
              {showGrammar ? <Minus className="h-4 w-4 text-ink-tertiary" strokeWidth={1.75} /> : <Plus className="h-4 w-4 text-ink-tertiary" strokeWidth={1.75} />}
            </button>
            {showGrammar && (
              <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">{unit.grammar_micro_note}</p>
            )}
          </section>

          <StoryReaderCard
            tokens={tokens}
            translation={unit.story_translation}
            wordToLexMap={wordToLexMap}
            isPlaying={isPlaying}
            currentTime={currentTime}
            rate={rate}
            showTranslation={showTranslation}
            tappedIdx={tappedIdx}
            onToggleAudio={() =>
              isPlaying ? onStopAudio() : onPlayAudio(unit.story_audio_path, unit.story_text, rate)
            }
            onChangeRate={setRate}
            onToggleTranslation={() => setShowTranslation((v) => !v)}
            onWordClick={handleWordClick}
          />

          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between px-0.5">
              <h3 className="text-xs font-medium uppercase tracking-wider text-ink-secondary">Фразы из текста</h3>
              <span className="text-xs text-ink-tertiary">Нажми, чтобы разобрать</span>
            </div>
            <div className="surface-l1 divide-y divide-white/[0.06] overflow-hidden rounded-card">
              {unit.lexicon_items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedLex(item);
                    onPlayAudio(item.audio_path, item.chunk_en, 1.0);
                  }}
                  className="tap-press touch-manipulation flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-ink-primary">{item.chunk_en}</div>
                    <div className="truncate text-xs text-ink-secondary">{item.chunk_ru}</div>
                  </div>
                  <Volume2 className="h-4 w-4 shrink-0 text-ink-tertiary" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          </section>

          <button
            type="button"
            disabled={completing}
            onClick={() => void handleComplete()}
            className="btn-primary touch-manipulation flex h-[52px] w-full items-center justify-center gap-2 rounded-control text-[15px] font-semibold disabled:opacity-50"
          >
            {inputDone && <Check className="h-4 w-4" strokeWidth={2} />}
            <span>{inputDone ? "Чтение уже засчитано · вернуться" : "Завершить чтение"}</span>
          </button>

          {selectedLex && (
            <WordPopover
              item={selectedLex}
              enrolledIds={enrolledIds}
              onEnrolled={(id) => {
                setEnrolledIds((prev) => [...prev, id]);
                onProgressChanged();
              }}
              onPlayAudio={(url, txt) => onPlayAudio(url, txt, 1.0)}
              onClose={() => setSelectedLex(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
