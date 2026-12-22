import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { getErrorCode, showApiError } from '@/lib/api-errors';
import { useToastStore } from '@/stores/toast';

/** Marks a partly done session finished for the client; the plan is reloaded whatever the server answers. */
export function useFinishClientSession(planId: string, sessionId: string, clientName: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.finishSessionEndpoint(planId, sessionId),
    onError: (error) => {
      if (getErrorCode(error) === 'session_locked') {
        useToastStore.getState().addToast(t('clientTrainingEditor.results.training', { name: clientName }), 'error');
        return;
      }
      showApiError(error, 'clientTrainingEditor.results.finishFailed');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['training-plan-editor', planId] }),
  });
}
