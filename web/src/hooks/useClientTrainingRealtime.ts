import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isSessionEditLockChangedEvent } from '@/api/sessionEditLockEvent';
import { isTrainingProgressUpdatedEvent } from '@/api/trainingProgressEvent';
import { useSignalR } from '@/hooks/useSignalR';

/** Reloads the open plan's locks and results when the client trains, and after a reconnect. */
export function useClientTrainingRealtime(planId: string) {
  const queryClient = useQueryClient();
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['training-plan-editor', planId] });
  }, [queryClient, planId]);

  useSignalR(
    {
      // Its client id is a user id, which the route does not hold, so any progress reloads this one plan.
      trainingprogressupdated: (payload) => {
        if (isTrainingProgressUpdatedEvent(payload)) {
          refresh();
        }
      },
      sessioneditlockchanged: (payload) => {
        if (isSessionEditLockChangedEvent(payload) && payload.planId.toLowerCase() === planId.toLowerCase()) {
          refresh();
        }
      },
    },
    refresh,
  );
}
