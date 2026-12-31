export interface TutorAttachment {
  id: number;
  filename: string;
  kind: "image" | "file";
  mime: string;
  url: string;
}

export interface TutorMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  explanation: string | null;
  attachments: TutorAttachment[];
  active_ms: number;
  created_at: string;
}

export interface TutorSession {
  id: number;
  title: string;
  preview?: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface TutorSessionDetail {
  session: TutorSession;
  messages: TutorMessage[];
}

export interface TutorSendResponse {
  user_message: TutorMessage;
  assistant_message: TutorMessage;
}

export interface TutorAnalyticsDay {
  date: string;
  reviews: number;
  quiz_correct: number;
  accuracy: number;
  new_words: number;
  minutes: number;
  input_done: boolean;
  shadowing_done: boolean;
  sparring_done: boolean;
  chat_messages: number;
  notes: number;
}

export interface TutorAnalyticsTotals {
  reviews: number;
  quiz_correct: number;
  accuracy: number;
  new_words: number;
  minutes: number;
  chat_messages: number;
  notes: number;
  active_days: number;
}

export interface TutorAnalytics {
  today: TutorAnalyticsDay;
  days: TutorAnalyticsDay[];
  totals: TutorAnalyticsTotals;
  summary_ru: string;
}

export interface TutorReminder {
  id: number;
  text: string;
  remind_at: string;
  repeat_rule: "once" | "daily";
  active: boolean;
  last_notified_at: string | null;
}

export interface TutorVoiceRole {
  id: "angry";
  label: string;
  description: string;
  sample: string;
  default_voice: "onyx";
  warning: string | null;
}

export interface TutorVoiceTone {
  id: "onyx";
  label: string;
  description: string;
  gender: string;
}

export interface TutorVoiceOptions {
  roles: TutorVoiceRole[];
  voices: TutorVoiceTone[];
}

export interface TutorVoicePreview {
  role: string;
  voice: string;
  audio_url: string;
  text: string;
}

export interface TutorVoiceStart {
  session_id: number;
  role: string;
  voice: string;
  greeting_text: string;
  audio_url: string | null;
  assistant_message: TutorMessage;
  mood: string;
  gesture: string;
  anger: number;
  sfx: string;
}

export interface TutorVoiceTurn {
  session_id: number;
  role: string;
  voice: string;
  user_text: string;
  user_message: TutorMessage;
  assistant_message: TutorMessage;
  audio_url: string | null;
  mood: string;
  gesture: string;
  anger: number;
  sfx: string;
}
