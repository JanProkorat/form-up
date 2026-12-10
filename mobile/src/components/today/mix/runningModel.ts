import type { TFunction } from 'i18next';

import type { GetFullTrainingPlanResponse, GetTodayLogResponse, GetTodaySessionResponse, GetWeekMealLogResponse, GetWeekPlanResponse } from '@/api/generated';
import { findMealLog, isMealEaten, isMealPartlyEaten } from '@/api/nutrition';
import type { NutritionMeal } from '@/api/nutrition';
import { dayMeals, findLoggedMeal, formatShortDate } from '@/components/nutrition/plan/model';
import { currentWeekDays } from '@/components/nutrition/tab/model';
import { findSession, fromSessionDto, fromTrainingSession, isSessionDone, weekSessions, weekStrip } from '@/components/training/model';
import type { PlannedSession, StripCell } from '@/components/training/model';
import type { StepState } from '@/components/ui';

import type { AreaBlock } from '../todayBlocks';
import { planRunsUntil } from '../todayBlocks';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;

/** Today's sessions, preferring the plan's copy (it carries the duration and the done state). */
export function todaysSessions(
  today: GetTodaySessionResponse,
  plan: GetFullTrainingPlanResponse | undefined,
): PlannedSession[] {
  return (today.sessions ?? []).map((session) => {
    const fromPlan = findSession(plan, session.sessionId ?? '');
    return fromPlan
      ? fromSessionDto(fromPlan)
      : fromTrainingSession(session, today.lockStateBySession?.[session.sessionId ?? ''], false);
  });
}

/** The session the client should do next: the first one not done. */
export const nowSessionIndex = (sessions: readonly PlannedSession[]): number =>
  sessions.findIndex((session) => !session.done);

export type MealState = { meal: NutritionMeal; state: StepState };

/** One entry per planned meal of today: done, partly eaten or still to eat. */
export function mealStates(meals: readonly NutritionMeal[], log: GetTodayLogResponse | undefined): MealState[] {
  return meals.map((meal) => {
    const entry = findMealLog(log, meal.mealId);
    const eaten = isMealEaten(entry);
    return { meal, state: eaten ? 'done' : isMealPartlyEaten(entry, eaten) ? 'part' : 'todo' };
  });
}

/** What an area asks of one day of the week. */
type AreaDay = 'none' | 'open' | 'done';

const trainingDays = (plan: GetFullTrainingPlanResponse | undefined): AreaDay[] => {
  const week = (plan?.weeks ?? []).find((entry) => entry.weekNumber === plan?.currentWeek);
  const sessions = weekSessions(week);
  return Array.from({ length: WEEK_DAYS }, (_, index) => {
    const ofDay = sessions.filter((session) => session.dayOfWeek === index + 1);
    if (ofDay.length === 0) return 'none';
    return ofDay.every(isSessionDone) ? 'done' : 'open';
  });
};

type NutritionDaysInput = {
  week: GetWeekPlanResponse;
  weekStart: string;
  today: string;
  todayLog: GetTodayLogResponse | undefined;
  weekLog: GetWeekMealLogResponse | undefined;
};

/** A nutrition day is done when every planned meal of it is eaten in the log. */
const nutritionDays = ({ week, weekStart, today, todayLog, weekLog }: NutritionDaysInput): AreaDay[] =>
  currentWeekDays(weekStart, week.days).map(({ date, day }) => {
    const meals = dayMeals(day);
    if (meals.length === 0) return 'none';
    if (date > today) return 'open';
    const eaten = (meal: NutritionMeal): boolean =>
      date === today && todayLog
        ? isMealEaten(findMealLog(todayLog, meal.mealId))
        : findLoggedMeal(weekLog, date, meal.mealId)?.eaten === true;
    return meals.every(eaten) ? 'done' : 'open';
  });

type StripInput = {
  weekday: number;
  /** Set when the training plan runs. */
  training?: GetFullTrainingPlanResponse | undefined;
  trainingRuns: boolean;
  nutrition?: NutritionDaysInput | undefined;
};

/**
 * The week strip: a day is done once every running area that has work on it is done. With only training
 * running it is the Training tab's own strip.
 */
export function runningStrip({ weekday, training, trainingRuns, nutrition }: StripInput): StripCell[] {
  const trainingWeek = (training?.weeks ?? []).find((entry) => entry.weekNumber === training?.currentWeek);
  if (trainingRuns && !nutrition) return weekStrip(trainingWeek, weekday);

  const areas: AreaDay[][] = [];
  if (trainingRuns) areas.push(trainingDays(training));
  if (nutrition) areas.push(nutritionDays(nutrition));

  return Array.from({ length: WEEK_DAYS }, (_, index): StripCell => {
    const asked = areas.map((days) => days[index] ?? 'none').filter((entry) => entry !== 'none');
    if (asked.length > 0 && asked.every((entry) => entry === 'done')) return 'done';
    return index + 1 === weekday ? 'now' : 'idle';
  });
}

/** The first session of the day after today, from this week or (on Sunday) the next published week. */
export function tomorrowSession(
  plan: GetFullTrainingPlanResponse | undefined,
  weekday: number,
): string | undefined {
  if (!plan) return undefined;
  const target = weekday === WEEK_DAYS ? 1 : weekday + 1;
  const weekNumber = weekday === WEEK_DAYS ? (plan.currentWeek ?? 0) + 1 : plan.currentWeek;
  const week = (plan.weeks ?? []).find((entry) => entry.weekNumber === weekNumber);
  const session = weekSessions(week).find((entry) => entry.dayOfWeek === target);
  return session?.name ? session.name : undefined;
}

export type PlanNotice =
  | { kind: 'lastWeek'; current: number; total: number }
  | { kind: 'ending'; runsUntil: string; weeksLeft: number };

const parseDay = (day: string): number => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, date ?? 1).getTime();
};

/** Whole weeks between `today` and a later day, at least one. */
export const weeksUntil = (today: string, later: string): number =>
  Math.max(Math.ceil((parseDay(later) - parseDay(today)) / DAY_MS / WEEK_DAYS), 1);

/** The small caps line a plan notice puts on its card. */
export const noticeLabel = (t: TFunction, language: string, notice: PlanNotice): string =>
  notice.kind === 'lastWeek'
    ? t('todayMix.running.lastWeek')
    : t('todayMix.running.planEnds', { date: formatShortDate(language, notice.runsUntil) });

/** The weeks figure a plan notice shows instead of the exercise count. */
export const noticeFigure = (t: TFunction, notice: PlanNotice): { value: string; unit: string } =>
  notice.kind === 'lastWeek'
    ? { value: `${notice.current}/${notice.total}`, unit: t('todayMix.running.weeks', { count: notice.total }) }
    : { value: String(notice.weeksLeft), unit: t('todayMix.running.weeksLeft', { count: notice.weeksLeft }) };

/** The "plan ends" / "last week" line of a running area, or undefined while it runs on as usual. */
export function planNotice(block: AreaBlock | undefined, today: string): PlanNotice | undefined {
  if (!block || block.state.kind !== 'running') return undefined;
  const runsUntil = planRunsUntil(block, today);
  if (runsUntil) return { kind: 'ending', runsUntil, weeksLeft: weeksUntil(today, runsUntil) };
  const { plan, next } = block.state;
  if (next && plan.currentWeek !== undefined && plan.totalWeeks !== undefined) {
    return { kind: 'lastWeek', current: plan.currentWeek, total: plan.totalWeeks };
  }
  return undefined;
}
