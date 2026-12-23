import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { GetTrainingPlanResponse } from '@/api/generated';
import { buildPlanUpdateRequest, docFromPlan, publishedWeeksOf, type ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';

/**
 * Saving, plan actions and the server-side facts of one loaded plan; the document itself belongs to the editor. An
 * answer updates only what is listed here, so facts it leaves empty stay with the loaded plan.
 */
export function useClientTrainingPlanEditor(plan: GetTrainingPlanResponse, clientId: string) {
  const queryClient = useQueryClient();
  const planId = plan.planId ?? '';
  const [initial] = useState(() => docFromPlan(plan));
  // A ref, so an action right after a save sends the version that save returned.
  const version = useRef(plan.version ?? 0);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const [published, setPublished] = useState(() => publishedWeeksOf(plan));
  const [savedStartDate, setSavedStartDate] = useState(initial.startDate);
  const [bodyParts, setBodyParts] = useState(plan.exerciseBodyParts);

  const invalidate = (...keys: string[][]) => {
    for (const queryKey of keys) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
  const elsewhere = [['client-plans', clientId], ['client-dashboard', clientId], ['training-plan-detail', planId]];
  /** The answers carry no locks or results, so the editor's plan is reloaded rather than written from one. */
  const reload = () => invalidate(...elsewhere, ['training-plan-editor', planId]);

  function adopt(answer: GetTrainingPlanResponse) {
    version.current = answer.version ?? version.current + 1;
    showPublished(answer);
  }

  function showPublished(answer: GetTrainingPlanResponse) {
    setPublished(publishedWeeksOf(answer));
    reload();
  }

  /**
   * Publishing and unpublishing are not version-checked and raise the version by one. A different step means someone
   * else saved in between: the old version is kept, so the next save cannot overwrite theirs. Returns false then.
   */
  function adoptUnchecked(answer: GetTrainingPlanResponse): boolean {
    const ownStepOnly = answer.version === version.current + 1;
    if (ownStepOnly) {
      version.current += 1;
    }
    showPublished(answer);
    return ownStepOnly;
  }

  /**
   * Runs the requests that depend on the version one at a time, each after the previous answer is adopted. Overlapping
   * ones would send or compare a version already outdated by our own request and report a false conflict.
   */
  function inTurn<T>(request: () => Promise<T>): Promise<T> {
    const result = pending.current.then(request);
    pending.current = result.catch(() => undefined);
    return result;
  }

  const mutation = useMutation({
    mutationFn: (doc: ClientPlanDoc) =>
      inTurn(async () => {
        const saved = await apiClient.updateTrainingPlanEndpoint(planId, buildPlanUpdateRequest(doc, version.current));
        adopt(saved);
        return saved;
      }),
  });

  async function save(doc: ClientPlanDoc): Promise<ClientPlanDoc> {
    const saved = await mutation.mutateAsync(doc);
    const next = docFromPlan(saved);
    setSavedStartDate(next.startDate);
    setBodyParts(saved.exerciseBodyParts);
    return next;
  }

  const actions = {
    publish: (weekNumber: number) => inTurn(async () => adoptUnchecked(await apiClient.publishTrainingWeekEndpoint(planId, weekNumber))),
    unpublish: (weekNumber: number) => inTurn(async () => adoptUnchecked(await apiClient.unpublishTrainingWeekEndpoint(planId, weekNumber))),
    complete: () => inTurn(() => apiClient.completeTrainingPlanEndpoint(planId, { version: version.current })),
    remove: () => apiClient.deleteTrainingPlanEndpoint(planId),
    /** Fetches the plan again after a refused action. */
    reload,
    /** For a plan that was finished or deleted and left behind: its own query must not refetch a deleted plan. */
    forget: () => {
      queryClient.removeQueries({ queryKey: ['training-plan-editor', planId] });
      invalidate(...elsewhere);
    },
  };

  return { initial, published, savedStartDate, bodyParts, save, saving: mutation.isPending, actions };
}

export type TrainingPlanActions = ReturnType<typeof useClientTrainingPlanEditor>['actions'];
