import { useMutation, useQueryClient } from '@tanstack/react-query';

import { MY_REQUESTS_KEY, classifySendRequestError, sendClientRequest } from '@/api/clientRequests';
import { CONVERSATIONS_QUERY_KEY } from '@/api/conversations';
import { coachProfileQueryKey } from '@/api/professionals';
import { PROFILE_QUERY_KEY } from '@/api/profile';

/** Sends a request to one coach, then refreshes whatever the outcome made stale. */
export function useSendClientRequest(professionalPublicId: string) {
  const queryClient = useQueryClient();
  const refreshCoach = () =>
    queryClient.invalidateQueries({ queryKey: coachProfileQueryKey(professionalPublicId) });

  return useMutation({
    mutationFn: (input: { message: string; shareHistory: boolean; packagePublicId?: string }) =>
      sendClientRequest({ professionalPublicId, ...input }),
    onSuccess: () => {
      // Today's request hero reads the client's own requests; the new conversation is not pushed either.
      void queryClient.invalidateQueries({ queryKey: MY_REQUESTS_KEY });
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_QUERY_KEY });
      return refreshCoach();
    },
    onError: (error) => {
      switch (classifySendRequestError(error)) {
        case 'alreadyLinked':
          void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
          void refreshCoach();
          break;
        case 'notAccepting':
        case 'alreadyPending':
        case 'notFound':
        case 'packageUnavailable':
          void refreshCoach();
          break;
      }
    },
  });
}
