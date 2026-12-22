import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { copyTrainingPlan } from '@/api/training-plans';
import { showApiError, showSuccess } from '@/lib/api-errors';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';

/** Query key prefix of the source-client plan lists in the copy dialog. */
export const TRAINING_COPY_SOURCE_KEY = ['training-plans', 'copy-source'] as const;

interface Options {
  /** 403 CLIENT_OVER_PLAN_LIMIT: called instead of the error toast, to open the paywall. */
  onOverPlanLimit?: () => void;
}

/** Copies a training plan to `clientId` as a new Draft, then opens it in the editor. Mutate with the source plan id. */
export function useCopyTrainingPlan(clientId: string, { onOverPlanLimit }: Options = {}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (planId: string) => copyTrainingPlan(planId, { clientId }),
    onSuccess: async (response) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] }),
        queryClient.invalidateQueries({ queryKey: ['client-dashboard', clientId] }),
      ]);
      showSuccess('clientDetail.training.copy.success');
      if (response.planId) {
        navigate(`/clients/${clientId}/training/${response.planId}`);
      }
    },
    onError: (error) => {
      if (onOverPlanLimit && isClientOverPlanLimit(error)) {
        onOverPlanLimit();
        return;
      }
      showApiError(error, 'clientDetail.training.copy.error');
      // The source plan or the client's own plans may have changed under the coach.
      void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
      void queryClient.invalidateQueries({ queryKey: TRAINING_COPY_SOURCE_KEY });
    },
  });
}
