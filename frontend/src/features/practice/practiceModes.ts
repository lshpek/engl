import {
  AudioLines,
  BookOpenText,
  Layers,
  MessageCircle,
  Sparkles,
  Timer,
  type LucideIcon,
} from "lucide-react";

export type PracticeModeId = "quiz" | "fsrs" | "input" | "shadowing" | "sparring" | "fluency";

export interface PracticeModeMeta {
  id: PracticeModeId;
  title: string;
  action: string;
  description: string;
  minutes: string;
  icon: LucideIcon;
  tile: string;
}

export const PRACTICE_MODES: PracticeModeMeta[] = [
  {
    id: "quiz",
    title: "Умная тренировка",
    action: "Начать умную тренировку",
    description: "Контекст, выбор перевода и ввод. Ошибки возвращаются в конце, а FSRS сам решает, когда повторить слово.",
    minutes: "5–7 мин",
    icon: Sparkles,
    tile: "from-[#1E4A3B] to-[#0B1F19] text-brand-soft",
  },
  {
    id: "fsrs",
    title: "Карточки",
    action: "Повторить карточки",
    description: "Классическое вспоминание с самооценкой. Полезно, когда хочешь сам оценить, насколько хорошо помнишь.",
    minutes: "3–5 мин",
    icon: Layers,
    tile: "from-[#3A2F1A] to-[#1A1409] text-[#F2C879]",
  },
  {
    id: "input",
    title: "Слушать и читать",
    action: "Открыть текст",
    description: "Послушай историю, прочитай её и нажми на незнакомые слова.",
    minutes: "7–10 мин",
    icon: BookOpenText,
    tile: "from-[#16364A] to-[#0C1A22] text-[#9ED7FF]",
  },
  {
    id: "shadowing",
    title: "Произношение",
    action: "Начать тренировку",
    description: "Повтори фразу за диктором, запиши себя и узнай, что улучшить.",
    minutes: "5–8 мин",
    icon: AudioLines,
    tile: "from-[#2E2A50] to-[#15132A] text-[#C6BEFF]",
  },
  {
    id: "sparring",
    title: "Разговор",
    action: "Начать разговор",
    description: "Ответь собеседнику голосом или текстом. Ошибаться можно.",
    minutes: "5–7 мин",
    icon: MessageCircle,
    tile: "from-[#3B2230] to-[#1B1017] text-[#F4B5D0]",
  },
  {
    id: "fluency",
    title: "Скорость речи",
    action: "Начать пересказ",
    description: "Расскажи историю три раза подряд: 30, 20 и 15 секунд.",
    minutes: "2–3 мин",
    icon: Timer,
    tile: "from-[#143E30] to-[#0A1A13] text-brand-soft",
  },
];

export function practiceMode(id: PracticeModeId): PracticeModeMeta {
  return PRACTICE_MODES.find((mode) => mode.id === id) ?? PRACTICE_MODES[0];
}

export function nextPracticeModeId(quest: {
  fsrs_done: boolean;
  input_done: boolean;
  shadowing_done: boolean;
  sparring_done: boolean;
  due_cards_count: number;
}): PracticeModeId {
  if (!quest.fsrs_done && quest.due_cards_count > 0) return "quiz";
  if (!quest.input_done) return "input";
  if (!quest.shadowing_done) return "shadowing";
  if (!quest.sparring_done) return "sparring";
  return "fluency";
}
