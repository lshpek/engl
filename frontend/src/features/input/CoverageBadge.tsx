import { useEffect, useState } from "react";
import { apiGet } from "../../shared/api/client";

interface CoverageSummary {
  coverage_pct: number;
  band: "too_easy" | "i_plus_1" | "intensive" | "too_hard";
  unknown_tokens: number;
}

const BAND_LABEL: Record<CoverageSummary["band"], { text: string; style: string }> = {
  too_easy: { text: "Легко", style: "bg-[#146B4E]/22 text-brand-success" },
  i_plus_1: { text: "В самый раз", style: "bg-[#142B22] text-brand-soft ring-1 ring-inset ring-[#86C7AE]/25" },
  intensive: { text: "Сложновато", style: "bg-[#C6A76E]/15 text-brand-warn" },
  too_hard: { text: "Пока сложно", style: "border border-[var(--danger-border)] bg-[var(--danger-bg)] text-brand-danger" },
};

export function CoverageBadge({ unitId }: { unitId: number }) {
  const [cov, setCov] = useState<CoverageSummary | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<CoverageSummary>(`/api/v1/coverage/unit/${unitId}`, { signal: controller.signal })
      .then(setCov)
      .catch(() => setCov(null));
    return () => controller.abort();
  }, [unitId]);

  if (!cov) return null;
  const meta = BAND_LABEL[cov.band];
  const percent = Math.round(cov.coverage_pct);
  return (
    <span
      title={`${percent}% слов в тексте тебе уже знакомы`}
      aria-label={`${percent} процентов слов уже знакомы. ${meta.text}`}
      className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${meta.style}`}
    >
      <span>{percent}%</span>
      <span>· {meta.text}</span>
    </span>
  );
}
