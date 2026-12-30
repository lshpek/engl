import {
  enqueueMutation,
  isQueueableMutation,
  listMutations,
  markMutationFailed,
  removeMutation,
} from "../lib/offlineQueue";

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  skipOfflineQueue?: boolean;
}

export interface ApiQueuedResult {
  queued: true;
  idempotency_key: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

let flushInFlight: Promise<void> | null = null;
let listenersBound = false;

function buildKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

async function readErrorDetail(resp: Response): Promise<string> {
  try {
    const data = (await resp.json()) as { detail?: unknown };
    if (typeof data.detail === "string") return data.detail;
    if (data.detail && typeof data.detail === "object" && "detail" in data.detail) {
      const nested = (data.detail as { detail?: unknown }).detail;
      if (typeof nested === "string") return nested;
    }
  } catch {
    // Non-JSON error body
  }
  return `HTTP ${resp.status}`;
}

export function isQueuedResponse(value: unknown): value is ApiQueuedResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "queued" in value &&
    (value as { queued?: unknown }).queued === true
  );
}

export async function apiRequest<T>(
  url: string,
  options: ApiRequestOptions = {},
): Promise<T | ApiQueuedResult> {
  const method = (options.method ?? "GET").toUpperCase() as NonNullable<ApiRequestOptions["method"]>;
  const canQueue = !options.skipOfflineQueue && isQueueableMutation(url, method);
  const serializedBody = options.body !== undefined ? JSON.stringify(options.body) : "{}";
  const idempotencyKey = options.headers?.["X-Idempotency-Key"] ?? buildKey();

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(canQueue ? { "X-Idempotency-Key": idempotencyKey } : {}),
    ...(options.headers ?? {}),
  };

  if (canQueue && typeof navigator !== "undefined" && !navigator.onLine) {
    const queued = await enqueueMutation(url, method, serializedBody, idempotencyKey);
    return { queued: true, idempotency_key: queued.idempotency_key };
  }

  try {
    const resp = await fetch(url, {
      method,
      headers,
      body: options.body !== undefined ? serializedBody : undefined,
      signal: options.signal,
    });
    if (!resp.ok) {
      throw new ApiError(resp.status, await readErrorDetail(resp));
    }
    if (resp.status === 204) {
      return undefined as T;
    }
    return (await resp.json()) as T;
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    if (canQueue) {
      const queued = await enqueueMutation(url, method, serializedBody, idempotencyKey);
      return { queued: true, idempotency_key: queued.idempotency_key };
    }
    throw err;
  }
}

export async function apiGet<T>(
  url: string,
  options: Omit<ApiRequestOptions, "method" | "body"> = {},
): Promise<T> {
  const res = await apiRequest<T>(url, { ...options, method: "GET", skipOfflineQueue: true });
  return res as T;
}

export function apiPost<TBody, TResp>(
  url: string,
  body?: TBody,
  options?: Omit<ApiRequestOptions, "method" | "body">,
): Promise<TResp>;
export function apiPost<TResp>(
  url: string,
  body?: unknown,
  options?: Omit<ApiRequestOptions, "method" | "body">,
): Promise<TResp>;
export async function apiPost<TBodyOrResp, TResp = TBodyOrResp>(
  url: string,
  body?: unknown,
  options: Omit<ApiRequestOptions, "method" | "body"> = {},
): Promise<TResp> {
  const res = await apiRequest<TResp>(url, { ...options, method: "POST", body });
  return res as TResp;
}

export async function apiPostForm<T>(
  url: string,
  formData: FormData,
  options: Omit<ApiRequestOptions, "method" | "body"> = {},
): Promise<T> {
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      ...(options.headers ?? {}),
    },
    body: formData,
    signal: options.signal,
  });
  if (!resp.ok) {
    throw new ApiError(resp.status, await readErrorDetail(resp));
  }
  if (resp.status === 204) {
    return undefined as T;
  }
  return (await resp.json()) as T;
}

export async function flushOfflineQueue(): Promise<void> {
  if (flushInFlight || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return flushInFlight ?? undefined;
  }

  flushInFlight = (async () => {
    const items = await listMutations();
    for (const item of items) {
      if (item.status !== "pending") continue;
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      try {
        const resp = await fetch(item.url, {
          method: item.method,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Idempotency-Key": item.idempotency_key,
            "X-Client-Timestamp-Utc": item.client_timestamp_utc,
          },
          body: item.body,
        });
        if (resp.ok || resp.status === 204 || resp.status === 409) {
          await removeMutation(item.idempotency_key);
        } else if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
          await markMutationFailed(item.idempotency_key, await readErrorDetail(resp));
        } else {
          break;
        }
      } catch {
        break;
      }
    }
  })();

  try {
    await flushInFlight;
  } finally {
    flushInFlight = null;
  }
}

export function initOfflineQueueSync(): () => void {
  if (typeof window === "undefined" || listenersBound) {
    return () => undefined;
  }
  listenersBound = true;
  const onOnline = (): void => {
    void flushOfflineQueue();
  };
  window.addEventListener("online", onOnline);
  void flushOfflineQueue();
  return () => {
    window.removeEventListener("online", onOnline);
    listenersBound = false;
  };
}
