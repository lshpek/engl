import { useMemo, useState } from "react";
import { CircleCheck, Play, Sparkles } from "lucide-react";
import type {
  CourseFocus,
  CourseLevel,
  CourseRecommendation,
  CourseVideo,
} from "../../shared/types/courses";
import { FOCUS_ORDER, focusMeta, plural } from "./courseMeta";
import { VideoThumb } from "./VideoThumb";

interface VideoGalleryProps {
  videos: CourseVideo[];
  recommendations: CourseRecommendation[];
  currentLevel: CourseLevel;
  onOpenVideo: (video: CourseVideo) => void;
}

type FocusFilter = "all" | CourseFocus;

export function VideoGallery({
  videos,
  recommendations,
  currentLevel,
  onOpenVideo,
}: VideoGalleryProps) {
  const [focus, setFocus] = useState<FocusFilter>("all");
  const [levelFilter, setLevelFilter] = useState<CourseLevel | "all">(
    currentLevel === "C1" ? "B2" : currentLevel
  );
  const [visible, setVisible] = useState(8);
  const myLevel: CourseLevel = currentLevel === "C1" ? "B2" : currentLevel;

  const sorted = useMemo(() => {
    const recRank = new Map(recommendations.map((item, index) => [item.video.id, index]));
    return videos
      .filter((video) => focus === "all" || video.focus === focus)
      .filter((video) => levelFilter === "all" || video.levels.includes(levelFilter))
      .slice()
      .sort((a, b) => {
        const aRank = recRank.get(a.id);
        const bRank = recRank.get(b.id);
        if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
        if (aRank !== undefined) return -1;
        if (bRank !== undefined) return 1;
        return 0;
      });
  }, [videos, recommendations, focus, levelFilter]);

  const shown = sorted.slice(0, visible);

  const chooseFocus = (next: FocusFilter): void => {
    setFocus(next);
    setVisible(8);
  };

  const levelCounts = useMemo(
    () =>
      videos.reduce<Record<string, number>>((acc, video) => {
        for (const level of video.levels) acc[level] = (acc[level] ?? 0) + 1;
        return acc;
      }, {}),
    [videos]
  );
  const levelOptions: Array<{ id: CourseLevel | "all"; label: string }> = [
    { id: "all", label: "Все" },
    { id: "A1", label: "A1" },
    { id: "A2", label: "A2" },
    { id: "B1", label: "B1" },
    { id: "B2", label: "B2" },
  ];

  return (
    <div className="panel-in space-y-6">
      <header className="space-y-1.5">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
          Онлайн · без загрузки
        </p>
        <h2 className="font-display text-[29px] leading-none tracking-[-0.01em] text-ink-primary">
          Видеотека
        </h2>
        <p className="text-[11px] leading-relaxed text-ink-secondary">
          Видео открывается в окне приложения. Нужен интернет — файлы не скачиваются и не занимают
          память.
        </p>
      </header>

      {recommendations.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 px-1 font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-brand-soft">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>Подобрано сейчас</span>
          </div>
          <div className="space-y-2">
            {recommendations.map((item) => (
              <button
                key={item.video.id}
                type="button"
                onClick={() => onOpenVideo(item.video)}
                className="tap-press surface-active flex w-full items-start gap-3 rounded-[20px] p-2.5 text-left"
              >
                <span className="relative shrink-0">
                  <VideoThumb
                    video={item.video}
                    className="h-[72px] w-[112px] rounded-[14px]"
                  />
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur-sm">
                      <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" strokeWidth={1.5} />
                    </span>
                  </span>
                </span>
                <span className="min-w-0 flex-1 py-0.5">
                  <span className="block text-[10px] font-medium text-brand-soft">{item.reason}</span>
                  <span className="mt-1 line-clamp-2 block text-[12.5px] font-semibold leading-snug text-ink-primary">
                    {item.video.title}
                  </span>
                  <span className="mt-1 block truncate text-[10px] text-ink-tertiary">
                    {item.video.channel}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-2 px-1">
          <div>
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
              Библиотека
            </p>
            <h2 className="mt-1.5 font-display text-[26px] leading-none tracking-[-0.01em] text-ink-primary">
              Все видео
            </h2>
            <p className="mt-1.5 text-[11px] text-ink-secondary">
              {sorted.length} {plural(sorted.length, "ролик", "ролика", "роликов")} по фильтру
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-white/10 px-2.5 py-1 font-mono text-[9px] text-ink-tertiary">
            {videos.length} видео
          </span>
        </div>

        <div className="surface-l1 grid grid-cols-5 gap-1 rounded-[18px] p-1">
          {levelOptions.map((option) => {
            const active = levelFilter === option.id;
            const count = option.id === "all" ? videos.length : (levelCounts[option.id] ?? 0);
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setLevelFilter(option.id);
                  setVisible(8);
                }}
                className={`tap-press flex flex-col items-center justify-center rounded-[13px] py-1.5 text-[11px] font-semibold ${
                  active ? "app-tab-active" : "text-ink-secondary"
                }`}
              >
                <span>{option.label}</span>
                <span className="mt-0.5 font-mono text-[8px] font-normal opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
        <p className="px-1 text-[10px] leading-relaxed text-ink-tertiary">
          Мой уровень — {myLevel}. Выбери другой, чтобы посмотреть путь A1 → B2.
        </p>

        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5">
          <button
            type="button"
            onClick={() => chooseFocus("all")}
            className={`tap-press shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${
              focus === "all"
                ? "bg-ink-primary text-[#07120D]"
                : "surface-l1 text-ink-secondary"
            }`}
          >
            Все темы
          </button>
          {FOCUS_ORDER.map((item) => {
            const meta = focusMeta(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => chooseFocus(item)}
                className={`tap-press shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${
                  focus === item
                    ? "bg-ink-primary text-[#07120D]"
                    : "surface-l1 text-ink-secondary"
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        {shown.length > 0 ? (
          <div className="space-y-2">
            {shown.map((video) => {
              const meta = focusMeta(video.focus);
              return (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => onOpenVideo(video)}
                  className="tap-press surface-l1 flex w-full items-start gap-3 rounded-[20px] p-2.5 text-left hover:border-[#86C7AE]/20"
                >
                  <VideoThumb
                    video={video}
                    className="h-[64px] w-[100px] shrink-0 rounded-[13px]"
                  />
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${meta.chip}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-mono text-[9px] text-ink-tertiary">
                        {video.levels.join(" · ")}
                      </span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[12.5px] font-semibold leading-snug text-ink-primary">
                      {video.title}
                    </span>
                    <span className="mt-1 block truncate text-[10px] text-ink-tertiary">
                      {video.channel}
                    </span>
                  </span>
                  {video.watched ? (
                    <CircleCheck
                      className="mt-1 h-4 w-4 shrink-0 text-brand-success"
                      strokeWidth={2}
                      aria-label="Просмотрено"
                    />
                  ) : (
                    <Play
                      className="mt-1 h-4 w-4 shrink-0 text-ink-tertiary"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="surface-l1 rounded-[20px] p-4 text-center text-xs leading-relaxed text-ink-secondary">
            Для этого фильтра пока нет роликов. Выбери другой уровень или тему.
          </div>
        )}

        {visible < sorted.length && (
          <button
            type="button"
            onClick={() => setVisible((value) => value + 12)}
            className="btn-secondary touch-manipulation flex h-11 w-full items-center justify-center rounded-control text-xs font-medium"
          >
            Показать ещё · осталось {sorted.length - visible}
          </button>
        )}
      </section>
    </div>
  );
}
