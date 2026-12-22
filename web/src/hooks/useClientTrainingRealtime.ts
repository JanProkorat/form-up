import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isTrainingProgressUpdatedEvent } from '@/api/trainingProgressEvent';
import { useSignalR } from '@/hooks/useSignalR';

/**
 * Keeps the Training tab live: refetches the open plans, the plan list and the dashboard when this client logs
 * progress, and after a reconnect. `clientUserId` is the id the event carries (ApplicationUser.Id).
 */
export function useClientTrainingRealtime(clientId: string, clientUserId: string | undefined, openPlanIds: string[]) {
  const queryClient = useQueryClient();

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['client-dashboard', clientId] });
    void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
    for (const planId of openPlanIds) {
      void queryClient.invalidateQueries({ queryKey: ['training-plan-detail', planId] });
    }
  }, [queryClient, clientId, openPlanIds]);

  useSignalR(
    {
      trainingprogressupdated: (payload) => {
        if (
          isTrainingProgressUpdatedEvent(payload) &&
          payload.clientId.toLowerCase() === clientUserId?.toLowerCase()
        ) {
          refresh();
        }
      },
    },
    refresh,
  );
}
