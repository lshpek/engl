import type {
  TutorAnalytics,
  TutorMessage,
  TutorReminder,
  TutorSendResponse,
  TutorSession,
  TutorSessionDetail,
} from "../types/tutor";
import { apiGet, apiPost, apiRequest } from "./client";

export interface TutorAttachmentUpload {
  id: number;
  filename: string;
  kind: "image" | "file";
  mime: string;
  url: string;
}

function patchOrDelete<T>(path: string, method: "PATCH" | "DELETE", body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method, body, skipOfflineQueue: true }) as Promise<T>;
}

export const tutorApi = {
  listSessions: () => apiGet<{ sessions: TutorSession[] }>("/api/v1/tutor/sessions"),
  createSession: (title?: string) =>
    apiPost<{ title?: string }, TutorSession>("/api/v1/tutor/sessions", title ? { title } : {}),
  getSession: (id: number) => apiGet<TutorSessionDetail>(`/api/v1/tutor/sessions/${id}`),
  renameSession: (id: number, title: string) =>
    patchOrDelete<TutorSession>(`/api/v1/tutor/sessions/${id}`, "PATCH", { title }),
  deleteSession: (id: number) =>
    patchOrDelete<{ ok: boolean }>(`/api/v1/tutor/sessions/${id}`, "DELETE"),
  uploadAttachment: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiPostForUpload(form);
  },
  sendMessage: (sessionId: number, text: string, activeMs: number, attachmentIds: number[]) =>
    apiPost<Record<string, unknown>, TutorSendResponse>(
      `/api/v1/tutor/sessions/${sessionId}/messages`,
      { text, active_ms: activeMs, attachment_ids: attachmentIds },
      { skipOfflineQueue: true }
    ),
  explain: (messageId: number, scope: "full" | "focus", focus?: string) =>
    apiPost<Record<string, unknown>, TutorMessage>(
      `/api/v1/tutor/messages/${messageId}/explain`,
      { scope, focus: focus ?? null },
      { skipOfflineQueue: true }
    ),
  analytics: (days = 14) => apiGet<TutorAnalytics>(`/api/v1/tutor/analytics?days=${days}`),
  listReminders: () => apiGet<{ reminders: TutorReminder[] }>("/api/v1/tutor/reminders"),
  createReminder: (text: string, remindAt: string, repeatRule: "once" | "daily") =>
    apiPost<Record<string, unknown>, TutorReminder>("/api/v1/tutor/reminders", {
      text,
      remind_at: remindAt,
      repeat_rule: repeatRule,
    }),
  patchReminder: (id: number, patch: Partial<Pick<TutorReminder, "active" | "text" | "remind_at" | "repeat_rule">> & { notified?: boolean }) =>
    patchOrDelete<TutorReminder>(`/api/v1/tutor/reminders/${id}`, "PATCH", patch),
  deleteReminder: (id: number) =>
    patchOrDelete<{ ok: boolean }>(`/api/v1/tutor/reminders/${id}`, "DELETE"),
};

async function apiPostForUpload(form: FormData): Promise<TutorAttachmentUpload> {
  const resp = await fetch("/api/v1/tutor/attachments", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: form,
  });
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const data = (await resp.json()) as { detail?: unknown };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      // keep status fallback
    }
    throw new Error(detail);
  }
  return (await resp.json()) as TutorAttachmentUpload;
}
