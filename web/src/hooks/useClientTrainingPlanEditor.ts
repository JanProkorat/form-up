import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { GetTrainingPlanResponse } from '@/api/generated';
import { buildPlanUpdateRequest, docFromPlan, publishedWeeksOf, type ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';

/**
 * Saving and the server-side facts of one loaded plan; the document itself belongs to the editor. A save response
 * updates only what is listed here, so facts it leaves empty stay with the loaded plan.
 */
export function useClientTrainingPlanEditor(plan: GetTrainingPlanResponse, clientId: string) {
  const queryClient = useQueryClient();
  const planId = plan.planId ?? '';
  const [initial] = useState(() => docFromPlan(plan));
  const [version, setVersion] = useState(plan.version ?? 0);
  const [published, setPublished] = useState(() => publishedWeeksOf(plan));
  const [savedStartDate, setSavedStartDate] = useState(initial.startDate);
  const [bodyParts, setBodyParts] = useState(plan.exerciseBodyParts);

  const mutation = useMutation({
    mutationFn: (doc: ClientPlanDoc) => apiClient.updateTrainingPlanEndpoint(planId, buildPlanUpdateRequest(doc, version)),
    onSuccess: () => {
      // The answer carries no locks or results, so the editor's plan is reloaded rather than written from it.
      for (const queryKey of [['client-plans', clientId], ['client-dashboard', clientId], ['training-plan-detail', planId], ['training-plan-editor', planId]]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  async function save(doc: ClientPlanDoc): Promise<ClientPlanDoc> {
    const saved = await mutation.mutateAsync(doc);
    const next = docFromPlan(saved);
    setVersion(saved.version ?? version + 1);
    setPublished(publishedWeeksOf(saved));
    setSavedStartDate(next.startDate);
    setBodyParts(saved.exerciseBodyParts);
    return next;
  }

  return { initial, published, savedStartDate, bodyParts, save, saving: mutation.isPending };
}
