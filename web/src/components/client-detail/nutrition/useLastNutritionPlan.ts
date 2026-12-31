import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { ClientPlanItem } from '@/api/generated';
import { getPlan } from '@/api/plans';
import type { NutritionPlanDetail } from '@/api/plan-types';
import { planLastPlanWalk, resolveLastPlan, type LastPlanCandidate } from '@/components/client-detail/plan-tab/lastPlan';
import { capCompletedEnds, nutritionPlanEnd } from '@/components/client-detail/nutrition/nutritionPlanResults';
import {
  nutritionPlans,
  parseCalendarDate,
  selectOpenPlans,
  selectPastPlans,
  todayCalendarDate,
} from '@/components/client-detail/nutrition/nutritionPlanView';

export function nutritionPlanDetailQuery(planId: string) {
  return { queryKey: ['nutrition-plan-detail', planId], queryFn: () => getPlan(planId), enabled: Boolean(planId) };
}

/**
 * The client's last nutrition plan and the day it ended, the one answer the header and the Nutrition tab share. Idle
 * (no plan, no requests) while the list loads, an Active or Draft plan exists, or nothing has ended yet.
 */
export function useLastNutritionPlan(clientId: string, plans: ClientPlanItem[] | undefined, enabled = true) {
  const queryClient = useQueryClient();
  const idle = !enabled || !clientId || selectOpenPlans(plans).length > 0;
  const rows = capCompletedEnds(nutritionPlans(plans));
  const past = idle ? [] : selectPastPlans(rows);
  const { chain, fallback } = planLastPlanWalk(past, todayCalendarDate());

  // A Completed plan is decided by the list; an Archived one only by its detail.
  const archived = [...new Set([...chain, fallback])].filter((plan) => plan?.status === 'Archived');
  const queries = useQueries({ queries: archived.map((plan) => nutritionPlanDetailQuery(plan?.planId ?? '')) });

  function candidate(plan: ClientPlanItem): LastPlanCandidate {
    const start = parseCalendarDate(plan.periodStart);
    const query = queries[archived.indexOf(plan)];
    if (!query) {
      return { plan, start, end: parseCalendarDate(plan.periodEnd), state: 'ready' };
    }
    if (query.data) {
      return { plan, start, end: nutritionPlanEnd(query.data, plan.status), state: 'ready' };
    }
    return { plan, start, state: query.isError ? 'failed' : 'pending' };
  }

  const result = resolveLastPlan(chain.map(candidate), fallback && candidate(fallback));
  const chosen = result.plan && queries[archived.indexOf(result.plan)];

  // The list has no end for an Archived plan: take it from a detail already loaded, without observing one here.
  const timelinePlans = rows.map((plan) => {
    if (plan.status !== 'Archived') {
      return plan;
    }
    const detail =
      queries[archived.indexOf(plan)]?.data ??
      queryClient.getQueryData<NutritionPlanDetail>(nutritionPlanDetailQuery(plan.planId ?? '').queryKey);
    const end = detail && nutritionPlanEnd(detail, plan.status);
    return end ? { ...plan, periodEnd: end.toISOString() } : plan;
  });

  return {
    ...result,
    /** The client's nutrition plans with each ended plan's last day as its `periodEnd`. */
    timelinePlans,
    // Set for an Archived last plan. Show this state rather than observing the query again: a new observer refetches,
    // which turns the walk pending, which would remove the observer and start over.
    detail: chosen && { plan: chosen.data, isPending: chosen.isPending, isError: chosen.isError },
    retry: () => queries.filter((query) => query.isError).forEach((query) => void query.refetch()),
  };
}
