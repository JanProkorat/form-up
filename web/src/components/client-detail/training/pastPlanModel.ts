import type { GetTrainingPlanResponse } from '@/api/generated';
import type { PlanResults } from '@/components/client-detail/plan-tab/LastPlanResultsCard';
import { addDays, parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import {
  executionsBySession,
  planWeeks,
  sessionDate,
  weekSessions,
} from '@/components/client-detail/training/trainingPlanView';

/**
 * The last day a finished plan ran: the earlier of its planned end and the day it was completed (for an archived plan
 * without one, its last change).
 */
export function pastPlanEnd(plan: GetTrainingPlanResponse, status: string | undefined): Date | undefined {
  const completed = parseCalendarDate(plan.dateCompleted);
  const start = parseCalendarDate(plan.startDate);
  const weekCount = plan.weeks?.length ?? 0;
  if (!start || weekCount === 0) {
    return completed;
  }
  const planned = addDays(start, weekCount * 7 - 1);
  const stopped = completed ?? (status === 'Archived' ? parseCalendarDate(plan.dateUpdated) : undefined);
  return stopped && stopped < planned ? stopped : planned;
}

/** The published sessions due up to the plan's end, each with whether the client finished it. */
function dueSessions(plan: GetTrainingPlanResponse, status: string | undefined) {
  const start = parseCalendarDate(plan.startDate);
  const end = pastPlanEnd(plan, status);
  if (!start || !end) {
    return [];
  }
  const entries = executionsBySession(plan);
  return planWeeks(plan)
    .filter((week) => week.status === 'Published')
    .flatMap(weekSessions)
    .filter((planned) => sessionDate(start, planned) <= end)
    .map(({ weekNumber, session }) => ({ weekNumber, done: entries.get(session.sessionId ?? '')?.status === 'Done' }));
}

const percentOf = (sessions: { done: boolean }[]) =>
  Math.round((sessions.filter((session) => session.done).length / sessions.length) * 100);

/** Share of the published sessions up to the plan's end that the client finished; undefined with nothing to count. */
export function sessionsDonePercent(plan: GetTrainingPlanResponse, status: string | undefined): number | undefined {
  const due = dueSessions(plan, status);
  return due.length === 0 ? undefined : percentOf(due);
}

/** Done of planned per week the plan ran, and in total; undefined with nothing to count. */
export function planResults(plan: GetTrainingPlanResponse, status: string | undefined): PlanResults | undefined {
  const due = dueSessions(plan, status);
  const start = parseCalendarDate(plan.startDate);
  const end = pastPlanEnd(plan, status);
  if (due.length === 0 || !start || !end) {
    return undefined;
  }
  const weeks = planWeeks(plan)
    .filter((week) => addDays(start, (week.weekNumber - 1) * 7) <= end)
    .map(({ weekNumber }) => {
      const sessions = due.filter((session) => session.weekNumber === weekNumber);
      return { weekNumber, done: sessions.filter((session) => session.done).length, planned: sessions.length };
    });
  return { done: due.filter((session) => session.done).length, planned: due.length, percent: percentOf(due), weeks };
}
