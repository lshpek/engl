import { Play, Sparkles } from "lucide-react";
import type { CourseRecommendation, CourseVideo } from "../../shared/types/courses";
import { focusMeta } from "./courseMeta";
import { VideoThumb } from "./VideoThumb";

interface PlanHeroCardProps {
  recommendation: CourseRecommendation;
  alternatives: CourseRecommendation[];
  onOpenVideo: (video: CourseVideo) => void;
  onOpenVideosTab: () => void;
}

export function PlanHeroCard({
  recommendation,
  alternatives,
  onOpenVideo,
  onOpenVideosTab,
}: PlanHeroCardProps) {
  const { video, reason } = recommendation;
  const meta = focusMeta(video.focus);

  return (
    <section className="overflow-hidden rounded-[26px] border border-white/[0.07] bg-[#0C1612] shadow-[0_28px_70px_-40px_rgba(0,0,0,0.95)]">
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <div className="flex items-center gap-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-brand-soft">
          <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>Видео по вашей теме</span>
        </div>
        <button
          type="button"
          onClick={onOpenVideosTab}
          className="tap-press text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
        >
          Вся библиотека →
        </button>
      </div>

      <button
        type="button"
        onClick={() => onOpenVideo(video)}
        aria-label={`Смотреть видео: ${video.title}`}
        className="tap-press group relative mt-3 block w-full text-left"
      >
        <VideoThumb video={video} className="aspect-[16/9] w-full" eager />
        <span
          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-lg backdrop-blur-md ${meta.chip}`}
        >
          {meta.label}
        </span>
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C1612] via-transparent to-transparent" />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full border border-white/30 bg-black/35 text-white shadow-2xl backdrop-blur-md transition duration-300 group-active:scale-95">
            <Play className="ml-1 h-6 w-6" fill="currentColor" strokeWidth={1.5} />
          </span>
        </span>
      </button>

      <div className="px-4 pb-4">
        <h3 className="font-display text-[25px] leading-[1.1] tracking-[-0.01em] text-ink-primary">
          {video.title}
        </h3>
        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
          {video.channel} · {video.duration} · {video.accent}
        </p>
        <p className="mt-2.5 text-[11px] font-medium text-brand-soft">{reason}</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">{video.description}</p>

        <button
          type="button"
          onClick={() => onOpenVideo(video)}
          className="btn-primary touch-manipulation mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-control text-sm font-semibold"
        >
          <Play className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
          Смотреть в приложении
        </button>
        <p className="mt-2 text-center text-[10px] text-ink-tertiary">
          Онлайн-просмотр · видео не скачивается в приложение
        </p>

        {alternatives.length > 0 && (
          <div className="mt-3 space-y-1 border-t border-white/[0.06] pt-3">
            {alternatives.map((item) => (
              <button
                key={item.video.id}
                type="button"
                onClick={() => onOpenVideo(item.video)}
                className="tap-press flex w-full items-center gap-2.5 rounded-control px-1 py-2 text-left hover:bg-white/[0.03]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-brand-soft">
                  <Play className="ml-0.5 h-3 w-3" fill="currentColor" strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-ink-primary">
                    {item.video.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-ink-tertiary">
                    {item.reason} · {item.video.duration}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
