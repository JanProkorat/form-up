import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { copyNutritionPlan } from '@/api/plans';
import { showApiError, showSuccess } from '@/lib/api-errors';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';

interface Options {
  /** 403 CLIENT_OVER_PLAN_LIMIT: called instead of the error toast, to open the paywall. */
  onOverPlanLimit?: () => void;
  /** Whether a refused copy refetches the client's plans. */
  refreshOnError?: boolean;
}

/** Copies a nutrition plan to `clientId` as a new Draft, then opens it in the editor. Mutate with the source plan id. */
export function useCopyNutritionPlan(clientId: string, { onOverPlanLimit, refreshOnError = true }: Options = {}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (planId: string) => copyNutritionPlan(planId, { clientId }),
    onSuccess: async (response) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] }),
        queryClient.invalidateQueries({ queryKey: ['client-dashboard', clientId] }),
      ]);
      showSuccess('clientDetail.nutrition.past.duplicateSuccess');
      if (response.planId) {
        navigate(`/clients/${clientId}/nutrition/plans/${response.planId}`);
      }
    },
    onError: (error) => {
      if (onOverPlanLimit && isClientOverPlanLimit(error)) {
        onOverPlanLimit();
        return;
      }
      showApiError(error, 'clientDetail.nutrition.past.duplicateError');
      if (refreshOnError) {
        void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
      }
    },
  });
}
