export type QueueMethod = "POST" | "PATCH";
export type QueueStatus = "pending" | "failed";

export interface OfflineMutation {
  idempotency_key: string;
  client_timestamp_utc: string;
  url: string;
  method: QueueMethod;
  body: string;
  status: QueueStatus;
  created_at_ms: number;
  last_error?: string;
}

const DB_NAME = "bringl-offline-v1";
const DB_VERSION = 1;
const STORE_NAME = "mutations";
const QUEUE_EVENT = "bringl:offline-queue-changed";
const QUEUEABLE_PREFIXES = [
  "/api/v1/fsrs/review",
  "/api/v1/reviews",
  "/api/v1/notebook",
  "/api/v1/notes",
  "/api/v1/reminders",
];

function createUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${h.slice(0, 4).join("")}-${h.slice(4, 6).join("")}-${h.slice(6, 8).join("")}-${h.slice(8, 10).join("")}-${h.slice(10, 16).join("")}`;
}

export function isQueueableMutation(url: string, method: string): method is QueueMethod {
  const upper = method.toUpperCase();
  return (upper === "POST" || upper === "PATCH") && QUEUEABLE_PREFIXES.some((p) => url.startsWith(p));
}

function emitQueueChange(count: number): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<number>(QUEUE_EVENT, { detail: count }));
  }
}

export function subscribeQueueChange(listener: (count: number) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<number>).detail;
    listener(typeof detail === "number" ? detail : 0);
  };
  window.addEventListener(QUEUE_EVENT, handler);
  return () => window.removeEventListener(QUEUE_EVENT, handler);
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "idempotency_key" });
        store.createIndex("by_created_at", "created_at_ms", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await openQueueDb();
  try {
    return await fn(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
  } finally {
    db.close();
  }
}

export async function listMutations(): Promise<OfflineMutation[]> {
  if (typeof indexedDB === "undefined") return [];
  const items = await withStore("readonly", (store) => wrapRequest(store.getAll()) as Promise<OfflineMutation[]>);
  return items.sort((a, b) => a.created_at_ms - b.created_at_ms);
}

export async function getQueueCount(): Promise<number> {
  return (await listMutations()).length;
}

export async function enqueueMutation(
  url: string,
  method: QueueMethod,
  body: string,
  idempotencyKey?: string,
): Promise<OfflineMutation> {
  const entry: OfflineMutation = {
    idempotency_key: idempotencyKey ?? createUuidV4(),
    client_timestamp_utc: new Date().toISOString(),
    url,
    method,
    body,
    status: "pending",
    created_at_ms: Date.now(),
  };
  await withStore("readwrite", (store) => wrapRequest(store.put(entry)));
  emitQueueChange(await getQueueCount());
  return entry;
}

export async function markMutationFailed(idempotencyKey: string, errorMessage: string): Promise<void> {
  await withStore("readwrite", async (store) => {
    const existing = (await wrapRequest(store.get(idempotencyKey))) as OfflineMutation | undefined;
    if (existing) {
      await wrapRequest(store.put({ ...existing, status: "failed", last_error: errorMessage.slice(0, 240) }));
    }
  });
  emitQueueChange(await getQueueCount());
}

export async function removeMutation(idempotencyKey: string): Promise<void> {
  await withStore("readwrite", (store) => wrapRequest(store.delete(idempotencyKey)));
  emitQueueChange(await getQueueCount());
}
