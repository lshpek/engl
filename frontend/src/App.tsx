import { useCallback, useEffect, useRef, useState } from "react";
import { CoursesScreen } from "./features/courses/CoursesScreen";
import { FluencyDrillScreen } from "./features/fluency/FluencyDrillScreen";
import { FSRSReviewScreen } from "./features/fsrs/FSRSReviewScreen";
import { UnitInputScreen } from "./features/input/UnitInputScreen";
import { TutorReminderBridge } from "./features/tutor/TutorReminderBridge";
import { TutorScreen } from "./features/tutor/TutorScreen";
import { PracticeHubScreen } from "./features/practice/PracticeHubScreen";
import { QuizScreen } from "./features/quiz/QuizScreen";
import { LearningSettingsSheet } from "./features/settings/LearningSettingsSheet";
import { QuestHubScreen } from "./features/quest/QuestHubScreen";
import { ShadowingLabScreen } from "./features/shadowing/ShadowingLabScreen";
import { SparringQuestScreen } from "./features/sparring/SparringQuestScreen";
import { VaultProgressScreen } from "./features/vault/VaultProgressScreen";
import type { StudyFilter } from "./features/vault/StudyStartSheet";
import { apiGet } from "./shared/api/client";
import { useAudioPlayer } from "./shared/hooks/useAudioPlayer";
import type { QuestTodayResponse } from "./shared/types/mvp";
import { BottomNav, type RootTab } from "./shared/ui/BottomNav";
import { ErrorBoundary } from "./shared/ui/ErrorBoundary";
import { PhoneFrameShell } from "./shared/ui/PhoneFrameShell";
import { HubSkeleton } from "./shared/ui/SkeletonCard";

export type SessionView = "none" | "quiz" | "fsrs" | "input" | "shadowing" | "sparring" | "fluency";
const PHONE_FRAME_KEY = "bringl_phone_frame_mode";

