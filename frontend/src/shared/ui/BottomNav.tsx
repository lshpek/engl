import { BookOpen, Home, Layers, NotebookPen, Route } from "lucide-react";

export type RootTab = "today" | "practice" | "courses" | "vault" | "notebook";

interface BottomNavProps {
  activeTab: RootTab;
  dueCount: number;
  onSelect: (tab: RootTab) => void;
}

const TAB_ITEMS: Array<{ id: RootTab; label: string; icon: typeof Home }> = [
  { id: "today", label: "Сегодня", icon: Home },
  { id: "practice", label: "Практика", icon: Layers },
  { id: "courses", label: "Курсы", icon: Route },
  { id: "vault", label: "Словарь", icon: BookOpen },
  { id: "notebook", label: "Блокнот", icon: NotebookPen },
];

export function BottomNav({ activeTab, dueCount, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="Основная навигация"
      className="relative z-30 shrink-0 border-t border-white/[0.065] bg-[#060A08]/92 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur-xl"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 gap-0.5">
        {TAB_ITEMS.map((item) => {
          const active = activeTab === item.id;
          const Icon = item.icon;
          const badge = item.id === "practice" && dueCount > 0 ? dueCount : undefined;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onSelect(item.id)}
              className={`tap-press touch-manipulation relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-[11px] font-medium ${
                active ? "text-ink-primary" : "text-ink-tertiary"
              }`}
            >
              <div
                className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  active
                    ? "bg-gradient-to-b from-[#1F4B3A]/90 to-[#122E24] ring-1 ring-inset ring-[#86C7AE]/15"
                    : "bg-transparent"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${
                    active ? "text-brand-soft" : "text-ink-tertiary"
                  }`}
                  strokeWidth={1.75}
                />
                {badge !== undefined && (
                  <span className="badge-count tabular-nums absolute -right-1 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[11px] font-semibold leading-none text-[#F2F8F5] ring-2 ring-[#060A08]">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </div>
              <span className="truncate leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
