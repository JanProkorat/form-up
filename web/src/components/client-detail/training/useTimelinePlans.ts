import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { ClientPlanItem } from '@/api/generated';
import { pastPlanEnd } from '@/components/client-detail/training/pastPlanModel';
import { trainingPlanDetailQuery } from '@/components/client-detail/training/trainingPlanView';

/**
 * The plans as the timeline should draw them. The list's end of a finished plan is the day it was completed, which may
 * be long after its last week; only the plan's detail knows the weeks.
 */
export function useTimelinePlans(plans: ClientPlanItem[]): ClientPlanItem[] {
  const finished = useMemo(() => plans.filter((plan) => plan.periodEnd), [plans]);
  const details = useQueries({ queries: finished.map((plan) => trainingPlanDetailQuery(plan.planId ?? '')) });
  return plans.map((plan) => {
    const detail = details[finished.indexOf(plan)]?.data;
    const end = detail && pastPlanEnd(detail, plan.status);
    return end ? { ...plan, periodEnd: end.toISOString() } : plan;
  });
}
