import { useMutation, useQueryClient } from '@tanstack/react-query';

import { TRAINING_KEY } from '@/api/queryKeys';
import type { UpdateWorkoutRequest } from '@/api/generated';
import { abandonWorkout, completeWorkout, goLive, saveWorkoutLog, startWorkout } from '@/api/training';

/**
 * The writes of a live workout. They are online-only: with no connection a call fails at once instead of
 * waiting, so the screen can say so.
 */
export function useWorkoutLogActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: TRAINING_KEY });

  const start = useMutation({
    networkMode: 'always',
    mutationFn: (target: { planId: string; sessionId: string }) => startWorkout(target.planId, target.sessionId),
  });
  const live = useMutation({
    networkMode: 'always',
    mutationFn: (logId: string) => goLive(logId),
    onSettled: () => void refresh(),
  });
  const save = useMutation({
    networkMode: 'always',
    mutationFn: (input: { logId: string; request: UpdateWorkoutRequest }) => saveWorkoutLog(input.logId, input.request),
  });
  const complete = useMutation({
    networkMode: 'always',
    mutationFn: (logId: string) => completeWorkout(logId),
    onSettled: () => void refresh(),
  });
  const abandon = useMutation({
    networkMode: 'always',
    mutationFn: (logId: string) => abandonWorkout(logId),
    onSettled: () => void refresh(),
  });

  return { start, live, save, complete, abandon };
}
