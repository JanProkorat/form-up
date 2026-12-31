import { describe, expect, it } from 'vitest';
import type { ClientPlanItem } from '@/api/generated';
import { SessionResultStatus, WeekStatus } from '@/api/generated';
import { pastPlanEnd, planResults, sessionsDonePercent } from '@/components/client-detail/training/pastPlanModel';
import { buildProgress } from '@/components/client-detail/training/progressModel';
import { selectCurrentTrainingPlan } from '@/components/client-detail/training/trainingPlanView';
import { activePlan } from '@/test/clientTraining';

const TODAY = new Date(Date.UTC(2026, 10, 19));
const item = (planId: string, status: string, periodStart?: string): ClientPlanItem => ({
  planId,
  planType: 'Training',
  status,
  periodStart,
});
const pick = (...plans: ClientPlanItem[]) => selectCurrentTrainingPlan(plans, TODAY)?.planId;

describe('selectCurrentTrainingPlan', () => {
  it('prefers the latest started active plan, then the earliest upcoming, then undated, then a draft', () => {
    const older = item('older', 'Active', '2026-09-07');
    const running = item('running', 'Active', '2026-11-02');
    const soon = item('soon', 'Active', '2026-11-23');
    const later = item('later', 'Active', '2027-01-04');
    const undated = item('undated', 'Active');
    const draft = item('draft', 'Draft', '2026-11-02');

    expect(pick(later, soon, older, running, draft)).toBe('running');
    expect(pick(undated, later, soon, draft)).toBe('soon');
    expect(pick(draft, undated)).toBe('undated');
    expect(pick(draft)).toBe('draft');
    expect(pick({ ...draft, planType: 'Nutrition' })).toBeUndefined();
  });
});

describe('pastPlanEnd', () => {
  const end = (dateCompleted: string, startDate?: string) =>
    pastPlanEnd({ startDate, weeks: [{}, {}], dateCompleted }, 'Completed')?.toISOString().slice(0, 10);

  it('is the earlier of the planned end and the completion day', () => {
    expect(end('2026-12-22T10:00:00Z', '2026-11-23')).toBe('2026-12-06');
    expect(end('2026-11-27T10:00:00Z', '2026-11-23')).toBe('2026-11-27');
    expect(end('2026-12-22T10:00:00Z')).toBe('2026-12-22');
  });
});

describe('sessionsDonePercent', () => {
  const day = (dayOfWeek: number) => ({ dayOfWeek, sessions: [{ sessionId: `s${dayOfWeek}` }] });
  const plan = (extra: object) => ({
    startDate: '2026-09-07',
    weeks: [{ weekNumber: 1, status: WeekStatus.Published, days: [day(1), day(5)] }],
    sessionExecutions: [{ sessionId: 's1', status: SessionResultStatus.Done }],
    ...extra,
  });

  it('counts only the sessions up to the day an archived plan stopped', () => {
    expect(sessionsDonePercent(plan({ dateUpdated: '2026-09-08T10:00:00Z' }), 'Archived')).toBe(100);
    expect(sessionsDonePercent(plan({ dateUpdated: '2026-12-01T10:00:00Z' }), 'Archived')).toBe(50);
  });

  it('has nothing to say without a start date or without sessions', () => {
    expect(sessionsDonePercent(plan({ startDate: undefined }), 'Completed')).toBeUndefined();
    expect(sessionsDonePercent(plan({ weeks: [] }), 'Completed')).toBeUndefined();
  });
});

describe('planResults', () => {
  const day = (dayOfWeek: number, sessionId: string) => ({ dayOfWeek, sessions: [{ sessionId }] });
  const week = (weekNumber: number, status = WeekStatus.Published) => ({
    weekNumber,
    status,
    days: [day(1, `${weekNumber}a`), day(5, `${weekNumber}b`)],
  });
  const plan = (extra: object = {}) => ({
    startDate: '2026-09-07',
    weeks: [week(1), week(2, WeekStatus.Draft), week(3), week(4)],
    sessionExecutions: ['1a', '1b', '3a'].map((sessionId) => ({ sessionId, status: SessionResultStatus.Done })),
    ...extra,
  });

  it('counts each week up to an early end and keeps the percentage of past plans', () => {
    const early = plan({ dateCompleted: '2026-09-22T10:00:00Z' });

    const results = planResults(early, 'Completed');

    expect(results?.weeks).toEqual([
      { weekNumber: 1, done: 2, planned: 2 },
      { weekNumber: 2, done: 0, planned: 0 },
      { weekNumber: 3, done: 1, planned: 1 },
    ]);
    expect([results?.done, results?.planned]).toEqual([3, 3]);
    expect(results?.percent).toBe(sessionsDonePercent(early, 'Completed'));
  });

  it('has nothing to show for a plan that ended before it started', () => {
    expect(planResults(plan({ dateCompleted: '2026-09-01T10:00:00Z' }), 'Completed')).toBeUndefined();
  });
});

describe('buildProgress', () => {
  it('covers every run week of a finished plan when asked for all of them', () => {
    const progress = buildProgress(activePlan(), new Date(Date.UTC(2026, 11, 27)), Number.POSITIVE_INFINITY);
    expect(progress?.weeks.map((w) => w.weekNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('has no change to show with a single logged week', () => {
    const all = activePlan().sessionExecutions ?? [];
    const progress = buildProgress(activePlan({ sessionExecutions: all.slice(0, 1) }), TODAY);
    expect(progress?.delta).toBeUndefined();
    expect(progress?.weeks.map((w) => w.logged)).toEqual([60, undefined, undefined]);
  });

  it('counts the heavier block when a workout repeats an exercise', () => {
    const plan = activePlan();
    const workout = plan.weeks![0]!.days![0]!.sessions![0]!.workouts![0]!;
    workout.exercises = [...workout.exercises!, { ...workout.exercises![0]!, exerciseId: 'w1-i2', order: 2 }];
    const [first, ...rest] = plan.sessionExecutions!;
    const lighter = { setNumber: 1, actualReps: 5, actualWeightKg: 40, plannedWeightKg: 40 };
    plan.sessionExecutions = [
      {
        ...first,
        completedSetsByExerciseInstance: { ...first!.completedSetsByExerciseInstance, 'w1-i2': [1] },
        loggedSetsByExerciseInstance: { ...first!.loggedSetsByExerciseInstance, 'w1-i2': [lighter] },
      },
      ...rest,
    ];
    expect(buildProgress(plan, TODAY)?.weeks[0]?.logged).toBe(60);
  });
});
