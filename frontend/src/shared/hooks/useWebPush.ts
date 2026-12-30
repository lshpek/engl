import { useCallback, useEffect, useState } from "react";
import { apiRequest, isQueuedResponse } from "../api/client";

export interface UseWebPushState {
  isSupported: boolean;
  isSubscribed: boolean;
  subscribed: boolean;
  isBusy: boolean;
  busy: boolean;
  message: string | null;
  error: string | null;
  subscribe: (vapidPublicKey?: string) => Promise<void>;
  subscribeOnClick: (vapidPublicKey?: string) => Promise<void>;
  unsubscribe: () => Promise<void>;
}

interface PushStatusResponse {
  subscribed: boolean;
  count: number;
}

function urlBase64ToArrayBuffer(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    view[i] = raw.charCodeAt(i);
  }
  return buffer;
}

export function useWebPush(): UseWebPushState {
  const isSupported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<PushStatusResponse>("/api/v1/push/status", { skipOfflineQueue: true })
      .then((res) => {
        if (active && !isQueuedResponse(res) && res && typeof res.subscribed === "boolean") {
          setIsSubscribed(res.subscribed);
        }
      })
      .catch(() => {
        // Keep default false silently on offline boot
      });
    return () => {
      active = false;
    };
  }, []);

  const subscribe = useCallback(
    async (vapidPublicKey?: string): Promise<void> => {
      if (!isSupported) {
        const msg = "Web Push не поддерживается браузером";
        setError(msg);
        setMessage(msg);
        return;
      }
      setIsBusy(true);
      setError(null);
      setMessage(null);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          const msg = "Разрешение на уведомления не выдано";
          setError(msg);
          setMessage(msg);
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          ...(vapidPublicKey ? { applicationServerKey: urlBase64ToArrayBuffer(vapidPublicKey) } : {}),
        });
        const json = sub.toJSON();
        await apiRequest<{ ok: boolean }>("/api/v1/push/subscribe", {
          method: "POST",
          body: { endpoint: json.endpoint, keys: json.keys },
          skipOfflineQueue: true,
        });
        setIsSubscribed(true);
        setMessage("Уведомления включены");
      } catch {
        const msg = "Не удалось включить уведомления";
        setError(msg);
        setMessage(msg);
      } finally {
        setIsBusy(false);
      }
    },
    [isSupported],
  );

  const unsubscribe = useCallback(async (): Promise<void> => {
    setIsBusy(true);
    setError(null);
    setMessage(null);
    let endpoint: string | undefined;
    try {
      if (isSupported) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe();
        }
      }
      const query = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : "";
      await apiRequest<{ ok: boolean }>(`/api/v1/push/subscribe${query}`, {
        method: "DELETE",
        skipOfflineQueue: true,
      });
      setIsSubscribed(false);
      setMessage("Уведомления отключены");
    } catch {
      const msg = "Не удалось отключить уведомления";
      setError(msg);
      setMessage(msg);
    } finally {
      setIsBusy(false);
    }
  }, [isSupported]);

  const subscribeOnClick = useCallback(
    async (vapidPublicKey?: string): Promise<void> => {
      if (isSubscribed) {
        await unsubscribe();
      } else {
        await subscribe(vapidPublicKey);
      }
    },
    [isSubscribed, subscribe, unsubscribe],
  );

  return {
    isSupported,
    isSubscribed,
    subscribed: isSubscribed,
    isBusy,
    busy: isBusy,
    message,
    error,
    subscribe,
    subscribeOnClick,
    unsubscribe,
  };
}
