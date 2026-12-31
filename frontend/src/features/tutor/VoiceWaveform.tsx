interface VoiceWaveformProps {
  active: boolean;
  speaking?: boolean;
  level?: number;
  bars?: number;
}

export function VoiceWaveform({ active, speaking = false, level = 0, bars = 7 }: VoiceWaveformProps) {
  return (
    <div className={`flex h-8 items-center justify-center gap-1 ${active ? "opacity-100" : "opacity-35"}`} aria-hidden="true">
      {Array.from({ length: bars }).map((_, index) => {
        const wave = 0.35 + 0.65 * Math.abs(Math.sin(index * 1.7 + 0.6));
        const height = active ? Math.max(4, Math.round(wave * (speaking ? 26 : 6 + level * 26))) : 4;
        return (
          <span
            key={index}
            className={`w-[3px] rounded-full transition-all duration-100 ${speaking ? "bg-[#FF6A3D]" : "bg-brand-soft"}`}
            style={{ height: `${height}px`, opacity: active ? 0.95 : 0.4 }}
          />
        );
      })}
    </div>
  );
}
