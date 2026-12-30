import { useEffect, useState } from "react";
import { flushOfflineQueue } from "../api/client";
import { getQueueCount, subscribeQueueChange } from "../lib/offlineQueue";

export function OfflineQueueBadge() {
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    void getQueueCount().then((n) => {
      if (active) setCount(n);
    });
    const unsubscribe = subscribeQueueChange((n) => setCount(n));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (count <= 0) return null;

  return (
    <button
      type="button"
      onClick={() => void flushOfflineQueue()}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20"
      aria-live="polite"
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
      <span className="truncate">Не синхронизировано · {count} в очереди</span>
    </button>
  );
}
