import type { GetTrainingPlanResponse } from '@/api/generated';
import { addDays, parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import {
  executionsBySession,
  planWeeks,
  sessionDate,
  weekSessions,
} from '@/components/client-detail/training/trainingPlanView';

/**
 * The last day a finished plan ran: the day it was completed, or for an archived plan the earlier of its planned end
 * and its last change.
 */
export function pastPlanEnd(plan: GetTrainingPlanResponse, status: string | undefined): Date | undefined {
  const completed = parseCalendarDate(plan.dateCompleted);
  if (completed) {
    return completed;
  }
  const start = parseCalendarDate(plan.startDate);
  const weekCount = plan.weeks?.length ?? 0;
  if (!start || weekCount === 0) {
    return undefined;
  }
  const planned = addDays(start, weekCount * 7 - 1);
  const changed = status === 'Archived' ? parseCalendarDate(plan.dateUpdated) : undefined;
  return changed && changed < planned ? changed : planned;
}

/** Share of the published sessions up to the plan's end that the client finished; undefined with nothing to count. */
export function sessionsDonePercent(plan: GetTrainingPlanResponse, status: string | undefined): number | undefined {
  const start = parseCalendarDate(plan.startDate);
  const end = pastPlanEnd(plan, status);
  if (!start || !end) {
    return undefined;
  }
  const due = planWeeks(plan)
    .filter((week) => week.status === 'Published')
    .flatMap(weekSessions)
    .filter((planned) => sessionDate(start, planned) <= end);
  if (due.length === 0) {
    return undefined;
  }
  const entries = executionsBySession(plan);
  const done = due.filter(({ session }) => entries.get(session.sessionId ?? '')?.status === 'Done').length;
  return Math.round((done / due.length) * 100);
}
