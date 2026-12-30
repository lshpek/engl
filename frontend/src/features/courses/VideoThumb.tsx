import type { CourseVideo } from "../../shared/types/courses";
import { focusMeta } from "./courseMeta";

interface VideoThumbProps {
  video: CourseVideo;
  className?: string;
  eager?: boolean;
}

export function VideoThumb({ video, className = "", eager = false }: VideoThumbProps) {
  const meta = focusMeta(video.focus);
  const Icon = meta.icon;

  return (
    <span
      className={`relative block overflow-hidden bg-gradient-to-br ${meta.tile} ${className}`}
    >
      <Icon
        className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 opacity-60"
        strokeWidth={1.3}
        aria-hidden="true"
      />
      <img
        src={`https://i.ytimg.com/vi/${video.youtube_id}/hqdefault.jpg`}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-[0.88]"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-black/20" />
      <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[9px] font-medium leading-none tabular-nums text-white">
        {video.duration}
      </span>
    </span>
  );
}
