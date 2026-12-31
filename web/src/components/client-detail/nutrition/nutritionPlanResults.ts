/** When an ended nutrition plan stopped, and how it went. */
import type { ClientPlanItem } from '@/api/generated';
import type { NutritionPlanDetail } from '@/api/plan-types';
import type { PlanResults } from '@/components/client-detail/plan-tab/LastPlanResultsCard';
import { countDayMeals, mealLogStates } from '@/components/client-detail/nutrition/mealLogState';
import { addDays, parseCalendarDate } from '@/components/client-detail/nutrition/nutritionPlanView';
import { isoDate } from '@/components/client-detail/nutrition/thisWeek';

const DAYS_PER_WEEK = 7;

/** The earlier of the planned last day and `stopped`; whichever is known when the other is not. */
function endOfPlan(start: Date | undefined, weekCount: number, stopped: Date | undefined): Date | undefined {
  if (!start || weekCount <= 0) {
    return stopped;
  }
  const planned = addDays(start, weekCount * DAYS_PER_WEEK - 1);
  return stopped && stopped < planned ? stopped : planned;
}

/** The list rows with each Completed plan's end capped at its planned last day. */
export function capCompletedEnds(plans: ClientPlanItem[]): ClientPlanItem[] {
  return plans.map((plan) => {
    if (plan.status !== 'Completed') {
      return plan;
    }
    const end = endOfPlan(parseCalendarDate(plan.periodStart), plan.weekCount ?? 0, parseCalendarDate(plan.periodEnd));
    return end ? { ...plan, periodEnd: end.toISOString() } : plan;
  });
}

/** An ended plan's last day from its detail; an Archived plan never completed stopped at its last change. */
export function nutritionPlanEnd(plan: NutritionPlanDetail, status: string | undefined): Date | undefined {
  const stopped =
    parseCalendarDate(plan.dateCompleted) ??
    (status === 'Archived' ? parseCalendarDate(plan.dateUpdated) : undefined);
  return endOfPlan(parseCalendarDate(plan.startDate), plan.weeks.length, stopped);
}

/** Meals of the published weeks up to `end`, per week and in total; undefined with nothing to count. */
export function lastPlanResults(
  plan: NutritionPlanDetail,
  start: Date | undefined,
  end: Date | undefined,
): PlanResults | undefined {
  if (!start || !end) {
    return undefined;
  }
  const logStates = mealLogStates(plan);
  let shareSum = 0;
  const weeks = [...plan.weeks]
    .sort((a, b) => a.weekNumber - b.weekNumber)
    .flatMap((week) => {
      const weekStart = addDays(start, (week.weekNumber - 1) * DAYS_PER_WEEK);
      if (weekStart > end) {
        return [];
      }
      const totals = { weekNumber: week.weekNumber, done: 0, partly: 0, planned: 0 };
      for (const day of week.status === 'Published' ? week.days : []) {
        const date = addDays(weekStart, day.dayOfWeek - 1);
        if (date > end) {
          continue;
        }
        const counted = countDayMeals(day.meals, isoDate(date), logStates);
        totals.planned += day.meals.length;
        totals.done += counted.eaten.length;
        totals.partly += counted.partly.length;
        shareSum += counted.share;
      }
      return [totals];
    });
  const sum = (key: 'done' | 'partly' | 'planned') => weeks.reduce((total, week) => total + week[key], 0);
  const planned = sum('planned');
  if (planned === 0) {
    return undefined;
  }
  return { done: sum('done'), partly: sum('partly'), planned, percent: Math.round((shareSum / planned) * 100), weeks };
}
