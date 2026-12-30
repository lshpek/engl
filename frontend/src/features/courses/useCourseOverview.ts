import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../../shared/api/client";
import type { CourseOverview, MarkWatchedResponse } from "../../shared/types/courses";

interface CourseOverviewState {
  overview: CourseOverview | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  reload: (silent?: boolean) => Promise<void>;
  markWatched: (videoId: string) => Promise<void>;
}

export function useCourseOverview(): CourseOverviewState {
  const [overview, setOverview] = useState<CourseOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const reload = useCallback(async (silent = false): Promise<void> => {
    const seq = ++requestSeq.current;
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await apiGet<CourseOverview>("/api/v1/courses/overview");
      if (seq !== requestSeq.current) return;
      setOverview(data);
      setError(null);
    } catch (err: unknown) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : "Не удалось загрузить курсы");
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void reload();
    return () => {
      requestSeq.current += 1;
    };
  }, [reload]);

  const markWatched = useCallback(
    async (videoId: string): Promise<void> => {
      await apiPost<undefined, MarkWatchedResponse>(
        `/api/v1/courses/videos/${encodeURIComponent(videoId)}/watched`,
      );
      await reload(true);
    },
    [reload],
  );

  return { overview, loading, refreshing, error, reload, markWatched };
}
