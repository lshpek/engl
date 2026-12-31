import { BarChart3, Bell, History, Loader2, PhoneCall, Sparkles, SquarePen, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { tutorApi } from "../../shared/api/tutor";
import type { TutorMessage, TutorSession } from "../../shared/types/tutor";
import { NotebookScreen } from "../notebook/NotebookScreen";
import { TutorChat } from "./TutorChat";
import { TutorHistorySheet } from "./TutorHistorySheet";
import { TutorRemindersSheet } from "./TutorRemindersSheet";
import { TutorStatsSheet } from "./TutorStatsSheet";
import { TutorVoiceOverlay } from "./TutorVoiceOverlay";

interface TutorScreenProps {
  onPlayAudio: (audioUrl: string | null, fallbackText: string) => void;
  onProgressChanged: () => void;
}

export function TutorScreen({ onPlayAudio, onProgressChanged }: TutorScreenProps) {
  const [sessions, setSessions] = useState<TutorSession[]>([]);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [loadingSession, setLoadingSession] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState<Record<number, string>>({});
  const [explainingIds, setExplainingIds] = useState<number[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await tutorApi.listSessions();
      setSessions(res.sessions);
      return res.sessions;
    } catch {
      return [];
    }
  }, []);

  const openSession = useCallback(async (id: number) => {
    setHistoryOpen(false);
    setLoadingSession(true);
    setError(null);
    try {
      const detail = await tutorApi.getSession(id);
      setSessionId(id);
      setMessages(detail.messages);
      setFocused({});
    } catch {
      setError("Не удалось открыть этот чат. Попробуй ещё раз.");
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await loadSessions();
      if (!alive) return;
      if (list.length > 0) {
        await openSession(list[0].id);
      } else {
        setLoadingSession(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadSessions, openSession]);

  const newChat = () => {
    setSessionId(null);
    setMessages([]);
    setFocused({});
    setError(null);
    setHistoryOpen(false);
    setLoadingSession(false);
  };

  const deleteSession = async (id: number) => {
    try {
      await tutorApi.deleteSession(id);
      if (id === sessionId) newChat();
      await loadSessions();
      setHistoryOpen(false);
    } catch {
      setError("Не удалось удалить чат.");
    }
  };

  const send = async (text: string, attachmentIds: number[], activeMs: number): Promise<boolean> => {
    if (sending) return false;
    setSending(true);
    setError(null);
    let currentId = sessionId;
    try {
      if (currentId === null) {
        const created = await tutorApi.createSession();
        currentId = created.id;
        setSessionId(currentId);
      }
      const res = await tutorApi.sendMessage(currentId, text, activeMs, attachmentIds);
      setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      void loadSessions();
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Не удалось получить ответ. Проверь соединение и попробуй ещё раз.");
      if (currentId !== null) {
        try {
          const detail = await tutorApi.getSession(currentId);
          setMessages(detail.messages);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    } finally {
      setSending(false);
    }
  };

  const explainFull = async (messageId: number) => {
    if (explainingIds.includes(messageId)) return;
    setExplainingIds((prev) => [...prev, messageId]);
    setError(null);
    try {
      const updated = await tutorApi.explain(messageId, "full");
      setMessages((prev) => prev.map((item) => (item.id === messageId ? { ...item, explanation: updated.explanation } : item)));
    } catch {
      setError("Не удалось подготовить подробное объяснение. Попробуй ещё раз.");
    } finally {
      setExplainingIds((prev) => prev.filter((id) => id !== messageId));
    }
  };

  const explainFocus = async (messageId: number, focus: string) => {
    if (explainingIds.includes(messageId)) return;
    setExplainingIds((prev) => [...prev, messageId]);
    setError(null);
    try {
      const updated = await tutorApi.explain(messageId, "focus", focus);
      setFocused((prev) => ({ ...prev, [messageId]: updated.explanation ?? "" }));
      setMessages((prev) => prev.map((item) => (item.id === messageId && !item.explanation && updated.explanation ? { ...item, explanation: updated.explanation } : item)));
    } catch {
      setError("Не удалось разобрать этот момент. Попробуй ещё раз.");
    } finally {
      setExplainingIds((prev) => prev.filter((id) => id !== messageId));
    }
  };

  return (
    <div className="-mx-4 flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1 px-3 pb-2 pt-3">
        <button type="button" onClick={() => setHistoryOpen(true)} aria-label="История чатов" className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary">
          <History className="h-[19px] w-[19px]" strokeWidth={1.75} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="flex items-center justify-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-brand-soft" strokeWidth={1.9} />
            <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">ИИ-учитель</h1>
          </div>
          <p className="mt-0.5 truncate text-[9.5px] text-ink-tertiary">Angry-режим · жёстко, но по делу</p>
        </div>
        <button type="button" onClick={() => setVoiceOpen(true)} aria-label="Голосовой Angry-режим" className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F05236] to-[#FF7A45] text-[#1C0905] shadow-[0_8px_20px_-8px_rgba(255,90,53,0.9)] hover:brightness-110">
          <PhoneCall className="h-[17px] w-[17px]" strokeWidth={2.1} />
        </button>
        <button type="button" onClick={() => setRemindersOpen(true)} aria-label="Напоминания" className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-brand-soft">
          <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>
        <button type="button" onClick={() => setStatsOpen(true)} aria-label="Аналитика обучения" className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-brand-soft">
          <BarChart3 className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>
        <button type="button" onClick={newChat} aria-label="Новый чат" className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft/12 text-brand-soft hover:bg-brand-soft/20">
          <SquarePen className="h-[17px] w-[17px]" strokeWidth={1.9} />
        </button>
      </header>

      {loadingSession ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink-secondary">
          <Loader2 className="h-4 w-4 animate-spin" /> Открываем чат…
        </div>
      ) : (
        <TutorChat
          sessionId={sessionId}
          messages={messages}
          sending={sending}
          error={error}
          focused={focused}
          explainingIds={explainingIds}
          onSend={send}
          onExplainFull={(id) => void explainFull(id)}
          onExplainFocus={(id, value) => void explainFocus(id, value)}
          onClearFocus={(id) => setFocused((prev) => { const next = { ...prev }; delete next[id]; return next; })}
        />
      )}

      {historyOpen && (
        <TutorHistorySheet
          sessions={sessions}
          activeId={sessionId}
          onClose={() => setHistoryOpen(false)}
          onSelect={(id) => void openSession(id)}
          onNew={newChat}
          onDelete={(id) => void deleteSession(id)}
        />
      )}
      {statsOpen && (
        <TutorStatsSheet
          onClose={() => setStatsOpen(false)}
          onOpenNotes={() => {
            setStatsOpen(false);
            setNotesOpen(true);
          }}
        />
      )}
      {remindersOpen && <TutorRemindersSheet onClose={() => setRemindersOpen(false)} />}
      {voiceOpen && (
        <TutorVoiceOverlay
          onClose={() => setVoiceOpen(false)}
          onCallEnded={(id) => {
            setVoiceOpen(false);
            void openSession(id);
            void loadSessions();
          }}
        />
      )}
      {notesOpen && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-surface-canvas px-4 pb-10 pt-5">
          <button type="button" onClick={() => { setNotesOpen(false); onProgressChanged(); }} aria-label="Закрыть блокнот" className="fixed right-4 top-4 z-[80] flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#0f1a15]/90 text-ink-secondary shadow-lg backdrop-blur-xl hover:text-ink-primary">
            <X className="h-[18px] w-[18px]" />
          </button>
          <NotebookScreen onPlayAudio={onPlayAudio} onProgressChanged={onProgressChanged} />
        </div>
      )}
    </div>
  );
}
