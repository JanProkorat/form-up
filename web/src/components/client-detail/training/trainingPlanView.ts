/** What the Training tab's cards read from a plan: its detail query, the plan to show, and its weeks and results. */
import type {
  ClientPlanItem,
  GetTrainingPlanResponse,
  SessionExecutionDto,
  TrainingSession,
  TrainingWeek,
} from '@/api/generated';
import { getTrainingPlan } from '@/api/training-plans';
import type { RawTrainingPlanDetail } from '@/api/training-plan-types';
import {
  addDays,
  parseCalendarDate,
  plansOfType,
  todayCalendarDate,
  type PlanDetailState,
} from '@/components/client-detail/plan-tab/planView';

export type TrainingPlanState = PlanDetailState<GetTrainingPlanResponse>;

/** The typed view of the cached payload: the page header reads the same query as the raw type. */
function asTrainingPlan(raw: RawTrainingPlanDetail): GetTrainingPlanResponse {
  return raw as unknown as GetTrainingPlanResponse;
}

export function trainingPlanDetailQuery(planId: string) {
  return {
    queryKey: ['training-plan-detail', planId],
    queryFn: () => getTrainingPlan(planId),
    select: asTrainingPlan,
    refetchOnMount: 'always' as const,
    enabled: planId !== '',
  };
}

/** The client's calendar day, as the server reports it for this plan. */
export function planToday(plan: GetTrainingPlanResponse | undefined): Date {
  return parseCalendarDate(plan?.clientToday) ?? todayCalendarDate();
}

/**
 * The Active plan that started last, else the earliest upcoming Active one, else an undated Active one, else the
 * newest Draft (the list is newest first).
 */
export function selectCurrentTrainingPlan(
  plans: ClientPlanItem[] | undefined,
  today: Date,
): ClientPlanItem | undefined {
  const training = plansOfType(plans, 'Training');
  const active = training.filter((p) => p.status === 'Active');
  const dated = active
    .flatMap((plan) => {
      const start = parseCalendarDate(plan.periodStart);
      return start ? [{ plan, start: start.getTime() }] : [];
    })
    .sort((a, b) => a.start - b.start);
  const started = dated.filter((entry) => entry.start <= today.getTime());
  return started.at(-1)?.plan ?? dated[0]?.plan ?? active[0] ?? training.find((p) => p.status === 'Draft');
}

export function planWeeks(plan: GetTrainingPlanResponse): (TrainingWeek & { weekNumber: number })[] {
  return (plan.weeks ?? [])
    .map((week) => ({ ...week, weekNumber: week.weekNumber ?? 0 }))
    .sort((a, b) => a.weekNumber - b.weekNumber);
}

export interface PlannedSession {
  weekNumber: number;
  /** 1 is Monday. */
  dayOfWeek: number;
  session: TrainingSession;
}

export function weekSessions(week: TrainingWeek): PlannedSession[] {
  return (week.days ?? []).flatMap((day) =>
    (day.sessions ?? []).map((session) => ({
      weekNumber: week.weekNumber ?? 0,
      dayOfWeek: day.dayOfWeek ?? 0,
      session,
    })),
  );
}

export function sessionDate(start: Date, { weekNumber, dayOfWeek }: PlannedSession): Date {
  return addDays(start, (weekNumber - 1) * 7 + dayOfWeek - 1);
}

/** The client's recorded work per session id. */
export function executionsBySession(plan: GetTrainingPlanResponse): Map<string, SessionExecutionDto> {
  return new Map((plan.sessionExecutions ?? []).map((entry) => [entry.sessionId ?? '', entry]));
}
