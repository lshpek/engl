import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

interface TopAppBarProps {
  title: string;
  onBack: () => void;
  rightSlot?: ReactNode;
}

export function TopAppBar({ title, onBack, rightSlot }: TopAppBarProps) {
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-3 flex min-h-[52px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#060A08]/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-1.5 py-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Назад"
          className="tap-press touch-manipulation inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <h1 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-ink-primary">
          {title}
        </h1>
      </div>
      {rightSlot && <div className="flex shrink-0 items-center gap-2 pr-1">{rightSlot}</div>}
    </header>
  );
}
