import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

/**
 * Голосовой ввод для Хирона (долгое нажатие на персонажа / кнопка микрофона).
 * Android/iOS — через expo-speech-recognition, web — через Web Speech API (Chrome).
 */
export interface ChuggerVoiceOptions {
  onFinal: (text: string) => void;
  onError?: (message: string) => void;
  lang?: string;
}

function mapError(code: string | undefined, message: string | undefined): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Нет доступа к микрофону. Разреши его в настройках устройства или браузера.';
    case 'no-speech':
    case 'speech-timeout':
      return 'Я тебя не расслышал. Нажми микрофон и скажи ещё раз.';
    case 'audio-capture':
      return 'Микрофон не найден или занят другим приложением.';
    case 'network':
      return 'Распознаванию речи нужна сеть. Попробуй ещё раз или напиши текстом.';
    case 'language-not-supported':
      return 'Русский язык для распознавания речи не поддерживается на этом устройстве.';
    case 'aborted':
      return '';
    default:
      return message || 'Не удалось распознать голос. Попробуй ещё раз или напиши текстом.';
  }
}

export function useChuggerVoice({ onFinal, onError, lang = 'ru-RU' }: ChuggerVoiceOptions) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const finalRef = useRef(onFinal);
  const errorRef = useRef(onError);
  finalRef.current = onFinal;
  errorRef.current = onError;

  useSpeechRecognitionEvent('start', () => {
    setListening(true);
    setInterim('');
  });

  useSpeechRecognitionEvent('result', (event) => {
    const text = (event.results?.[0]?.transcript || '').trim();
    if (!text) return;
    if (event.isFinal) {
      setInterim('');
      setListening(false);
      finalRef.current(text);
    } else {
      setInterim(text);
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    setInterim('');
    const message = mapError(event.error, event.message);
    if (message) errorRef.current?.(message);
  });

  useSpeechRecognitionEvent('end', () => {
    setListening(false);
  });

  useEffect(() => () => {
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // ignore
    }
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    try {
      if (Platform.OS === 'web') {
        const w = globalThis as unknown as {
          SpeechRecognition?: unknown;
          webkitSpeechRecognition?: unknown;
        };
        if (typeof window === 'undefined' || (!w.SpeechRecognition && !w.webkitSpeechRecognition)) {
          errorRef.current?.('Этот браузер не умеет слушать голос. Открой в Chrome или напиши текстом.');
          return false;
        }
      } else if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        errorRef.current?.('На этом устройстве нет сервиса распознавания речи. Напиши Хирону текстом.');
        return false;
      }

      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        errorRef.current?.('Без микрофона я не услышу. Разреши доступ и попробуй снова.');
        return false;
      }

      setInterim('');
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
        addsPunctuation: true,
      });
      setListening(true);
      return true;
    } catch {
      setListening(false);
      errorRef.current?.('Не получилось включить микрофон. Попробуй ещё раз.');
      return false;
    }
  }, [lang]);

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      // ignore
    }
  }, []);

  return { listening, interim, start, stop };
}
