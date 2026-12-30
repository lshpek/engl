import type {
  NotebookState,
  NoteItem,
  PromoteNoteToFSRSResult,
  ReminderCategory,
  ReminderItem,
} from "../types/notebook";
import { apiGet, apiPost } from "./client";

async function apiPatch<TReq, TRes>(path: string, body: TReq): Promise<TRes> {
  const response = await fetch(path, {
    method: "PATCH",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  return (await response.json()) as TRes;
}

async function apiDelete(path: string): Promise<void> {
  const response = await fetch(path, { method: "DELETE", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
}

export const notebookApi = {
  getState: () => apiGet<NotebookState>("/api/v1/notebook"),
  createReminder: (text: string, category: ReminderCategory) =>
    apiPost<{ text: string; category: ReminderCategory }, ReminderItem>(
      "/api/v1/notebook/reminders",
      { text, category }
    ),
  toggleReminder: (id: number, done: boolean) =>
    apiPatch<{ done: boolean }, ReminderItem>(`/api/v1/notebook/reminders/${id}`, { done }),
  deleteReminder: (id: number) => apiDelete(`/api/v1/notebook/reminders/${id}`),
  resetDoneReminders: () =>
    apiPost<undefined, { reset_count: number }>("/api/v1/notebook/reminders/reset-done"),
  createNote: (input: { title: string; body: string; phrase_en?: string; pinned?: boolean }) =>
    apiPost<typeof input, NoteItem>("/api/v1/notebook/notes", input),
  updateNote: (
    id: number,
    input: { title?: string; body?: string; phrase_en?: string; pinned?: boolean }
  ) => apiPatch<typeof input, NoteItem>(`/api/v1/notebook/notes/${id}`, input),
  togglePinNote: (id: number, pinned: boolean) =>
    apiPatch<{ pinned: boolean }, NoteItem>(`/api/v1/notebook/notes/${id}`, { pinned }),
  deleteNote: (id: number) => apiDelete(`/api/v1/notebook/notes/${id}`),
  promoteNoteToFSRS: (id: number) =>
    apiPost<undefined, PromoteNoteToFSRSResult>(`/api/v1/notebook/notes/${id}/promote-fsrs`),
};
