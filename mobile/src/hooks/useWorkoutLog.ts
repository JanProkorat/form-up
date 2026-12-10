import { useQuery } from '@tanstack/react-query';

import { workoutLogKey } from '@/api/queryKeys';
import { fetchWorkoutLog } from '@/api/training';

/**
 * One workout log, draft or finished; an unknown or foreign log is a 404, so it is not retried.
 * `fresh` refetches on mount even when a cached copy exists, for a screen that must not start from stale sets.
 */
export function useWorkoutLog(logId: string | undefined, options?: { fresh?: boolean }) {
  return useQuery({
    queryKey: workoutLogKey(logId ?? ''),
    queryFn: ({ signal }) => fetchWorkoutLog(logId ?? '', signal),
    enabled: Boolean(logId),
    retry: false,
    refetchOnMount: options?.fresh ? 'always' : true,
  });
}
