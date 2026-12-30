import { useState } from "react";
import { ArrowRight, ChevronRight, SlidersHorizontal, Sparkles, Zap } from "lucide-react";
import type { SessionView } from "../../App";
import { apiPost } from "../../shared/api/client";
import type { QuestTodayResponse } from "../../shared/types/mvp";
import type { MiniModeResponse } from "../../shared/types/push";
import { hapticTap } from "../../shared/utils/haptics";
import { PracticeModeCard } from "./PracticeModeCard";
import {
  PRACTICE_MODES,
  nextPracticeModeId,
  practiceMode,
  type PracticeModeId,
} from "./practiceModes";

interface PracticeHubScreenProps {
  quest: QuestTodayResponse;
  onOpenSession: (session: Exclude<SessionView, "none">) => void;
  onProgressChanged: () => void;
  onUnlockAudio: () => void;
  onOpenSettings?: () => void;
}

function pluralWords(n: number): string {
  const mod100 = Math.abs(n) % 100;
  const mod10 = mod100 % 10;
  if (mod100 >= 11 && mod100 <= 14) return "слов";
  if (mod10 === 1) return "слово";
  if (mod10 >= 2 && mod10 <= 4) return "слова";
  return "слов";
}

export function PracticeHubScreen({
  quest,
  onOpenSession,
  onProgressChanged,
  onUnlockAudio,
  onOpenSettings,
}: PracticeHubScreenProps) {
  const [miniLoading, setMiniLoading] = useState(false);
  const fsrsDone = quest.fsrs_done || quest.due_cards_count === 0;
  const doneCount = [fsrsDone, quest.input_done, quest.shadowing_done, quest.sparring_done].filter(
    Boolean,
  ).length;
  const allDone = doneCount === 4;
  const nextId = nextPracticeModeId(quest);
  const heroMode = practiceMode(nextId);
  const HeroIcon = allDone ? Sparkles : heroMode.icon;
  const heroTile = allDone
    ? "from-[#3A2F1A] to-[#1A1409] text-[#F2C879]"
    : heroMode.tile;
  const heroTitle = allDone ? "Отличная работа!" : heroMode.title;
  const heroAction = allDone ? "Потренировать скорость" : heroMode.action;

  let heroDescription = heroMode.description;
  if (allDone) {
    heroDescription =
      "Четыре шага на сегодня сделаны. Можно закрепить результат: расскажи историю за 30, 20 и 15 секунд.";
  } else if (heroMode.id === "quiz" || heroMode.id === "fsrs") {
    heroDescription = `Пора повторить: ${quest.due_cards_count} ${pluralWords(quest.due_cards_count)}. Это займёт пару минут.`;
  } else if (heroMode.id === "input" && quest.unit_title) {
    heroDescription = `Тема «${quest.unit_title}»: послушай историю, прочитай её и разбери новые фразы.`;
  } else if (heroMode.id === "shadowing") {
    heroDescription = "Повтори 3 фразы за диктором — и шаг будет засчитан.";
  }

  const doneByMode: Record<PracticeModeId, boolean> = {
    quiz: fsrsDone,
    fsrs: fsrsDone,
    input: quest.input_done,
    shadowing: quest.shadowing_done,
    sparring: quest.sparring_done,
    fluency: false,
  };

  const metaByMode: Record<PracticeModeId, string | undefined> = {
    quiz:
      !fsrsDone && quest.due_cards_count > 0
        ? `${quest.due_cards_count} ${pluralWords(quest.due_cards_count)}`
        : undefined,
    fsrs:
      !fsrsDone && quest.due_cards_count > 0
        ? `${quest.due_cards_count} ${pluralWords(quest.due_cards_count)}`
        : undefined,
    input: !quest.input_done && quest.unit_title ? quest.unit_title : undefined,
    shadowing: !quest.shadowing_done ? "3 фразы" : undefined,
    sparring: undefined,
    fluency: "дополнительно",
  };

  const launch = (mode: Exclude<SessionView, "none">): void => {
    hapticTap();
    onUnlockAudio();
    onOpenSession(mode);
  };

  const handleMini = async (): Promise<void> => {
    if (miniLoading) return;
    setMiniLoading(true);
    try {
      hapticTap();
      onUnlockAudio();
      await apiPost<undefined, MiniModeResponse>("/api/v1/quest/mini-mode");
      onProgressChanged();
      onOpenSession("quiz");
    } finally {
      setMiniLoading(false);
    }
  };

  return (
    <div className="panel-in space-y-6 pb-2">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-ink-tertiary">
            Тренировка
          </p>
          <h1 className="mt-1.5 font-display text-[36px] leading-none tracking-[-0.02em] text-ink-primary">
            Практика
          </h1>
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <span className="rounded-full border border-white/10 bg-surface-l1 px-3 py-2 font-mono text-[10px] text-ink-secondary">
            уровень <span className="text-brand-soft">{quest.cefr_level}</span>
          </span>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Настройки обучения"
              className="tap-press surface-l1 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:text-ink-primary"
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </header>

      <p className="-mt-2 text-[11px] leading-relaxed text-ink-secondary">
        Слова, текст, произношение и разговор. Начинай с любого места — или иди по следующему шагу.
      </p>

      <section className="app-hero relative overflow-hidden rounded-[26px] p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-8 -right-2 select-none font-display text-[126px] leading-none text-white/[0.04]"
        >
          {allDone ? "✓" : String(PRACTICE_MODES.findIndex((mode) => mode.id === nextId) + 1).padStart(2, "0")}
        </div>

        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-[#F2C879]">
            {allDone ? "План на сегодня выполнен" : "Следующий шаг"}
          </p>
          <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-secondary">
            сегодня {doneCount} из 4
          </span>
        </div>

        <div className="mt-4 flex items-start gap-3">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${heroTile}`}
          >
            <HeroIcon className="h-6 w-6" strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[29px] leading-none tracking-[-0.01em] text-ink-primary">
              {heroTitle}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
              {heroDescription}
            </p>
          </div>
        </div>

        <div
          className="surface-track mt-4 h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Шаги на сегодня"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={doneCount}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#86C7AE] to-[#F2C879] transition-[width] duration-500"
            style={{ width: `${(doneCount / 4) * 100}%` }}
          />
        </div>

        <button
          type="button"
          onClick={() => launch(nextId)}
          className="btn-primary touch-manipulation mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-control text-sm font-semibold"
        >
          {heroAction}
          <ArrowRight className="h-4 w-4" strokeWidth={2} />
        </button>
      </section>

      <section className="space-y-3">
        <header className="px-1">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Все упражнения
          </p>
          <h2 className="mt-1.5 font-display text-[27px] leading-none tracking-[-0.01em] text-ink-primary">
            Что потренируем?
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
            У каждого упражнения своя задача. Порядок не важен — выбирай то, что хочется сейчас.
          </p>
        </header>

        <div className="space-y-2.5">
          {PRACTICE_MODES.map((mode, index) => (
            <PracticeModeCard
              key={mode.id}
              mode={mode}
              index={index}
              isNext={!allDone && mode.id === nextId}
              done={doneByMode[mode.id]}
              meta={metaByMode[mode.id]}
              onClick={() => launch(mode.id)}
            />
          ))}
        </div>
      </section>

      <button
        type="button"
        disabled={miniLoading}
        onClick={() => void handleMini()}
        aria-busy={miniLoading}
        className="surface-l1 tap-press touch-manipulation flex w-full items-center gap-3 rounded-[22px] p-4 text-left disabled:opacity-50"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br from-[#413016] to-[#1D1408] text-brand-warn">
        <Zap className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-ink-primary">Мало времени?</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">
            Быстрое повторение: 5 слов за 3 минуты.
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary" strokeWidth={1.75} />
      </button>
    </div>
  );
}
