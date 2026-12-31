/** Which of a client's ended plans is the last one. Plan-type neutral: callers resolve each candidate's end. */
import type { ClientPlanItem } from '@/api/generated';
import { parseCalendarDate } from '@/components/client-detail/plan-tab/planView';

/** Candidates whose end needs a detail request, at most. */
const MAX_DETAIL_CANDIDATES = 5;

export interface LastPlanCandidate {
  plan: ClientPlanItem;
  start?: Date;
  /** The last day the plan ran, once resolved. */
  end?: Date;
  state: 'ready' | 'pending' | 'failed';
}

export interface LastPlan {
  /** `error`: the plan is known but its end could not be loaded. */
  status: 'pending' | 'ready' | 'error';
  plan?: ClientPlanItem;
  end?: Date;
}

/**
 * The plans to try, newest start first: up to five Archived ones and then the first Completed one that ran, which the
 * list alone decides. `fallback` is used when none of them qualifies.
 */
export function planLastPlanWalk(pastPlans: ClientPlanItem[], today: Date) {
  const started = pastPlans
    .flatMap((plan) => {
      const start = parseCalendarDate(plan.periodStart);
      return start && start <= today ? [{ plan, start }] : [];
    })
    .sort((a, b) => b.start.getTime() - a.start.getTime());

  const chain: ClientPlanItem[] = [];
  for (const { plan, start } of started) {
    if (plan.status === 'Completed') {
      const end = parseCalendarDate(plan.periodEnd);
      if (end && end >= start) {
        chain.push(plan);
        break;
      }
    } else if (chain.length < MAX_DETAIL_CANDIDATES) {
      chain.push(plan);
    }
  }
  return { chain, fallback: started[0]?.plan ?? pastPlans[0] };
}

const answer = ({ plan, end, state }: LastPlanCandidate): LastPlan =>
  state === 'ready' ? { status: 'ready', plan, end } : state === 'failed' ? { status: 'error', plan } : { status: 'pending' };

/** The first candidate, in order, that ran (ended on or after its start); a pending or failed one stops the walk. */
export function resolveLastPlan(chain: LastPlanCandidate[], fallback: LastPlanCandidate | undefined): LastPlan {
  for (const candidate of chain) {
    const { start, end, state } = candidate;
    if (state !== 'ready' || (start && end && end >= start)) {
      return answer(candidate);
    }
  }
  return fallback ? answer(fallback) : { status: 'ready' };
}
