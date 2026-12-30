import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { Audio, AVPlaybackStatus } from 'expo-av';
import { loadRawStorageItem, saveRawStorageItem } from '../storage/uiPrefsStorage';
import { CHUGGER_VOICE_CLIPS } from './chuggerVoiceManifest';

/**
 * Голос Хирона: заранее записанные реплики нейросетевым мужским голосом
 * ru-RU-DmitryNeural, обработанные ffmpeg в тяжёлый «олимпийский» баритон
 * (понижение тона, бас, компрессор). Файлы лежат в assets/mascot/voice и
 * проигрываются через expo-av. Для реплик без записи — запасной системный TTS.
 */

const VOICE_PREF_KEY = 'moya_chugger_voice_enabled_v1';

let cachedVoiceId: string | null | undefined;
let currentSound: Audio.Sound | null = null;

const FALLBACK_DYNAMIC = {
  protein: 'Белок — на экране. Добери — и мышцы скажут спасибо.',
  proteinOk: 'Белок в норме. Красавец!',
  training: 'Тренировки — на экране. Открывай программу — и вперёд, Олимп ждёт.',
  trainedToday: 'Сегодня ты уже закрыл тренировку. Отдых — тоже часть плана.',
  week: 'Цифры недели — на экране. Скромно? Тогда вперёд, поправим цифры.',
  streak: 'Серия растёт. Так держать, атлет.',
  generic: 'Цифры — на экране, атлет. Коротко: не ной и делай. Олимп любит упорных.',
} as const;

/**
 * Находит записанную реплику. Для реплик с цифрами (белок/неделя/серия) цифры остаются
 * в сообщении на экране, а голосом звучит подготовленная фраза без чисел.
 */
export function resolveChuggerClipKey(text: string): string | null {
  const clean = cleanForSpeech(text);
  if (!clean) return null;
  if (CHUGGER_VOICE_CLIPS[clean]) return clean;
  if (!/\d/.test(clean)) return null;
  const t = clean.toLowerCase();
  if (/(белок|белка)/.test(t)) {
    return /в норме/.test(t) ? FALLBACK_DYNAMIC.proteinOk : FALLBACK_DYNAMIC.protein;
  }
  if (/уже закрыл тренировку|отдых — тоже часть плана/.test(t)) return FALLBACK_DYNAMIC.trainedToday;
  if (/по плану на неделе|открывай вкладку/.test(t)) return FALLBACK_DYNAMIC.training;
  if (/на этой неделе|цифры недели|скромно/.test(t)) return FALLBACK_DYNAMIC.week;
  if (/серия/.test(t)) return FALLBACK_DYNAMIC.streak;
  return FALLBACK_DYNAMIC.generic;
}

/** Есть ли для этой реплики заранее записанный нейросетевой голос. */
export function hasRecordedChuggerVoice(text: string): boolean {
  const key = resolveChuggerClipKey(text);
  return !!key && !!CHUGGER_VOICE_CLIPS[key];
}

async function unloadCurrentSound(): Promise<void> {
  const sound = currentSound;
  currentSound = null;
  if (!sound) return;
  try {
    await sound.stopAsync();
  } catch {
    // ignore
  }
  try {
    await sound.unloadAsync();
  } catch {
    // ignore
  }
}

/** Убирает эмодзи и лишние символы, чтобы TTS не читал их вслух. */
export function cleanForSpeech(text: string): string {
  return (text || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function findMaleRussianVoice(): Promise<string | null> {
  if (cachedVoiceId !== undefined) return cachedVoiceId;
  try {
    if (Platform.OS === 'web') {
      cachedVoiceId = null;
      return null;
    }
    const voices = await Speech.getAvailableVoicesAsync();
    const russian = (voices || []).filter((v) => (v.language || '').toLowerCase().startsWith('ru'));
    const name = (v: { name?: string; identifier?: string }) => `${v.name || ''} ${v.identifier || ''}`.toLowerCase();
    // На Android/iOS у русских голосов встречаются такие имена мужских голосов.
    const preferred = russian.find((v) => /(pavel|dmitr|yuri|yuriy|andrey|artem|artemiy|maxim|ilya|male|мужск|павел|дмитрий|юрій|юрий|андрей|артём|артем|максим|илья)/i.test(name(v)))
      || russian.find((v) => !/(female|женск|alena|alyona|anna|irina|katya|milena|oxana|oksana|svetlana|tatyana|татьяна|алёна|алена|ирина|милена|оксана|светлана)/i.test(name(v)));
    cachedVoiceId = preferred?.identifier || null;
  } catch {
    cachedVoiceId = null;
  }
  return cachedVoiceId;
}

export interface SpeakOptions {
  onStart?: () => void;
  onDone?: () => void;
}

/** Озвучить реплику Хирона низким голосом. Безопасно: ошибки TTS не всплывают наружу. */
export async function speakChugger(text: string, options?: SpeakOptions): Promise<void> {
  const clean = cleanForSpeech(text);
  if (!clean) {
    options?.onDone?.();
    return;
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    options?.onDone?.();
  };
  // 1) Записанный нейросетевой голос (основной путь).
  const clipKey = resolveChuggerClipKey(clean);
  if (clipKey && CHUGGER_VOICE_CLIPS[clipKey]) {
    try {
      await stopChuggerSpeech();
      options?.onStart?.();
      const { sound } = await Audio.Sound.createAsync(
        CHUGGER_VOICE_CLIPS[clipKey],
        { shouldPlay: true, volume: 1.0 },
        (status: AVPlaybackStatus) => {
          if (!status.isLoaded) {
            if (status.error) finish();
            return;
          }
          if (status.didJustFinish) {
            finish();
            void unloadCurrentSound();
          }
        },
      );
      currentSound = sound;
      const guardMs = Math.min(45000, 3000 + clean.length * 95);
      setTimeout(() => {
        finish();
        void unloadCurrentSound();
      }, guardMs);
      return;
    } catch {
      // упадём на системный TTS ниже
    }
  }
  // 2) Запасной путь — системный TTS для реплик без записи.
  try {
    await Speech.stop();
    const voice = await findMaleRussianVoice();
    const speechOptions: Speech.SpeechOptions = {
      language: 'ru-RU',
      // Низкий питч + чуть замедленный темп = тяжёлый «олимпийский» баритон.
      pitch: 0.62,
      rate: 0.94,
      volume: 1.0,
      onStart: () => options?.onStart?.(),
      onDone: finish,
      onStopped: finish,
      onError: finish,
    };
    if (voice) speechOptions.voice = voice;
    Speech.speak(clean, speechOptions);
    // Страховка: если платформа молчит и не присылает onDone/onError.
    const guardMs = Math.min(45000, 2200 + clean.length * 85);
    setTimeout(finish, guardMs);
  } catch {
    finish();
  }
}

export async function stopChuggerSpeech(): Promise<void> {
  try {
    await Speech.stop();
  } catch {
    // ignore
  }
  await unloadCurrentSound();
}

export async function loadChuggerVoiceEnabled(): Promise<boolean> {
  try {
    const raw = await loadRawStorageItem(VOICE_PREF_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export async function saveChuggerVoiceEnabled(enabled: boolean): Promise<void> {
  try {
    await saveRawStorageItem(VOICE_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}
