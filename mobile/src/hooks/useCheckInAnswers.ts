import { useQuery } from '@tanstack/react-query';

import { checkInAnswersQueryKey, fetchCheckInAnswers } from '@/api/checkIns';
import { getErrorStatus } from '@/api/errors';
import { useAuthStore } from '@/stores/auth';

/** The answers of one submitted check-in; pass `enabled: false` for an id that failed validation. */
export function useCheckInAnswers(responseId: string, enabled: boolean) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return useQuery({
    queryKey: checkInAnswersQueryKey(responseId),
    queryFn: ({ signal }) => fetchCheckInAnswers(responseId, signal),
    enabled: enabled && isAuthenticated,
    retry: (count, error) => getErrorStatus(error) !== 404 && count < 1,
  });
}
