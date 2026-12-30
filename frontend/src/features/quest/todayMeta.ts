import {
  AudioLines,
  BookOpenText,
  Layers,
  MessageCircle,
  Sparkles,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { SessionView } from "../../App";

export type PracticeTarget = Exclude<SessionView, "none">;

export interface TodayAct {
  num: number;
  title: string;
  subtitle: string;
  done: boolean;
  target: PracticeTarget;
}

export const ACT_META: Record<PracticeTarget, { icon: LucideIcon; tile: string }> = {
  quiz: { icon: Sparkles, tile: "from-[#1E4A3B] to-[#0B1F19] text-brand-soft" },
  fsrs: { icon: Layers, tile: "from-[#3A2F1A] to-[#1A1409] text-[#F2C879]" },
  input: { icon: BookOpenText, tile: "from-[#16364A] to-[#0C1A22] text-[#9ED7FF]" },
  shadowing: { icon: AudioLines, tile: "from-[#2E2A50] to-[#15132A] text-[#C6BEFF]" },
  sparring: { icon: MessageCircle, tile: "from-[#3B2230] to-[#1B1017] text-[#F4B5D0]" },
  fluency: { icon: Timer, tile: "from-[#143E30] to-[#0A1A13] text-brand-soft" },
};

export function pluralWords(n: number): string {
  const m100 = Math.abs(n) % 100;
  const m10 = m100 % 10;
  if (m100 >= 11 && m100 <= 14) return "слов";
  if (m10 === 1) return "слово";
  if (m10 >= 2 && m10 <= 4) return "слова";
  return "слов";
}