export function App() {
  const [rootTab, setRootTab] = useState<RootTab>("today");
  const [session, setSession] = useState<SessionView>("none");
  const [quest, setQuest] = useState<QuestTodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const questAbortRef = useRef<AbortController | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [phoneFrameMode, setPhoneFrameMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = window.localStorage.getItem(PHONE_FRAME_KEY);
    return saved === null ? true : saved === "true";
  });
  const [learningSettingsOpen, setLearningSettingsOpen] = useState(false);
  const [studyFilter, setStudyFilter] = useState<StudyFilter | null>(null);

  const { isPlaying, currentTime, voice, setVoice, play, stop, unlockAudio } = useAudioPlayer();

  const togglePhoneFrame = () => {
    setPhoneFrameMode((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") window.localStorage.setItem(PHONE_FRAME_KEY, String(next));
      return next;
    });
  };

  const refreshQuest = useCallback(async () => {
    questAbortRef.current?.abort();
    const controller = new AbortController();
    questAbortRef.current = controller;
    try {
      const data = await apiGet<QuestTodayResponse>("/api/v1/quest/today", { signal: controller.signal });
      setQuest(data);
      setError(null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Не удалось загрузить план на сегодня");
    }
  }, []);

  useEffect(() => {
    void refreshQuest();
    return () => questAbortRef.current?.abort();
  }, [refreshQuest]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [rootTab, session, quest?.unit_id]);

  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "Сетевая ошибка");
    };
    window.addEventListener("unhandledrejection", onRejection);
    return () => window.removeEventListener("unhandledrejection", onRejection);
  }, []);

  const openRootTab = useCallback(
    (tab: RootTab) => {
      unlockAudio();
      stop();
      setSession("none");
      setRootTab(tab);
    },
    [stop, unlockAudio]
  );

  const openSession = useCallback(
    (next: Exclude<SessionView, "none">) => {
      unlockAudio();
      stop();
      setSession(next);
      setStudyFilter(null);
    },
    [stop, unlockAudio]
  );

  const exitSession = useCallback(() => {
    stop();
    setSession("none");
    setStudyFilter(null);
  }, [stop]);

  const startVaultStudy = useCallback(
    (filter: StudyFilter) => {
      unlockAudio();
      stop();
      setStudyFilter(filter);
      setSession("quiz");
    },
    [stop, unlockAudio]
  );

  const handleSimplePlay = useCallback(
    (url: string | null, text: string) => play({ audioUrl: url, fallbackText: text }),
    [play]
  );

  const isFixedSession =
    session === "sparring" || session === "fsrs" || (session === "none" && rootTab === "notebook");

  return (
    <PhoneFrameShell phoneFrameMode={phoneFrameMode} onTogglePhoneFrame={togglePhoneFrame}>
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-surface-canvas text-ink-primary">
        <div aria-hidden="true" className="bg-ambient-bloom pointer-events-none absolute inset-0" />

        <main
          ref={mainScrollRef}
          className={
            isFixedSession
              ? "relative flex min-h-0 flex-1 flex-col overflow-hidden"
              : "no-scrollbar relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
          }
        >
          <div
            className={`mx-auto flex w-full max-w-md flex-col px-4 ${
              isFixedSession
                ? "h-full min-h-0"
                : session !== "none"
                  ? "min-h-full pb-8"
                  : "min-h-full pb-6 pt-[calc(max(env(safe-area-inset-top),14px)+6px)]"
            }`}
          >
            <ErrorBoundary
              onReset={() => {
                setSession("none");
                setRootTab("today");
                void refreshQuest();
              }}
            >
              {error && (
                <div className="my-3 rounded-card border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-brand-danger">
                  <p>Ошибка связи с сервером: {error}</p>
                  <button
                    type="button"
                    onClick={() => void refreshQuest()}
                    className="tap-press touch-target mt-2.5 inline-flex h-9 items-center rounded-control bg-white/10 px-3 text-xs font-medium text-ink-primary"
                  >
                    Обновить
                  </button>
                </div>
              )}

              {!quest && !error && <HubSkeleton />}

              {quest && session === "none" && rootTab === "today" && (
                <QuestHubScreen
                  quest={quest}
                  onOpenSession={openSession}
                  onProgressChanged={() => void refreshQuest()}
                  onUnlockAudio={unlockAudio}
                  onOpenSettings={() => setLearningSettingsOpen(true)}
                />
              )}
              {quest && session === "none" && rootTab === "practice" && (
                <PracticeHubScreen
                  quest={quest}
                  onOpenSession={openSession}
                  onProgressChanged={() => void refreshQuest()}
                  onUnlockAudio={unlockAudio}
                  onOpenSettings={() => setLearningSettingsOpen(true)}
                />
              )}
              {quest && session === "none" && rootTab === "courses" && (
                <CoursesScreen onProgressChanged={() => void refreshQuest()} />
              )}
              {quest && session === "none" && rootTab === "vault" && (
                <VaultProgressScreen
                  currentVoice={voice}
                  onSelectVoice={setVoice}
                  onPlayAudio={(url, text, v) => play({ audioUrl: url, fallbackText: text, voice: v })}
                  onStartStudy={startVaultStudy}
                />
              )}
              {quest && session === "none" && rootTab === "notebook" && (
                <TutorScreen
                  onPlayAudio={handleSimplePlay}
                  onProgressChanged={() => void refreshQuest()}
                />
              )}
              {quest && session === "fsrs" && (
                <FSRSReviewScreen
                  onPlayAudio={handleSimplePlay}
                  onProgressChanged={() => void refreshQuest()}
                  onGoToInput={() => openSession("input")}
                  onBack={exitSession}
                />
              )}
              {quest && session === "quiz" && (
                <QuizScreen
                  onPlayAudio={handleSimplePlay}
                  onProgressChanged={() => void refreshQuest()}
                  onGoToInput={() => openSession("input")}
                  onBack={exitSession}
                  studyFilter={studyFilter}
                />
              )}
              {quest && session === "input" && (
                <UnitInputScreen
                  unitId={quest.unit_id}
                  inputDone={quest.input_done}
                  isPlaying={isPlaying}
                  currentTime={currentTime}
                  onPlayAudio={(url, text, rate) => play({ audioUrl: url, fallbackText: text, rate })}
                  onStopAudio={stop}
                  onProgressChanged={() => void refreshQuest()}
                  onBack={exitSession}
                />
              )}
              {quest && session === "shadowing" && (
                <ShadowingLabScreen
                  unitId={quest.unit_id}
                  voice={voice}
                  shadowingDone={quest.shadowing_done}
                  isPlaying={isPlaying}
                  currentTime={currentTime}
                  onPlayAudio={(url, text, rate, loop, onEnded) =>
                    play({ audioUrl: url, fallbackText: text, rate, loop, onEnded })
                  }
                  onStopAudio={stop}
                  onProgressChanged={() => void refreshQuest()}
                  onBack={exitSession}
                />
              )}
              {quest && session === "sparring" && (
                <SparringQuestScreen
                  unitId={quest.unit_id}
                  onPlayAudio={handleSimplePlay}
                  onStopAudio={stop}
                  onProgressChanged={() => void refreshQuest()}
                  onBack={exitSession}
                />
              )}
              {quest && session === "fluency" && (
                <FluencyDrillScreen
                  unitId={quest.unit_id}
                  onProgressChanged={() => void refreshQuest()}
                  onBack={exitSession}
                />
              )}
            </ErrorBoundary>
          </div>
        </main>

        {session === "none" && (
          <BottomNav activeTab={rootTab} dueCount={quest?.due_cards_count ?? 0} onSelect={openRootTab} />
        )}
        {learningSettingsOpen && (
          <LearningSettingsSheet
            onClose={() => setLearningSettingsOpen(false)}
            onSettingsChanged={() => void refreshQuest()}
          />
        )}
        <TutorReminderBridge />
      </div>
    </PhoneFrameShell>
  );
}

export default App;
