import { useEffect, useState } from "react";
import { Check, ExternalLink, ListChecks, Play, WifiOff, X } from "lucide-react";
import type { CourseVideo } from "../../shared/types/courses";
import { ModalPortal } from "../../shared/ui/ModalPortal";
import { focusMeta } from "./courseMeta";

interface VideoPlayerSheetProps {
  video: CourseVideo;
  onClose: () => void;
  onMarkWatched: (videoId: string) => Promise<void>;
}

export function VideoPlayerSheet({ video, onClose, onMarkWatched }: VideoPlayerSheetProps) {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = focusMeta(video.focus);

  useEffect(() => {
    const update = (): void => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const markWatched = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onMarkWatched(video.id);
    } catch {
      setError("Не удалось сохранить отметку. Проверьте соединение и попробуйте ещё раз.");
      setBusy(false);
    }
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Видео: ${video.title}`}
        onClick={onClose}
        className="fade-in fixed inset-0 z-[80] flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center"
      >
      <div
        onClick={(event) => event.stopPropagation()}
        className="sheet-up surface-l1 flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-[26px]"
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/15 sm:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-2">
          <span className="font-mono text-[9px] font-medium uppercase tracking-[0.2em] text-ink-tertiary">
            Онлайн-плеер
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть видео"
            className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
          <div className="relative aspect-video w-full overflow-hidden bg-black">
            {online ? (
              <iframe
                src={video.embed_url}
                title={video.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="absolute inset-0 h-full w-full border-0"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#14211C] to-[#080D0B] px-6 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-l2 text-ink-secondary">
                  <WifiOff className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <div className="font-display text-[20px] text-ink-primary">Нужен интернет</div>
                <p className="max-w-[250px] text-[11px] leading-relaxed text-ink-secondary">
                  Видео открывается онлайн и не сохраняется в приложении. Подключитесь к сети —
                  плеер появится здесь.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-5 p-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-brand-soft">
                <span>{meta.label}</span>
                <span className="text-ink-tertiary">·</span>
                <span className="text-ink-tertiary">{video.provider_name}</span>
              </div>
              <h2 className="pt-0.5 font-display text-[26px] leading-[1.08] tracking-[-0.01em] text-ink-primary">
                {video.title}
              </h2>
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-tertiary">
                {video.channel} · {video.duration} · {video.accent}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {video.levels.map((level) => (
                  <span
                    key={level}
                    className="rounded-full bg-surface-l2 px-2 py-0.5 text-[10px] font-medium text-ink-secondary"
                  >
                    {level}
                  </span>
                ))}
                {video.watched && (
                  <span className="flex items-center gap-1 rounded-full bg-[#146B4E]/24 px-2 py-0.5 text-[10px] font-medium text-brand-success">
                    <Check className="h-3 w-3" strokeWidth={2.25} />
                    Просмотрено
                  </span>
                )}
              </div>
            </div>

            <p className="text-[13px] leading-relaxed text-ink-secondary">{video.description}</p>

            <div className="relative overflow-hidden rounded-[20px] border border-[#F2C879]/15 bg-[#F2C879]/[0.045] p-4">
              <div className="flex items-center gap-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-[#F2C879]">
                <ListChecks className="h-3.5 w-3.5" strokeWidth={1.9} />
                <span>Задание после просмотра</span>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-primary">{video.task}</p>
            </div>

            {!online && (
              <p className="rounded-[18px] border border-[#C6A76E]/25 bg-[#C6A76E]/10 p-3 text-[11px] leading-relaxed text-brand-warn">
                Видео недоступно без сети. Оно не скачивается в приложение — включите интернет,
                чтобы открыть плеер.
              </p>
            )}

            <div className="grid gap-2">
              <button
                type="button"
                disabled={busy || video.watched}
                onClick={() => void markWatched()}
                className="btn-primary touch-manipulation flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold disabled:opacity-60"
              >
                {video.watched ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2.25} />
                    Просмотрено
                  </>
                ) : busy ? (
                  "Сохраняем…"
                ) : (
                  <>
                    <Play className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
                    Отметить просмотренным
                  </>
                )}
              </button>
              <a
                href={video.watch_url}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary touch-manipulation flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-medium"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                Открыть на YouTube
              </a>
            </div>

            {error && <p className="text-center text-[11px] text-brand-danger">{error}</p>}

            <p className="text-center text-[10px] leading-relaxed text-ink-tertiary">
              Потоковое видео · не сохраняется в приложении · нужен интернет
            </p>
          </div>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
