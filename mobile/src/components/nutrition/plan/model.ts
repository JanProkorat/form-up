import type {
  FullPlanWeek,
  GetFullPlanResponse,
  GetWeekMealLogResponse,
  GlobalNutritionSettings,
  PlanDay,
} from '@/api/generated';
import type { NutritionMeal } from '@/api/nutrition';
import { isPlanId } from '@/api/plans';
import type { MealStatus } from '@/components/nutrition/meals/MealStatusIcon';
import { addMacros, EMPTY_MACROS, foodMacros, recipeMacros } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import { mealMacros } from '@/components/nutrition/meals/model';

export { mealMacros };

const DAY_MS = 24 * 60 * 60 * 1000;

/** The `yyyy-MM-dd` part of an API date or date-time. */
export const isoDay = (value: string | undefined): string => (value ?? '').slice(0, 10);

const parseDay = (iso: string): number => {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);
};

const formatDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number): string => formatDay(parseDay(iso) + days * DAY_MS);

/** The device's calendar date as `yyyy-MM-dd`; used until the server's client-local today is known. */
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Short day and month of an ISO date in the app language, e.g. "28 Sep". */
export const formatShortDate = (language: string, iso: string): string =>
  new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(parseDay(iso));

/** "28 Sep – 4 Oct". */
export const formatRange = (language: string, startIso: string, endIso: string): string =>
  `${formatShortDate(language, startIso)} – ${formatShortDate(language, endIso)}`;

export const weekdayInitial = (language: string, iso: string): string =>
  new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' }).format(parseDay(iso));

export const weekdayName = (language: string, iso: string): string =>
  new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', timeZone: 'UTC' }).format(parseDay(iso));

export const dayOfMonth = (iso: string): number => Number(iso.slice(8, 10));

export type WeekDay = { date: string; dayOfWeek: number; day: PlanDay | undefined };

/** The seven calendar days of a week, Monday first, each with its plan day when the plan has one. */
export function weekDays(week: FullPlanWeek): WeekDay[] {
  const start = isoDay(week.weekStartDate);
  return Array.from({ length: 7 }, (_, index) => {
    const dayOfWeek = index + 1;
    return {
      date: addDays(start, index),
      dayOfWeek,
      day: (week.days ?? []).find((candidate) => candidate.dayOfWeek === dayOfWeek),
    };
  });
}

/** Meals of a plan day in plan order; only meals that carry an id can be logged. */
export const dayMeals = (day: PlanDay | undefined): NutritionMeal[] =>
  [...(day?.meals ?? [])]
    .filter((meal): meal is NutritionMeal => typeof meal.mealId === 'string')
    .sort((first, second) => (first.order ?? 0) - (second.order ?? 0));

/**
 * What the client is meant to eat on a day: the summed macros of its planned meals, shaped like the plan's targets.
 * Daily progress compares against this, not the coach's plan-level setting, which can differ from the meals.
 */
export const dayPlannedTargets = (meals: NutritionMeal[]): GlobalNutritionSettings => {
  const total = meals.map(mealMacros).reduce(addMacros, EMPTY_MACROS);
  return {
    dailyKcal: total.kcal,
    proteinGrams: total.protein,
    carbsGrams: total.carbs,
    fatGrams: total.fat,
    fiberGrams: total.fiber,
  };
};

export const weekMealCount = (week: FullPlanWeek): number =>
  weekDays(week).reduce((total, { day }) => total + dayMeals(day).length, 0);

export type WeekPhase = 'past' | 'current' | 'future';

export function weekPhase(week: FullPlanWeek, today: string): WeekPhase {
  const start = isoDay(week.weekStartDate);
  const end = isoDay(week.weekEndDate) || addDays(start, 6);
  if (end < today) return 'past';
  if (start > today) return 'future';
  return 'current';
}

/** The plan is over: nothing is left to do, so an unlogged meal counts as missed. */
export const isPlanFinished = (plan: GetFullPlanResponse | undefined): boolean =>
  plan?.status === 'Completed' || plan?.status === 'Archived';

/** Meals of a week that are eaten according to the plan's flat eaten-id set. */
export function eatenInWeek(week: FullPlanWeek, eatenIds: ReadonlySet<string>): number {
  return weekDays(week).reduce(
    (total, { day }) => total + dayMeals(day).filter((meal) => eatenIds.has(meal.mealId)).length,
    0,
  );
}

