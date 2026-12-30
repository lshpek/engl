export type ReminderCategory = "rule" | "media" | "habit";

export interface NoteItem {
  id: number;
  title: string;
  body: string;
  phrase_en: string | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReminderItem {
  id: number;
  text: string;
  category: ReminderCategory;
  done: boolean;
  created_at: string;
}

export interface NotebookState {
  strict_rules: string[];
  reminders: ReminderItem[];
  notes: NoteItem[];
}

export interface PromoteNoteToFSRSResult {
  note_id: number;
  lexicon_item_id: number;
  card_id: number;
  chunk_en: string;
}
