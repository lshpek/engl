import { useCallback, useEffect, useRef, useState } from "react";
import { tutorApi } from "../../shared/api/tutor";
import type { TutorVoiceOptions } from "../../shared/types/tutor";
import { TutorVoiceSetup } from "./TutorVoiceSetup";
import { TutorVoiceStage } from "./TutorVoiceStage";
import { useVoiceCall } from "./useVoiceCall";
import { playVoiceSfx } from "./voiceSfx";

interface TutorVoiceOverlayProps {
  onClose: () => void;
  onCallEnded: (sessionId: number) => void;
}

type Phase = "setup" | "starting" | "live";
type CallStatus = "idle" | "listening" | "thinking" | "speaking";
interface Caption { role: "user" | "assistant"; text: string }

export function TutorVoiceOverlay({ onClose, onCallEnded }: TutorVoiceOverlayProps) {
  const [options, setOptions] = useState<TutorVoiceOptions | null>(null);
  const [phase, setPhase] = useState<Phase>("setup");
  const [status, setStatus] = useState<CallStatus>("idle");
  const [handsFree, setHandsFree] = useState(true);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [mood, setMood] = useState("angry");
  const [gesture, setGesture] = useState("idle");
  const [gestureKey, setGestureKey] = useState(0);
  const [anger, setAnger] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewText, setPreviewText] = useState<string | null>(null);

  const aliveRef = useRef(true);
  const phaseRef = useRef<Phase>("setup");
  const statusRef = useRef<CallStatus>("idle");
  const handsFreeRef = useRef(true);
  const sessionRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewRef = useRef<HTMLAudioElement | null>(null);
  const voiceRef = useRef<ReturnType<typeof useVoiceCall> | null>(null);

  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => { handsFreeRef.current = handsFree; }, [handsFree]);
  useEffect(() => {
    let live = true;
    void tutorApi.voiceOptions().then((res) => { if (live) setOptions(res); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      audio.onended = null;
      audio.pause();
    }
  }, []);

  const applyMood = useCallback((nextMood: string, nextGesture: string, nextAnger = 2, nextSfx = "none") => {
    setMood(nextMood || "angry");
    setGesture(nextGesture && nextGesture !== "idle" ? nextGesture : "point");
    setGestureKey((value) => value + 1);
    setAnger(Math.max(1, Math.min(5, nextAnger || 2)));
    if (nextSfx && nextSfx !== "none") playVoiceSfx(nextSfx);
  }, []);

  const afterSpeak = useCallback(() => {
    if (phaseRef.current !== "live") return;
    if (handsFreeRef.current) {
      setStatus("listening");
      recordingRef.current = true;
      voiceRef.current?.startListening();
    } else {
      setStatus("idle");
    }
  }, []);

  const playAssistantAudio = useCallback((url: string | null) => {
    if (!url) {
      window.setTimeout(afterSpeak, 250);
      return;
    }
    stopAudio();
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => { audioRef.current = null; afterSpeak(); };
    audio.onerror = () => { audioRef.current = null; setError("Не удалось воспроизвести голос. Попробуй ещё раз."); setStatus("idle"); };
    audio.play().then(() => setNeedsTap(false)).catch(() => { setNeedsTap(true); setStatus("idle"); });
  }, [afterSpeak, stopAudio]);

  const finishTurn = useCallback(async (blob: Blob, durationMs: number) => {
    const sessionId = sessionRef.current;
    if (phaseRef.current !== "live" || sessionId === null) return;
    recordingRef.current = false;
    setStatus("thinking");
    setNeedsTap(false);
    setError(null);
    try {
      const res = await tutorApi.voiceTurn(sessionId, blob, durationMs);
      if (!aliveRef.current) return;
      setCaptions((prev) => [...prev, { role: "user", text: res.user_text }, { role: "assistant", text: res.assistant_message.content }]);
      applyMood(res.mood, res.gesture, res.anger, res.sfx);
      setStatus("speaking");
      playAssistantAudio(res.audio_url);
    } catch (err: unknown) {
      if (!aliveRef.current) return;
      setError(err instanceof Error ? err.message : "Учитель не ответил. Попробуй сказать ещё раз.");
      setStatus("idle");
    }
  }, [applyMood, playAssistantAudio]);

  const voice = useVoiceCall({
    onAutoStop: (blob, durationMs) => { void finishTurn(blob, durationMs); },
    onNoSpeech: () => {
      recordingRef.current = false;
      setStatus("idle");
      setError("Я тебя не слышу. Проверь микрофон и нажми кнопку ещё раз.");
    },
  });
  voiceRef.current = voice;

  const startListening = useCallback(() => {
    recordingRef.current = true;
    voiceRef.current?.startListening();
    setStatus("listening");
  }, []);

  const stopAndSend = useCallback(async () => {
    setStatus("thinking");
    const result = await voiceRef.current?.stopListening();
    if (result) {
      await finishTurn(result.blob, result.durationMs);
    } else {
      recordingRef.current = false;
      setStatus("idle");
    }
  }, [finishTurn]);

  const interruptAndListen = useCallback(() => {
    stopAudio();
    setNeedsTap(false);
    startListening();
  }, [startListening, stopAudio]);

  const handleOrbClick = useCallback(() => {
    if (!handsFreeRef.current) return;
    if (statusRef.current === "speaking") interruptAndListen();
    else if (statusRef.current === "listening") void stopAndSend();
    else if (statusRef.current === "idle") startListening();
  }, [interruptAndListen, startListening, stopAndSend]);

  const handleOrbDown = useCallback(() => {
    if (handsFreeRef.current) return;
    if (statusRef.current === "speaking") interruptAndListen();
    else if (statusRef.current === "idle" && !recordingRef.current) startListening();
  }, [interruptAndListen, startListening]);

  const handleOrbUp = useCallback(() => {
    if (!handsFreeRef.current && recordingRef.current && statusRef.current === "listening") void stopAndSend();
  }, [stopAndSend]);

  const startCall = useCallback(async () => {
    if (phaseRef.current === "starting" || phaseRef.current === "live") return;
    setError(null);
    setNeedsTap(false);
    setPhase("starting");
    phaseRef.current = "starting";
    const ok = await voiceRef.current?.begin();
    if (!ok) { phaseRef.current = "setup"; setPhase("setup"); return; }
    try {
      const started = await tutorApi.voiceStart();
      if (!aliveRef.current) { voiceRef.current?.endCall(); return; }
      sessionRef.current = started.session_id;
      setCaptions([{ role: "assistant", text: started.greeting_text }]);
      applyMood(started.mood, started.gesture, started.anger, started.sfx);
      setStatus("speaking");
      setPhase("live");
      phaseRef.current = "live";
      playAssistantAudio(started.audio_url);
    } catch (err: unknown) {
      voiceRef.current?.endCall();
      phaseRef.current = "setup";
      setPhase("setup");
      setError(err instanceof Error ? err.message : "Не удалось начать голосовой урок. Попробуй ещё раз.");
    }
  }, [applyMood, playAssistantAudio]);

  const endCall = useCallback(() => {
    stopAudio();
    previewRef.current?.pause();
    previewRef.current = null;
    voiceRef.current?.cancelListening();
    voiceRef.current?.endCall();
    const sessionId = sessionRef.current;
    if (sessionId !== null) onCallEnded(sessionId);
    else onClose();
  }, [onCallEnded, onClose, stopAudio]);

  const enableAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    void audio.play().then(() => setNeedsTap(false)).catch(() => setError("Браузер не дал включить звук — нажми ещё раз."));
  }, []);

  const togglePreview = async () => {
    if (previewing) {
      previewRef.current?.pause();
      previewRef.current = null;
      setPreviewing(false);
      return;
    }
    setPreviewLoading(true);
    setError(null);
    try {
      const preview = await tutorApi.voicePreview();
      const audio = new Audio(preview.audio_url);
      previewRef.current = audio;
      audio.onended = () => setPreviewing(false);
      audio.onerror = () => { setPreviewing(false); setError("Не удалось воспроизвести пример голоса."); };
      await audio.play();
      setPreviewing(true);
      setPreviewText(preview.text);
    } catch {
      setError("Не удалось получить пример голоса. Попробуй ещё раз.");
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopAudio();
      if (previewRef.current) previewRef.current.pause();
      previewRef.current = null;
    };
  }, [stopAudio]);

  if (phase !== "live") {
    return (
      <TutorVoiceSetup
        role={options?.roles[0]}
        tone={options?.voices[0]}
        previewing={previewing}
        previewLoading={previewLoading}
        previewText={previewText}
        error={error || voice.error}
        starting={phase === "starting"}
        handsFree={handsFree}
        onHandsFree={setHandsFree}
        onPreview={() => void togglePreview()}
        onStart={() => void startCall()}
        onClose={onClose}
      />
    );
  }

  return (
    <TutorVoiceStage
      status={status}
      handsFree={handsFree}
      captions={captions}
      mood={mood}
      gesture={gesture}
      gestureKey={gestureKey}
      level={voice.level}
      anger={anger}
      error={error || voice.error}
      needsTap={needsTap}
      onOrbDown={handleOrbDown}
      onOrbUp={handleOrbUp}
      onOrbClick={handleOrbClick}
      onEnd={endCall}
      onEnableAudio={enableAudio}
    />
  );
}
