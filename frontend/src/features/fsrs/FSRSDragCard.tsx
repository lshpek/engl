import { useRef, useState } from "react";
import type { FSRSQueueCard } from "../../shared/types/mvp";
import { ClozeDisplay } from "./ClozeDisplay";

interface FSRSDragCardProps {
  card: FSRSQueueCard;
  revealed: boolean;
  blindMode: boolean;
  onPlayAudio: () => void;
  onSwipeRate: (rating: 1 | 3) => void;
}

export function FSRSDragCard({
  card,
  revealed,
  blindMode,
  onPlayAudio,
  onSwipeRate,
}: FSRSDragCardProps) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const originRef = useRef<{ x: number; y: number } | null>(null);

  const dragStrength = Math.min(1, Math.abs(dragX) / 80);
  const dynamicBorder =
    dragX > 18
      ? `rgba(52, 168, 130, ${(0.2 + dragStrength * 0.45).toFixed(2)})`
      : dragX < -18
        ? `rgba(190, 18, 60, ${(0.2 + dragStrength * 0.45).toFixed(2)})`
        : undefined;

  return (
    <div
      onTouchStart={(e) => {
        if (!revealed) return;
        const t = e.touches[0];
        if (t) originRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchMove={(e) => {
        if (!revealed || !originRef.current) return;
        const t = e.touches[0];
        if (!t) return;
        const dx = t.clientX - originRef.current.x;
        const dy = t.clientY - originRef.current.y;
        if (!isDragging && Math.abs(dy) > Math.abs(dx)) {
          originRef.current = null;
          return;
        }
        setIsDragging(true);
        setDragX(Math.max(-110, Math.min(110, dx)));
      }}
      onTouchEnd={() => {
        originRef.current = null;
        if (!isDragging) return;
        const finalX = dragX;
        setIsDragging(false);
        setDragX(0);
        if (finalX > 80) onSwipeRate(3);
        else if (finalX < -80) onSwipeRate(1);
      }}
      onTouchCancel={() => {
        originRef.current = null;
        setIsDragging(false);
        setDragX(0);
      }}
      style={{
        borderColor: dynamicBorder,
        transform: `translate3d(${dragX}px, 0, 0) rotate(${(dragX * 0.035).toFixed(2)}deg)`,
        transition: isDragging ? "none" : "transform 220ms var(--ease-out), border-color 180ms ease",
      }}
      className="panel-in surface-l1 relative w-full rounded-card p-4"
    >
      {dragX > 18 && (
        <div
          style={{ opacity: dragStrength }}
          className="pointer-events-none absolute right-4 top-4 z-10 rounded-full border border-[#34A882]/60 bg-[#146B4E]/30 px-3 py-1 text-xs font-semibold text-brand-success"
        >
          Помню
        </div>
      )}
      {dragX < -18 && (
        <div
          style={{ opacity: dragStrength }}
          className="pointer-events-none absolute left-4 top-4 z-10 rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-1 text-xs font-semibold text-brand-danger"
        >
          Забыл
        </div>
      )}
      <ClozeDisplay card={card} revealed={revealed} blindMode={blindMode} onPlayAudio={onPlayAudio} />
    </div>
  );
}
