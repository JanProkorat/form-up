import { useQuery } from '@tanstack/react-query';

import { trainingPlanKey } from '@/api/queryKeys';
import { fetchFullTrainingPlan } from '@/api/training';

/** One training plan with its published weeks; a missing plan is a 404, so it is not retried. Idle without an id. */
export function useFullTrainingPlan(planId: string | undefined) {
  return useQuery({
    queryKey: trainingPlanKey(planId ?? ''),
    queryFn: ({ signal }) => fetchFullTrainingPlan(planId ?? '', signal),
    enabled: Boolean(planId),
    retry: false,
  });
}
