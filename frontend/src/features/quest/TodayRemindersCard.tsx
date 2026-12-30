import { Bell } from "lucide-react";
import { useWebPush } from "../../shared/hooks/useWebPush";
import { hapticTap } from "../../shared/utils/haptics";

export function TodayRemindersCard() {
  const push = useWebPush();

  return (
    <section className="surface-l1 flex items-center justify-between gap-3 rounded-[22px] p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br from-[#143E30] to-[#0A1A13] text-brand-soft">
          <Bell className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-ink-primary">Напоминания</div>
          <div className="truncate text-[11px] text-ink-secondary">
            {push.message ??
              (push.subscribed
                ? "Включены на устройстве"
                : "Мягко напомним, когда пора заниматься.")}
          </div>
        </div>
      </div>
      <button
        type="button"
        disabled={push.busy}
        onClick={() => {
          hapticTap();
          void push.subscribeOnClick();
        }}
        className={`tap-press touch-target touch-manipulation inline-flex h-9 shrink-0 items-center rounded-control px-3 text-xs font-medium ${
          push.subscribed ? "bg-[#146B4E]/22 text-brand-success" : "btn-secondary text-brand-soft"
        }`}
      >
        {push.busy ? "..." : push.subscribed ? "Включено" : "Включить"}
      </button>
    </section>
  );
}
