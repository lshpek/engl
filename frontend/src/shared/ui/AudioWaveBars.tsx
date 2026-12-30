interface AudioWaveBarsProps {
  volumeLevel: number;
  active: boolean;
}

const WEIGHTS = [0.42, 0.72, 0.94, 1, 0.88, 0.65, 0.46];

export function AudioWaveBars({ volumeLevel, active }: AudioWaveBarsProps) {
  const norm = Math.max(0.14, Math.min(1, volumeLevel / 100));
  return (
    <div aria-hidden="true" className="flex h-6 items-center justify-center gap-1.5">
      {WEIGHTS.map((w, idx) => {
        const scaleY = active ? Math.max(0.22, Math.min(1, norm * w + 0.14)) : 0.22;
        return (
          <span
            key={idx}
            className="h-full w-1 origin-center rounded-full bg-[#FDA4AF] transition-transform duration-100"
            style={{ transform: `scaleY(${scaleY.toFixed(2)})` }}
          />
        );
      })}
    </div>
  );
}