/** Eaten share of a week's meals by item (a partly eaten meal counts for its ticked items), from the plan's eaten sets. */
export function eatenShareInWeek(
  week: FullPlanWeek,
  eatenIds: ReadonlySet<string>,
  itemIdsByMeal: GetFullPlanResponse['eatenItemIdsByMeal'],
): number {
  return weekDays(week).reduce(
    (total, { day }) =>
      total +
      dayMeals(day).reduce(
        (sum, meal) =>
          sum + mealEatenShare(meal, { eaten: eatenIds.has(meal.mealId), itemIds: itemIdsByMeal?.[meal.mealId] ?? [] }),
        0,
      ),
    0,
  );
}

type LogMeal = NonNullable<NonNullable<GetWeekMealLogResponse['days']>[number]['meals']>[number];

/** The log entry of one meal on one date, when the week log has one. */
export function findLoggedMeal(
  log: GetWeekMealLogResponse | undefined,
  date: string,
  mealId: string,
): LogMeal | undefined {
  const day = (log?.days ?? []).find((entry) => isoDay(entry.date) === date);
  return (day?.meals ?? []).find((entry) => entry.mealId === mealId);
}

export const canAddPhotos = (log: GetWeekMealLogResponse | undefined, date: string): boolean =>
  (log?.days ?? []).find((entry) => isoDay(entry.date) === date)?.canAddPhotos === true;

/** Status of a meal on a date. Without a log nothing can be called eaten or missed, so it stays neutral. */
export function mealStatus(options: {
  eaten: boolean;
  /** Some, but not all, items of the meal are eaten; taken from the log's eaten state. */
  partial?: boolean;
  logAvailable: boolean;
  date: string;
  today: string;
  planFinished: boolean;
}): MealStatus {
  if (options.eaten) return 'eaten';
  if (!options.logAvailable) return 'pending';
  if (options.partial) return 'partial';
  return options.date < options.today || options.planFinished ? 'missed' : 'pending';
}

/** What a meal's log says is eaten: all of it, or only the items listed in `itemIds`. */
export type MealEaten = { eaten: boolean; itemIds: readonly string[] };

/** Macros of only the items in `itemIds`; mirrors the backend's MealItemEatenState.EatenTotals. */
export function eatenItemMacros(meal: NutritionMeal, itemIds: readonly string[]): Macros {
  const ids = new Set(itemIds);
  return [
    ...(meal.foods ?? []).filter((food) => food.itemId && ids.has(food.itemId)).map((food) => foodMacros(food)),
    ...(meal.recipes ?? []).filter((recipe) => recipe.itemId && ids.has(recipe.itemId)).map(recipeMacros),
  ].reduce(addMacros, EMPTY_MACROS);
}

/** Share of a meal that is eaten by item count: 1 when fully eaten, else its eaten items over all items. */
export function mealEatenShare(meal: NutritionMeal, { eaten, itemIds }: MealEaten): number {
  if (eaten) return 1;
  const items = [...(meal.foods ?? []), ...(meal.recipes ?? [])];
  if (items.length === 0) return 0;
  const ids = new Set(itemIds);
  return items.filter((item) => item.itemId && ids.has(item.itemId)).length / items.length;
}

/** Total macros eaten on a day: whole eaten meals plus the ticked items of partly eaten ones. */
export function eatenMacros(meals: NutritionMeal[], eatenOf: (meal: NutritionMeal) => MealEaten): Macros {
  return meals
    .map((meal) => {
      const { eaten, itemIds } = eatenOf(meal);
      if (eaten) return mealMacros(meal);
      return itemIds.length > 0 ? eatenItemMacros(meal, itemIds) : EMPTY_MACROS;
    })
    .reduce(addMacros, EMPTY_MACROS);
}

/** Calendar end of the plan, from its start date and total week count. */
export function planEndDate(startIso: string, totalWeeks: number): string {
  return addDays(startIso, Math.max(totalWeeks, 1) * 7 - 1);
}

/** The `planId` route param: absent (today's plan), a well-formed id, or present but unusable. */
export type PlanIdParam = { kind: 'none' } | { kind: 'valid'; planId: string } | { kind: 'invalid' };

export function parsePlanIdParam(value: string | string[] | undefined): PlanIdParam {
  if (value === undefined) return { kind: 'none' };
  return typeof value === 'string' && isPlanId(value) ? { kind: 'valid', planId: value } : { kind: 'invalid' };
}

/**
 * A plan opened by id that is not running today is browse-only: its week log is not served (only Active plans
 * have one) and nothing can be logged against it.
 */
export const isReadOnlyPlan = (plan: GetFullPlanResponse, openedById: boolean): boolean =>
  openedById && typeof plan.currentWeek !== 'number';
