import { useCallback, useState } from "react";
import { Check, CirclePlay, Compass, LibraryBig, Lightbulb, Route, X } from "lucide-react";
import { apiRequest, isQueuedResponse } from "../../shared/api/client";
import type { CourseLevel, CourseVideo } from "../../shared/types/courses";
import { PlacementTestSheet } from "../placement/PlacementTestSheet";
import { CourseStackTab } from "./CourseStackTab";
import { MethodTab } from "./MethodTab";
import { PlanTab } from "./PlanTab";
import { StageSheet } from "./StageSheet";
import { useCourseOverview } from "./useCourseOverview";
import { VideoGallery } from "./VideoGallery";
import { VideoPlayerSheet } from "./VideoPlayerSheet";
import "./courses.css";

type CoursesTab = "plan" | "videos" | "courses" | "method";

const TABS: Array<{ id: CoursesTab; label: string; icon: typeof Route }> = [
  { id: "plan", label: "Путь", icon: Route },
  { id: "videos", label: "Видео", icon: CirclePlay },
  { id: "courses", label: "Курсы", icon: LibraryBig },
  { id: "method", label: "Метод", icon: Lightbulb },
];

interface CoursesScreenProps {
  onProgressChanged: () => void;
}

export function CoursesScreen({ onProgressChanged }: CoursesScreenProps) {
  const { overview, loading, error, reload, markWatched } = useCourseOverview();
  const [tab, setTab] = useState<CoursesTab>("plan");
  const [activeVideo, setActiveVideo] = useState<CourseVideo | null>(null);
  const [stageLevel, setStageLevel] = useState<CourseLevel | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [placementOpen, setPlacementOpen] = useState(false);

  const handleApplyLevel = useCallback(
    async (level: CourseLevel): Promise<boolean> => {
      try {
        const response = await apiRequest<{ cefr_level: CourseLevel }>("/api/v1/settings", {
          method: "PATCH",
          body: { cefr_level: level },
          skipOfflineQueue: true,
        });
        if (isQueuedResponse(response)) return false;
        await reload(true);
        onProgressChanged();
        setStageLevel(null);
        setTab("plan");
        setNotice(`Уровень изменён на ${level}. Открыта первая тема этой ступени.`);
        return true;
      } catch {
        return false;
      }
    },
    [onProgressChanged, reload],
  );

  const handleMarkWatched = useCallback(
    async (videoId: string): Promise<void> => {
      await markWatched(videoId);
      setActiveVideo(null);
      setNotice("Отмечено. В подборке уже появилось следующее видео.");
    },
    [markWatched],
  );

  if (!overview) {
    if (error) {
      return (
        <div className="panel-in space-y-4 pt-4">
          <header>
            <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-ink-tertiary">
              Учебный компас
            </p>
            <h1 className="mt-1.5 font-display text-[36px] leading-none text-ink-primary">Курсы</h1>
          </header>
          <div className="surface-l1 space-y-3 rounded-[24px] p-5 text-center">
            <p className="text-sm text-ink-primary">Не удалось загрузить маршрут</p>
            <p className="text-[11px] leading-relaxed text-ink-secondary">{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="btn-secondary h-11 rounded-control px-4 text-xs font-medium"
            >
              Попробовать снова
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-4 pt-4" aria-busy="true" aria-label="Загружаем курсы">
        <div className="h-3 w-24 animate-pulse rounded-full bg-white/[0.06]" />
        <div className="h-9 w-40 animate-pulse rounded-full bg-white/[0.06]" />
        <div className="h-[300px] animate-pulse rounded-[26px] bg-white/[0.045]" />
        <div className="h-11 animate-pulse rounded-[18px] bg-white/[0.045]" />
        <div className="h-64 animate-pulse rounded-[26px] bg-white/[0.045]" />
        <span className="sr-only">{loading ? "Загружаем…" : ""}</span>
      </div>
    );
  }

  const stage = stageLevel
    ? overview.stages.find((item) => item.level === stageLevel) ?? null
    : null;
  const reachedTarget =
    overview.current_level === overview.target_level || overview.current_level === "C1";

  return (
    <div className="space-y-5 pb-2 pt-1">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-ink-tertiary">
            Учебный компас
          </p>
          <h1 className="mt-1.5 font-display text-[36px] leading-none tracking-[-0.02em] text-ink-primary">
            Курсы
          </h1>
        </div>
        <div className="mt-1 flex items-center gap-1.5 rounded-full border border-white/10 bg-surface-l1 px-3 py-2 font-mono text-[10px]">
          {reachedTarget ? (
            <>
              <Check className="h-3 w-3 text-brand-soft" strokeWidth={2.2} />
              <span className="text-[#F2C879]">{overview.current_level}</span>
              <span className="text-ink-tertiary">·</span>
              <span className="text-ink-secondary">цель</span>
            </>
          ) : (
            <>
              <span className="text-brand-soft">{overview.current_level}</span>
              <span className="text-ink-tertiary">→</span>
              <span className="text-[#F2C879]">{overview.target_level}</span>
            </>
          )}
        </div>
      </header>

      <div className="-mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] leading-relaxed text-ink-secondary">
          Бесплатные курсы, видео и методики — под ваш уровень.
        </p>
        <button
          type="button"
          onClick={() => setPlacementOpen(true)}
          className="btn-secondary tap-press inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[10px] font-medium text-brand-soft"
        >
          <Compass className="h-3 w-3" strokeWidth={1.8} />
          <span>Тест уровня</span>
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Разделы курсов"
        className="surface-l1 flex gap-1 rounded-[18px] p-1"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`tap-press flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[14px] text-[11px] font-medium ${
                active
                  ? "bg-gradient-to-b from-[#1B4334] to-[#11291F] text-[#EDFFF7] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_18px_-10px_rgba(0,0,0,0.8)] ring-1 ring-inset ring-[#86C7AE]/20"
                  : "text-ink-tertiary"
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[18px] border border-[#86C7AE]/20 bg-[#142B22]/60 p-3 text-[11px] leading-snug text-brand-soft"
        >
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
          <span className="flex-1">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Скрыть уведомление"
            className="tap-press -m-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-tertiary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-[18px] border border-[#C6A76E]/20 bg-[#C6A76E]/10 p-3 text-[11px] text-brand-warn">
          Не удалось обновить данные. Показан последний загруженный маршрут.
        </div>
      )}

      {tab === "plan" && (
        <PlanTab
          overview={overview}
          onOpenVideo={setActiveVideo}
          onOpenStage={setStageLevel}
          onOpenVideosTab={() => setTab("videos")}
        />
      )}
      {tab === "videos" && (
        <VideoGallery
          videos={overview.videos}
          recommendations={overview.recommendations}
          currentLevel={overview.current_level}
          onOpenVideo={setActiveVideo}
        />
      )}
      {tab === "courses" && <CourseStackTab overview={overview} />}
      {tab === "method" && <MethodTab overview={overview} />}

      {activeVideo && (
        <VideoPlayerSheet
          video={activeVideo}
          onClose={() => setActiveVideo(null)}
          onMarkWatched={handleMarkWatched}
        />
      )}
      {stage && (
        <StageSheet
          stage={stage}
          onClose={() => setStageLevel(null)}
          onApplyLevel={handleApplyLevel}
        />
      )}
      {placementOpen && (
        <PlacementTestSheet
          onClose={() => setPlacementOpen(false)}
          onApplied={(lvl) => {
            setPlacementOpen(false);
            void reload(true);
            onProgressChanged();
            setNotice(`Диагностика завершена: установлен уровень ${lvl}.`);
          }}
        />
      )}
    </div>
  );
}
