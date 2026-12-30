import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderMode = "shadowing" | "sparring";

export interface UseAudioRecorderOptions {
  mode?: RecorderMode;
  maxDurationSec?: number;
  onAutoStop?: (blob: Blob) => void;
}

export interface UseAudioRecorderState {
  isRecording: boolean;
  elapsedSec: number;
  durationSec: number;
  maxDurationSec: number;
  volumeLevel: number;
  recordedBlob: Blob | null;
  recordedUrl: string | null;
  mimeType: string;
  error: string | null;
  start: () => Promise<void>;
  stop: () => Promise<Blob | null>;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<Blob | null>;
  resetRecording: () => void;
  resetError: () => void;
}

const DEFAULT_MAX_SEC: Record<RecorderMode, number> = {
  shadowing: 20,
  sparring: 45,
};

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const mime of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export function useAudioRecorder(options: UseAudioRecorderOptions = {}): UseAudioRecorderState {
  const mode = options.mode ?? "shadowing";
  const maxDurationSec = options.maxDurationSec ?? DEFAULT_MAX_SEC[mode];

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState("audio/webm");
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordedUrlRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const forceKillRef = useRef<number | null>(null);
  const onAutoStopRef = useRef(options.onAutoStop);
  onAutoStopRef.current = options.onAutoStop;

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (forceKillRef.current !== null) {
      window.clearTimeout(forceKillRef.current);
      forceKillRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, []);

  const revokeUrl = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    clearTimers();
    stopTracks();
    recorderRef.current = null;
    setIsRecording(false);
    setVolumeLevel(0);
  }, [clearTimers, stopTracks]);

  const resetRecording = useCallback(() => {
    revokeUrl();
    setRecordedBlob(null);
    setRecordedUrl(null);
    setElapsedSec(0);
    setVolumeLevel(0);
    setError(null);
  }, [revokeUrl]);

  const saveRecordedBlob = useCallback(
    (blob: Blob | null, activeMime: string) => {
      revokeUrl();
      setRecordedBlob(blob);
      setMimeType(activeMime);
      if (blob) {
        const nextUrl = URL.createObjectURL(blob);
        recordedUrlRef.current = nextUrl;
        setRecordedUrl(nextUrl);
      } else {
        setRecordedUrl(null);
      }
    },
    [revokeUrl],
  );

  const stop = useCallback(async (): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      cleanup();
      return null;
    }

    return new Promise<Blob | null>((resolve) => {
      let settled = false;
      const finish = (blob: Blob | null, activeMime: string): void => {
        if (settled) return;
        settled = true;
        saveRecordedBlob(blob, activeMime);
        cleanup();
        resolve(blob);
      };

      recorder.onstop = () => {
        const activeMime = recorder.mimeType || "audio/webm";
        const blob = chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: activeMime }) : null;
        chunksRef.current = [];
        finish(blob, activeMime);
      };
      recorder.onerror = () => {
        chunksRef.current = [];
        setError("Ошибка записи микрофона");
        finish(null, mimeType);
      };

      forceKillRef.current = window.setTimeout(() => {
        setError("Запись остановлена принудительно");
        chunksRef.current = [];
        finish(null, mimeType);
      }, 2500);

      try {
        recorder.stop();
      } catch {
        chunksRef.current = [];
        finish(null, mimeType);
      }
    });
  }, [cleanup, mimeType, saveRecordedBlob]);

  const start = useCallback(async (): Promise<void> => {
    setError(null);
    setElapsedSec(0);
    revokeUrl();
    setRecordedBlob(null);
    setRecordedUrl(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Запись аудио не поддерживается этим браузером");
      return;
    }

    cleanup();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const picked = pickMimeType();
      const recorder = picked ? new MediaRecorder(stream, { mimeType: picked }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      setMimeType(recorder.mimeType || picked || "audio/webm");

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setError("Сбой аудио-рекордера");
        cleanup();
      };

      recorder.start(250);
      setIsRecording(true);
      setVolumeLevel(0.25);
      const startedAt = Date.now();

      timerRef.current = window.setInterval(() => {
        const sec = Math.min(maxDurationSec, (Date.now() - startedAt) / 1000);
        setElapsedSec(sec);
      }, 200);

      autoStopRef.current = window.setTimeout(() => {
        void stop().then((blob) => {
          if (blob && onAutoStopRef.current) onAutoStopRef.current(blob);
        });
      }, maxDurationSec * 1000);
    } catch {
      cleanup();
      setError("Нет доступа к микрофону");
    }
  }, [cleanup, maxDurationSec, revokeUrl, stop]);

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore unmount stop errors
        }
      }
      clearTimers();
      stopTracks();
      revokeUrl();
      recorderRef.current = null;
    };
  }, [clearTimers, revokeUrl, stopTracks]);

  const resetError = useCallback(() => setError(null), []);
  return {
    isRecording,
    elapsedSec,
    durationSec: elapsedSec,
    maxDurationSec,
    volumeLevel,
    recordedBlob,
    recordedUrl,
    mimeType,
    error,
    start,
    stop,
    startRecording: start,
    stopRecording: stop,
    resetRecording,
    resetError,
  };
}
