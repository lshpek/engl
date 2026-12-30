import { useCallback, useEffect, useRef, useState } from "react";

export interface PlayAudioOptions {
  audioUrl?: string | null;
  fallbackText?: string;
  voice?: string;
  rate?: number;
  loop?: boolean;
  trackTime?: boolean;
  onEnded?: () => void;
}

export interface UseAudioPlayerState {
  isLoading: boolean;
  isPlaying: boolean;
  currentTime: number;
  voice: string;
  setVoice: (voice: string) => void;
  error: string | null;
  activeSrc: string | null;
  playUrl: (url: string, fallbackText?: string, rate?: number) => Promise<void>;
  play: {
    (options: PlayAudioOptions): void;
    (url: string | null | undefined, fallbackText?: string, rate?: number, trackTime?: boolean): void;
  };
  stop: () => void;
  retry: () => Promise<void>;
  unlockAudio: () => void;
}

const DEFAULT_VOICE = "ava";

function speakWithBrowser(
  text: string,
  rate: number,
  onEnd: () => void,
  onFail: (msg: string) => void,
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onFail("Озвучка недоступна");
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = rate;
    utterance.onend = () => onEnd();
    utterance.onerror = () => onFail("Не удалось озвучить фразу");
    window.speechSynthesis.speak(utterance);
  } catch {
    onFail("Не удалось озвучить фразу");
  }
}

export function useAudioPlayer(): UseAudioPlayerState {
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [voice, setVoiceState] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_VOICE;
    return window.localStorage.getItem("bringl_voice") ?? DEFAULT_VOICE;
  });
  const [error, setError] = useState<string | null>(null);
  const [activeSrc, setActiveSrc] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackTimeRef = useRef<boolean>(true);
  const unlockedRef = useRef<boolean>(false);
  const lastArgsRef = useRef<{ url: string; fallbackText?: string; rate?: number; loop?: boolean; onEnded?: () => void } | null>(null);

  const setVoice = useCallback((nextVoice: string) => {
    setVoiceState(nextVoice);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("bringl_voice", nextVoice);
    }
  }, []);

  const unlockAudio = useCallback(() => {
    if (unlockedRef.current || typeof window === "undefined") return;
    unlockedRef.current = true;
    try {
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.muted = true;
      const p = audio.play();
      if (p && typeof p.then === "function") {
        void p.then(() => {
          audio.pause();
          audio.muted = false;
        }).catch(() => {
          audio.muted = false;
        });
      } else {
        audio.muted = false;
      }
    } catch {
      // Ignore browser autoplay unlock failures
    }
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.loop = false;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsLoading(false);
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const playUrl = useCallback(
    async (
      url: string,
      fallbackText?: string,
      rate: number = 1.0,
      loop: boolean = false,
      onEndedCb?: () => void,
    ): Promise<void> => {
      stop();
      setError(null);
      setActiveSrc(url);
      lastArgsRef.current = { url, fallbackText, rate, loop, onEnded: onEndedCb };
      setIsLoading(true);

      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.preload = "auto";
      audio.playbackRate = rate;
      audio.loop = loop;
      audio.src = url;

      const handleFallbackOrError = (message: string): void => {
        setIsLoading(false);
        if (fallbackText && fallbackText.trim().length > 0) {
          setIsPlaying(true);
          speakWithBrowser(
            fallbackText,
            rate,
            () => {
              setIsPlaying(false);
              setError(null);
              if (onEndedCb) onEndedCb();
            },
            (fallbackMsg) => {
              setIsPlaying(false);
              setError(fallbackMsg);
            },
          );
          return;
        }
        setIsPlaying(false);
        setError(message);
      };

      audio.oncanplay = () => setIsLoading(false);
      audio.onplaying = () => {
        setIsLoading(false);
        setIsPlaying(true);
      };
      audio.ontimeupdate = () => {
        if (trackTimeRef.current) setCurrentTime(audio.currentTime);
      };
      audio.onended = () => {
        setIsLoading(false);
        setIsPlaying(false);
        setCurrentTime(0);
        if (onEndedCb) onEndedCb();
      };
      audio.onerror = () => handleFallbackOrError("Не удалось загрузить аудио");

      try {
        await audio.play();
      } catch {
        handleFallbackOrError("Ошибка воспроизведения аудио");
      }
    },
    [stop],
  );

  const play = useCallback(
    (
      urlOrOpts: string | null | undefined | PlayAudioOptions,
      fallbackText?: string,
      rate: number = 1.0,
      trackTime: boolean = true,
    ) => {
      const opts: PlayAudioOptions =
        typeof urlOrOpts === "object" && urlOrOpts !== null
          ? urlOrOpts
          : { audioUrl: urlOrOpts, fallbackText, rate, trackTime };
      trackTimeRef.current = opts.trackTime ?? true;
      const targetRate = opts.rate ?? 1.0;
      const targetUrl = opts.audioUrl?.trim() ?? "";

      if (targetUrl.length > 0) {
        void playUrl(targetUrl, opts.fallbackText, targetRate, opts.loop ?? false, opts.onEnded);
        return;
      }
      if (opts.fallbackText && opts.fallbackText.trim().length > 0) {
        stop();
        setError(null);
        setIsPlaying(true);
        speakWithBrowser(
          opts.fallbackText,
          targetRate,
          () => {
            setIsPlaying(false);
            if (opts.onEnded) opts.onEnded();
          },
          (msg) => {
            setIsPlaying(false);
            setError(msg);
          },
        );
      }
    },
    [playUrl, stop],
  );

  const retry = useCallback(async (): Promise<void> => {
    const last = lastArgsRef.current;
    if (last) await playUrl(last.url, last.fallbackText, last.rate, last.loop, last.onEnded);
  }, [playUrl]);

  useEffect(() => {
    return () => {
      stop();
      audioRef.current = null;
    };
  }, [stop]);

  return {
    isLoading, isPlaying, currentTime, voice, setVoice,
    error, activeSrc, playUrl, play, stop, retry, unlockAudio,
  };
}
