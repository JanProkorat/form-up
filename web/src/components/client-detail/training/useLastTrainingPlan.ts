import { useQueries } from '@tanstack/react-query';
import type { ClientPlanItem } from '@/api/generated';
import { planLastPlanWalk, resolveLastPlan, type LastPlanCandidate } from '@/components/client-detail/plan-tab/lastPlan';
import {
  parseCalendarDate,
  selectOpenPlansOfType,
  selectPastPlansOfType,
  todayCalendarDate,
} from '@/components/client-detail/plan-tab/planView';
import { pastPlanEnd } from '@/components/client-detail/training/pastPlanModel';
import { trainingPlanDetailQuery } from '@/components/client-detail/training/trainingPlanView';

/**
 * The client's last training plan and the day it ended, the one answer the header and the Training tab share. Idle
 * (no plan, no requests) while the list loads, an Active or Draft plan exists, or nothing has ended yet.
 */
export function useLastTrainingPlan(clientId: string, plans: ClientPlanItem[] | undefined, enabled = true) {
  const idle = !enabled || !clientId || selectOpenPlansOfType(plans, 'Training').length > 0;
  const past = idle ? [] : selectPastPlansOfType(plans, 'Training');
  const { chain, fallback } = planLastPlanWalk(past, todayCalendarDate());

  // A Completed plan is decided by the list; an Archived one only by its detail.
  const archived = [...new Set([...chain, fallback])].filter((plan) => plan?.status === 'Archived');
  const queries = useQueries({ queries: archived.map((plan) => trainingPlanDetailQuery(plan?.planId ?? '')) });

  function candidate(plan: ClientPlanItem): LastPlanCandidate {
    const start = parseCalendarDate(plan.periodStart);
    const query = queries[archived.indexOf(plan)];
    if (!query) {
      return { plan, start, end: parseCalendarDate(plan.periodEnd), state: 'ready' };
    }
    if (query.data) {
      return { plan, start, end: pastPlanEnd(query.data, plan.status), state: 'ready' };
    }
    return { plan, start, state: query.isError ? 'failed' : 'pending' };
  }

  const result = resolveLastPlan(chain.map(candidate), fallback && candidate(fallback));
  const chosen = result.plan && queries[archived.indexOf(result.plan)];
  return {
    ...result,
    // Set for an Archived last plan. Show this state rather than observing the query again: a new observer refetches,
    // which turns the walk pending, which would remove the observer and start over.
    detail: chosen && { plan: chosen.data, isPending: chosen.isPending, isError: chosen.isError },
    retry: () => queries.filter((query) => query.isError).forEach((query) => void query.refetch()),
  };
}
