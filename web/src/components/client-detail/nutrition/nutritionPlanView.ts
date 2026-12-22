/** Nutrition's view of the shared plan-tab helpers. */
import type { ClientPlanItem } from '@/api/generated';
import type { NutritionPlanDetail } from '@/api/plan-types';
import {
  plansOfType,
  selectOpenPlansOfType,
  selectPastPlansOfType,
  type PlanDetailState as BasePlanDetailState,
  type PlanStatus,
} from '@/components/client-detail/plan-tab/planView';

export {
  addDays,
  buildTimelineBars,
  buildTimelineModel,
  buildWeekStrip,
  currentWeekNumber,
  diffDays,
  formatDateRange,
  formatMonth,
  formatShortDate,
  formatTimelineRange,
  nextMondayIso,
  parseCalendarDate,
  spanPercent,
  todayCalendarDate,
  type TimelineBar,
  type TimelineItem,
  type TimelineModel,
  type WeekSegmentState,
  type WeekStripModel,
} from '@/components/client-detail/plan-tab/planView';

export type NutritionPlanStatus = PlanStatus;

/** Loaded state of one plan's detail fetch, as the cards consume it. */
export type PlanDetailState = BasePlanDetailState<NutritionPlanDetail>;

export function nutritionPlans(plans: ClientPlanItem[] | undefined): ClientPlanItem[] {
  return plansOfType(plans, 'Nutrition');
}

/** The Active nutrition plan, else the newest Draft (the list is newest first). */
export function selectCurrentPlan(plans: ClientPlanItem[] | undefined): ClientPlanItem | undefined {
  const nutrition = nutritionPlans(plans);
  return nutrition.find((p) => p.status === 'Active') ?? nutrition.find((p) => p.status === 'Draft');
}

export function selectPastPlans(plans: ClientPlanItem[] | undefined): ClientPlanItem[] {
  return selectPastPlansOfType(plans, 'Nutrition');
}

/** Active and Draft plans, the ones whose end date needs the plan detail. */
export function selectOpenPlans(plans: ClientPlanItem[] | undefined): ClientPlanItem[] {
  return selectOpenPlansOfType(plans, 'Nutrition');
}
