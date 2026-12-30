import { useState } from "react";
import type { SessionView } from "../../App";
import { apiPost } from "../../shared/api/client";
import type { QuestTodayResponse } from "../../shared/types/mvp";
import type { MiniModeResponse } from "../../shared/types/push";
import { hapticTap } from "../../shared/utils/haptics";
import { QuestHeader } from "./QuestHeader";
import { TodayHero } from "./TodayHero";
import { TodayPlanCard } from "./TodayPlanCard";
import { TodayQuickStart } from "./TodayQuickStart";
import { TodayRemindersCard } from "./TodayRemindersCard";
import { UnitSwitcherModal } from "./UnitSwitcherModal";
import { pluralWords, type PracticeTarget, type TodayAct } from "./todayMeta";

interface QuestHubScreenProps {
  quest: QuestTodayResponse;
  onOpenSession: (session: Exclude<SessionView, "none">) => void;
  onProgressChanged: () => void;
  onUnlockAudio: () => void;
  onOpenSettings?: () => void;
}

export function QuestHubScreen({
  quest,
  onOpenSession,
  onProgressChanged,
  onUnlockAudio,
  onOpenSettings,
}: QuestHubScreenProps) {
  const [miniLoading, setMiniLoading] = useState(false);
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const dueWord = pluralWords(quest.due_cards_count);

  const acts: TodayAct[] = [
    {
      num: 1,
      title: "Умная тренировка",
      subtitle:
        quest.due_cards_count > 0
          ? `${quest.due_cards_count} ${dueWord} на сегодня`
          : "На сегодня всё",
      done: quest.fsrs_done || quest.due_cards_count === 0,
      target: "quiz",
    },
    {
      num: 2,
      title: "Слушать и читать",
      subtitle: quest.unit_title ?? "Короткая история со звуком",
      done: quest.input_done,
      target: "input",
    },
    {
      num: 3,
      title: "Произношение",
      subtitle: "Повтори за диктором",
      done: quest.shadowing_done,
      target: "shadowing",
    },
    {
      num: 4,
      title: "Разговор",
      subtitle: "Ответь собеседнику",
      done: quest.sparring_done,
      target: "sparring",
    },
  ];

  const completedSteps = acts.filter((a) => a.done).length;
  const allDone = completedSteps === acts.length;
  const nextAct = acts.find((a) => !a.done) ?? acts[3];

  const launch = (target: PracticeTarget) => {
    hapticTap();
    onUnlockAudio();
    onOpenSession(target);
  };

  const handleMiniMode = async () => {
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
      <QuestHeader quest={quest} onOpenSettings={onOpenSettings} />
      <TodayHero
        quest={quest}
        completedSteps={completedSteps}
        allDone={allDone}
        nextAct={nextAct}
        onLaunch={launch}
      />
      <TodayPlanCard
        acts={acts}
        allDone={allDone}
        nextAct={nextAct}
        onLaunch={launch}
        onChangeTopic={() => {
          hapticTap();
          setUnitModalOpen(true);
        }}
      />
      <TodayQuickStart
        miniLoading={miniLoading}
        onMini={() => void handleMiniMode()}
        onFluency={() => launch("fluency")}
      />
      <TodayRemindersCard />
      {unitModalOpen && (
        <UnitSwitcherModal
          currentUnitId={quest.unit_id}
          onClose={() => setUnitModalOpen(false)}
          onSwitched={onProgressChanged}
        />
      )}
    </div>
  );
}
