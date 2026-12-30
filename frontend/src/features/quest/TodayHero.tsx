import { ArrowRight, Sparkles } from "lucide-react";
import type { QuestTodayResponse } from "../../shared/types/mvp";
import { ACT_META, pluralWords, type PracticeTarget, type TodayAct } from "./todayMeta";

interface TodayHeroProps {
  quest: QuestTodayResponse;
  completedSteps: number;
  allDone: boolean;
  nextAct: TodayAct;
  onLaunch: (target: PracticeTarget) => void;
}

export function TodayHero({
  quest,
  allDone,
  nextAct,
  completedSteps,
  onLaunch,
}: TodayHeroProps) {
  const nextMeta = ACT_META[nextAct.target];
  const NextIcon = allDone ? Sparkles : nextMeta.icon;
  const nextTile = allDone
    ? "from-[#3A2F1A] to-[#1A1409] text-[#F2C879]"
    : nextMeta.tile;
  const dueWord = pluralWords(quest.due_cards_count);

  let nextDescription = "";
  if (allDone) {
    nextDescription =
      "Четыре шага на сегодня сделаны. Можно закрепить результат: расскажи историю за 30, 20 и 15 секунд.";
} else if (nextAct.target === "quiz" || nextAct.target === "fsrs") {
    nextDescription = `Повтори ${quest.due_cards_count} ${dueWord}. Это займёт пару минут.`;
  } else if (nextAct.target === "input") {
    nextDescription = quest.unit_title
      ? `Тема «${quest.unit_title}»: послушай историю, прочитай её и разбери новые фразы.`
      : "Послушай короткую историю, прочитай её и разбери новые фразы.";
  } else if (nextAct.target === "shadowing") {
    nextDescription = "Повтори 3 фразы за диктором — и шаг будет засчитан.";
  } else if (nextAct.target === "sparring") {
    nextDescription = "Ответь собеседнику по-английски и используй нужные фразы в ответе.";
  }

  let ctaLabel = `Начать · ${nextAct.title}`;
  if (allDone) {
    ctaLabel = "Потренировать скорость речи";
    } else if ((nextAct.target === "quiz" || nextAct.target === "fsrs") && quest.due_cards_count > 0) {
    ctaLabel = `Начать повторение · ${quest.due_cards_count} ${dueWord}`;
  } else if (completedSteps > 0) {
    ctaLabel = `Продолжить · ${nextAct.title}`;
  }

  return (
    <section className="app-hero relative overflow-hidden rounded-[26px] p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-8 -right-2 select-none font-display text-[126px] leading-none text-white/[0.04]"
      >
        {allDone ? "✓" : String(nextAct.num).padStart(2, "0")}
      </div>

      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-[#F2C879]">
          {allDone ? "План на сегодня выполнен" : "Следующий шаг"}
        </p>
        <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-secondary">
          сегодня {completedSteps} из 4
        </span>
      </div>

      <div className="mt-4 flex items-start gap-3">
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${nextTile}`}
        >
          <NextIcon className="h-6 w-6" strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-[29px] leading-none tracking-[-0.01em] text-ink-primary">
            {allDone ? "Отличная работа!" : nextAct.title}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
            {nextDescription}
          </p>
        </div>
      </div>

      <div
        className="surface-track mt-4 h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label="Шаги на сегодня"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={completedSteps}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#86C7AE] to-[#F2C879] transition-[width] duration-500"
          style={{ width: `${(completedSteps / 4) * 100}%` }}
        />
      </div>

      <button
        type="button"
        onClick={() => onLaunch(allDone ? "fluency" : nextAct.target)}
        className="btn-primary touch-manipulation mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-control text-sm font-semibold"
      >
        {ctaLabel}
        <ArrowRight className="h-4 w-4" strokeWidth={2} />
      </button>
    </section>
  );
}
