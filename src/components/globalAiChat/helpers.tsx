import React from 'react';
import { Text } from 'react-native';
import { Dumbbell, Flame, TrendingUp, Utensils } from 'lucide-react-native';
import { AnalysisKind } from './buildAppContext';

export interface GlobalChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  modelUsed?: string;
  attachments?: Array<{ kind: 'image' | 'file'; name: string; uri?: string }>;
}

export interface GlobalChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: GlobalChatMessage[];
}

export const STARTER_CARDS: Array<{
  id: AnalysisKind;
  title: string;
  subtitle: string;
  tag: string;
  visiblePrompt: string;
  Icon: React.ComponentType<any>;
}> = [
  {
    id: 'plan',
    title: 'План на неделю',
    subtitle: 'Разбор цели и нагрузки',
    tag: 'ПЛАН',
    visiblePrompt: 'Проанализируй мою программу, цель и нагрузку — дай чёткий план на неделю.',
    Icon: Dumbbell,
  },
  {
    id: 'protein',
    title: 'Добор белка',
    subtitle: 'Разбор рациона сегодня',
    tag: 'КБЖУ',
    visiblePrompt: 'Проанализируй мой сегодняшний рацион по КБЖУ и скажи, чем лучше добрать белок без лишнего жира.',
    Icon: Utensils,
  },
  {
    id: 'plateau',
    title: 'Пробить плато',
    subtitle: 'Анализ рабочих весов',
    tag: 'СИЛА',
    visiblePrompt: 'Проанализируй мои последние рабочие веса и подскажи, как пробить плато без травм.',
    Icon: TrendingUp,
  },
  {
    id: 'recovery',
    title: 'Восстановление',
    subtitle: 'Усталость, сон и ЦНС',
    tag: 'ЦНС',
    visiblePrompt: 'Проанализируй мой объём последних тренировок и дай протокол восстановления.',
    Icon: Flame,
  },
];

export const RELATED_FOLLOWUPS = [
  'Дай пошаговый план действий на завтра',
  'Какие слабые места видны по моим данным?',
  'Сделай краткий чек-лист на эту неделю',
];

export function makeNewSession(): GlobalChatSession {
  const now = Date.now();
  return {
    id: `gchat_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'Новый чат',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function deriveTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Новый чат';
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateShort(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} · ${formatTime(ts)}`;
}

export function renderFormattedText(text: string, baseStyle: any, boldStyle: any) {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={baseStyle} selectable>
      {segments.map((seg, i) => {
        if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
          return (
            <Text key={i} style={boldStyle}>
              {seg.slice(2, -2)}
            </Text>
          );
        }
        return <React.Fragment key={i}>{seg}</React.Fragment>;
      })}
    </Text>
  );
}
