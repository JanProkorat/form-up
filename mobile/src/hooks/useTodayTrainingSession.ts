import { useQuery } from '@tanstack/react-query';

import { TRAINING_TODAY_KEY } from '@/api/queryKeys';
import { fetchTodaySession } from '@/api/training';

/** Today's planned training sessions; a client without a plan gets a 404, so it is not retried. */
export function useTodayTrainingSession() {
  return useQuery({
    queryKey: TRAINING_TODAY_KEY,
    queryFn: ({ signal }) => fetchTodaySession(signal),
    retry: false,
  });
}
