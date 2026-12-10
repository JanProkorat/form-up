import { useQuery } from '@tanstack/react-query';

import { WORKOUT_LOGS_KEY } from '@/api/queryKeys';
import { fetchWorkoutLogs } from '@/api/training';

/** The client's workout history, newest first (first page only). `enabled` keeps it idle until History is opened. */
export function useWorkoutLogs(enabled = true) {
  return useQuery({
    queryKey: WORKOUT_LOGS_KEY,
    queryFn: ({ signal }) => fetchWorkoutLogs(1, signal),
    enabled,
    retry: false,
  });
}
