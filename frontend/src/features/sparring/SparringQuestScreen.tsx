import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiPost, apiPostForm } from "../../shared/api/client";
import { useAudioRecorder } from "../../shared/hooks/useAudioRecorder";
import type {
  PromoteGapResponse,
  SparringSessionResponse,
  SparringStartRequest,
} from "../../shared/types/sparring";
import { SparringSkeleton } from "../../shared/ui/SkeletonCard";
import { TopAppBar } from "../../shared/ui/TopAppBar";
import { hapticTap } from "../../shared/utils/haptics";
import { SparringDebriefCard } from "./SparringDebriefCard";
import { SparringInputBar } from "./SparringInputBar";
import { SparringMessageBubble } from "./SparringMessageBubble";
import { TargetChipsBar } from "./TargetChipsBar";

interface SparringQuestScreenProps {
  unitId: number | null;
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onStopAudio: () => void;
  onProgressChanged: () => void;
  onBack: () => void;
}

const sparringSessionCache = new Map<number, SparringSessionResponse>();

export function SparringQuestScreen({
  unitId,
  onPlayAudio,
  onStopAudio,
  onProgressChanged,
  onBack,
}: SparringQuestScreenProps) {
  const [session, setSession] = useState<SparringSessionResponse | null>(() =>
    unitId !== null ? sparringSessionCache.get(unitId) ?? null : null
  );
  const [loading, setLoading] = useState(() =>
    unitId !== null ? !sparringSessionCache.has(unitId) : false
  );
  const [sending, setSending] = useState(false);
  const [optimisticText, setOptimisticText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hideTutorText, setHideTutorText] = useState(false);
  const [promotedGapIds, setPromotedGapIds] = useState<number[]>([]);
  const [promotingGapId, setPromotingGapId] = useState<number | null>(null);
  const pendingVoiceSendRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const onPlayAudioRef = useRef(onPlayAudio);
  onPlayAudioRef.current = onPlayAudio;
  const recorder = useAudioRecorder();

  const startMission = useCallback(
    async (forceNew = false) => {
      if (unitId === null) {
        setLoading(false);
        return;
      }
      if (!forceNew) {
        const cached = sparringSessionCache.get(unitId);
        if (cached) {
          setSession(cached);
          setLoading(false);
          return;
        }
      }
      if (!session) setLoading(true);
      setError(null);
      setOptimisticText(null);
      try {
        const data = await apiPost<SparringStartRequest, SparringSessionResponse>(
          "/api/v1/sparring/start",
          { unit_id: unitId }
        );
        sparringSessionCache.set(unitId, data);
        setSession(data);
        const firstMsg = data.messages[0];
        if (firstMsg) onPlayAudioRef.current(firstMsg.audio_path, firstMsg.content_text);
      } catch {
        setError("Не удалось начать разговор. Проверь соединение и попробуй снова.");
      } finally {
        setLoading(false);
      }
    },
    [session, unitId]
  );

  useEffect(() => {
    void startMission(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session?.messages.length, optimisticText]);

  const submitTurn = useCallback(
    async (payload: { text?: string; audioBlob?: Blob }) => {
      if (!session || sending) return;
      setSending(true);
      setError(null);
      setOptimisticText(payload.text ?? "Голосовое сообщение...");
      const form = new FormData();
      form.append("session_id", String(session.session_id));
      if (payload.text) form.append("text", payload.text);
      if (payload.audioBlob) {
        const ext = recorder.mimeType.includes("mp4") ? "m4a" : "webm";
        form.append("audio", payload.audioBlob, `turn.${ext}`);
      }
      try {
        const updated = await apiPostForm<SparringSessionResponse>("/api/v1/sparring/turn", form);
        if (unitId !== null) sparringSessionCache.set(unitId, updated);
        setSession(updated);
        const lastMsg = updated.messages[updated.messages.length - 1];
        if (lastMsg && lastMsg.role === "assistant") {
          onPlayAudioRef.current(lastMsg.audio_path, lastMsg.content_text);
        }
        if (updated.sparring_done_today) onProgressChanged();
      } catch {
        setError("Не удалось разобрать запись. Попробуй ещё раз или напиши текстом.");
      } finally {
        setSending(false);
        setOptimisticText(null);
        recorder.resetRecording();
      }
    },
    [onProgressChanged, recorder, sending, session, unitId]
  );

  useEffect(() => {
    if (pendingVoiceSendRef.current && recorder.recordedBlob && !recorder.isRecording) {
      pendingVoiceSendRef.current = false;
      void submitTurn({ audioBlob: recorder.recordedBlob });
    }
  }, [recorder.isRecording, recorder.recordedBlob, submitTurn]);

  const handlePromoteGap = async (gapId: number) => {
    if (promotingGapId !== null) return;
    setPromotingGapId(gapId);
    try {
      await apiPost<undefined, PromoteGapResponse>(`/api/v1/gaps/${gapId}/promote`);
      setPromotedGapIds((prev) => [...prev, gapId]);
      onProgressChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Не удалось добавить в карточки");
    } finally {
      setPromotingGapId(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopAppBar
        title="Разговор"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => void startMission(true)}
            className="tap-press inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-xs font-medium text-brand-soft hover:bg-white/[0.06]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Заново</span>
          </button>
        }
      />

      {!session && loading && <SparringSkeleton />}
      {!session && !loading && (
        <div className="space-y-3 rounded-card border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-brand-danger">
          <p>{error ?? "Разговор не найден"}</p>
          <button
            type="button"
            onClick={() => void startMission(true)}
            className="btn-secondary inline-flex h-11 items-center rounded-control px-4 text-xs font-medium"
          >
            Попробовать снова
          </button>
        </div>
      )}

      {session && (
        <>
          <TargetChipsBar
            scenarioTitle={session.scenario_title}
            userGoalRu={session.user_goal_ru}
            cefrLevel={session.cefr_level}
            turnCount={session.turn_count}
            maxTurns={session.max_turns}
            targets={session.targets}
            hideTutorText={hideTutorText}
            onToggleHideTutorText={() => setHideTutorText((v) => !v)}
          />

          <div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto py-3">
            {session.messages.map((msg) => (
              <SparringMessageBubble
                key={msg.id}
                message={msg}
                hideTutorText={hideTutorText}
                suppressInlineErrors={session.feedback_mode === "recast_debrief"}
                promotedGapIds={promotedGapIds}
                promotingGapId={promotingGapId}
                onPlayAudio={(url, txt) => onPlayAudioRef.current(url, txt)}
                onPromoteGap={(gapId) => void handlePromoteGap(gapId)}
              />
            ))}

            {optimisticText && (
              <>
                <div className="panel-in flex justify-end">
                  <div className="max-w-[84%] rounded-[18px] rounded-tr-[6px] border border-[#86C7AE]/20 bg-[#146B4E]/75 px-3.5 py-2.5 text-[15px] text-[#F2F8F5] opacity-80">
                    {optimisticText}
                  </div>
                </div>
                <div className="panel-in flex justify-start">
                  <div className="surface-l1 inline-flex items-center gap-1.5 rounded-[18px] rounded-tl-[6px] px-4 py-3">
                    <span className="typing-dot h-2 w-2 rounded-full bg-brand-soft" />
                    <span className="typing-dot h-2 w-2 rounded-full bg-brand-soft" style={{ animationDelay: "180ms" }} />
                    <span className="typing-dot h-2 w-2 rounded-full bg-brand-soft" style={{ animationDelay: "360ms" }} />
                  </div>
                </div>
              </>
            )}

            {(error || recorder.error) && (
              <div className="flex items-center justify-between gap-2 rounded-control border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-brand-danger">
                <span>{error || recorder.error}</span>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    recorder.resetRecording();
                  }}
                  className="tap-press touch-target inline-flex h-9 shrink-0 items-center rounded-lg bg-white/10 px-2.5 text-xs font-medium text-ink-primary"
                >
                  Повторить
                </button>
              </div>
            )}

            {session.status === "completed" && (
              <SparringDebriefCard debrief={session.debrief ?? []} onBack={onBack} />
            )}
            <div ref={messagesEndRef} />
          </div>

          {session.status !== "completed" && (
            <div className="-mx-4 shrink-0 border-t border-white/[0.065] bg-[#060A08]/92 px-4 pb-[max(env(safe-area-inset-bottom),10px)] pt-2.5 backdrop-blur-xl">
              <SparringInputBar
                disabled={false}
                sending={sending}
                isRecording={recorder.isRecording}
                volumeLevel={recorder.volumeLevel}
                durationSec={recorder.durationSec}
                nudgeHintEn={session.nudge_hint_en}
                onStartVoice={() => {
                  hapticTap();
                  onStopAudio();
                  void recorder.startRecording();
                }}
                onStopVoiceAndSend={() => {
                  pendingVoiceSendRef.current = true;
                  recorder.stopRecording();
                }}
                onSendText={(txt) => void submitTurn({ text: txt })}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
