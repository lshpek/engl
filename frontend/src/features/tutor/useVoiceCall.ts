import { useCallback, useEffect, useRef, useState } from "react";

interface UseVoiceCallOptions {
  onAutoStop: (blob: Blob, durationMs: number) => void;
  onNoSpeech?: () => void;
}

interface RecordedAudio {
  blob: Blob;
  durationMs: number;
}

const SPEECH_THRESHOLD = 0.035;
const SILENCE_MS = 650;
const MAX_SPEECH_MS = 30_000;

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const mime of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export function useVoiceCall({ onAutoStop, onNoSpeech }: UseVoiceCallOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const startedAtRef = useRef(0);
  const lastLoudRef = useRef(0);
  const speechStartedRef = useRef(false);
  const sendOnStopRef = useRef(false);
  const pendingResolveRef = useRef<((value: RecordedAudio | null) => void) | null>(null);
  const onAutoStopRef = useRef(onAutoStop);
  const onNoSpeechRef = useRef(onNoSpeech);
  onAutoStopRef.current = onAutoStop;
  onNoSpeechRef.current = onNoSpeech;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const begin = useCallback(async (): Promise<boolean> => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Браузер не поддерживает запись микрофона. Открой приложение в Chrome, Edge или Safari.");
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const context = new AudioCtor();
        await context.resume().catch(() => undefined);
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.35;
        source.connect(analyser);
        contextRef.current = context;
        analyserRef.current = analyser;
      }
      return true;
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError("Микрофон запрещён. Разреши доступ в настройках браузера и попробуй снова.");
      } else if (name === "NotFoundError") {
        setError("Микрофон не найден. Подключи его и попробуй снова.");
      } else if (name === "NotReadableError") {
        setError("Микрофон занят другим приложением. Закрой его и попробуй снова.");
      } else {
        setError("Не удалось включить микрофон. Попробуй ещё раз.");
      }
      return false;
    }
  }, []);

  const finishStop = useCallback(() => {
    clearTimer();
    recordingRef.current = false;
    setIsRecording(false);
    setLevel(0);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // onstop may not fire for an already-broken recorder
      }
    }
  }, [clearTimer]);

  const startListening = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || recordingRef.current) return;
    setError(null);
    const mime = pickMime();
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      setError("Не удалось начать запись голоса.");
      return;
    }
    chunksRef.current = [];
    recorderRef.current = recorder;
    recordingRef.current = true;
    sendOnStopRef.current = false;
    pendingResolveRef.current = null;
    speechStartedRef.current = false;
    startedAtRef.current = Date.now();
    lastLoudRef.current = startedAtRef.current;
    setElapsedMs(0);
    setIsRecording(true);

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const durationMs = Math.max(0, Date.now() - startedAtRef.current);
      const blob = chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" }) : null;
      chunksRef.current = [];
      const resolve = pendingResolveRef.current;
      pendingResolveRef.current = null;
      if (resolve) {
        resolve(blob ? { blob, durationMs } : null);
      } else if (sendOnStopRef.current && blob && blob.size > 0) {
        onAutoStopRef.current(blob, durationMs);
      }
      sendOnStopRef.current = false;
    };
    recorder.start(100);

    const data = new Float32Array(1024);
    timerRef.current = window.setInterval(() => {
      if (!recordingRef.current) return;
      const now = Date.now();
      setElapsedMs(now - startedAtRef.current);
      if (now - startedAtRef.current >= MAX_SPEECH_MS) {
        if (speechStartedRef.current) {
          sendOnStopRef.current = true;
        } else {
          sendOnStopRef.current = false;
          onNoSpeechRef.current?.();
        }
        finishStop();
        return;
      }
      const analyser = analyserRef.current;
      if (!analyser) return;
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      setLevel(clamp(rms * 7, 0, 1));
      if (rms > SPEECH_THRESHOLD) {
        speechStartedRef.current = true;
        lastLoudRef.current = now;
      }
      if (speechStartedRef.current && now - lastLoudRef.current > SILENCE_MS) {
        sendOnStopRef.current = true;
        finishStop();
      }
    }, 70);
  }, [finishStop]);

  const stopListening = useCallback((): Promise<RecordedAudio | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      clearTimer();
      recordingRef.current = false;
      setIsRecording(false);
      setLevel(0);
      return Promise.resolve(null);
    }
    sendOnStopRef.current = false;
    return new Promise<RecordedAudio | null>((resolve) => {
      pendingResolveRef.current = resolve;
      finishStop();
    });
  }, [clearTimer, finishStop]);

  const cancelListening = useCallback(() => {
    sendOnStopRef.current = false;
    pendingResolveRef.current = null;
    finishStop();
  }, [finishStop]);

  const endCall = useCallback(() => {
    clearTimer();
    recordingRef.current = false;
    sendOnStopRef.current = false;
    pendingResolveRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    chunksRef.current = [];
    for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    streamRef.current = null;
    analyserRef.current = null;
    if (contextRef.current) {
      void contextRef.current.close().catch(() => undefined);
      contextRef.current = null;
    }
    setIsRecording(false);
    setLevel(0);
    setElapsedMs(0);
  }, [clearTimer]);

  useEffect(() => () => endCall(), [endCall]);

  return { isRecording, level, elapsedMs, error, setError, begin, startListening, stopListening, cancelListening, endCall };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
