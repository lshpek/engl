import {
  AudioLines,
  BookMarked,
  Headphones,
  MessageCircle,
  PenLine,
  Puzzle,
  type LucideIcon,
} from "lucide-react";
import type { CourseFocus } from "../../shared/types/courses";

interface FocusMeta {
  label: string;
  chip: string;
  tile: string;
  icon: LucideIcon;
}

export const FOCUS_META: Record<CourseFocus, FocusMeta> = {
  pronunciation: {
    label: "Произношение",
    chip: "bg-[#16364A] text-[#9ED7FF]",
    tile: "from-[#16364A] to-[#0C1A22] text-[#9ED7FF]",
    icon: AudioLines,
  },
  listening: {
    label: "Слушание",
    chip: "bg-[#142B22] text-brand-soft",
    tile: "from-[#143E30] to-[#0A1A13] text-brand-soft",
    icon: Headphones,
  },
  vocabulary: {
    label: "Слова",
    chip: "bg-[#3A2F1A] text-brand-warn",
    tile: "from-[#3A2F1A] to-[#1A1409] text-brand-warn",
    icon: BookMarked,
  },
  grammar: {
    label: "Грамматика",
    chip: "bg-[#262C4D] text-[#B8C2FF]",
    tile: "from-[#262C4D] to-[#111527] text-[#B8C2FF]",
    icon: Puzzle,
  },
  speaking: {
    label: "Разговор",
    chip: "bg-[#3B2230] text-[#F4B5D0]",
    tile: "from-[#3B2230] to-[#1B1017] text-[#F4B5D0]",
    icon: MessageCircle,
  },
  writing: {
    label: "Письмо",
    chip: "bg-[#253B36] text-[#A7E0CB]",
    tile: "from-[#253B36] to-[#101C19] text-[#A7E0CB]",
    icon: PenLine,
  },
};

export const FOCUS_ORDER: CourseFocus[] = [
  "pronunciation",
  "listening",
  "vocabulary",
  "grammar",
  "speaking",
  "writing",
];

export function focusMeta(focus: string): FocusMeta {
  return FOCUS_META[focus as CourseFocus] ?? FOCUS_META.listening;
}

export function levelLabel(level: string): string {
  if (level === "A1" || level === "A2" || level === "B1" || level === "B2" || level === "C1") {
    return level;
  }
  return level;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod100 = Math.abs(n) % 100;
  const mod10 = mod100 % 10;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}
