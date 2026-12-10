import type { PlanDay } from '@/api/generated';
import { findMealLog, isMealEaten, isMealPartlyEaten } from '@/api/nutrition';
import type { NutritionMeal } from '@/api/nutrition';
import { EMPTY_MACROS, macrosOf } from '@/components/nutrition/meal/format';
import type { Macros } from '@/components/nutrition/meal/format';
import type { MealStatus } from '@/components/nutrition/meals/MealStatusIcon';
import {
  dayMeals,
  eatenMacros,
  findLoggedMeal,
  isoDay,
  localToday,
  mealStatus,
} from '@/components/nutrition/plan/model';
import type { WeekDay } from '@/components/nutrition/plan/model';
import { currentWeekDays, dayPhase, mondayOf } from '@/components/nutrition/tab/model';
import { useNutritionDayLog } from '@/hooks/useNutritionDayLog';
import { useTodayMealLog } from '@/hooks/useTodayMealLog';

/**
 * One day of the current plan week with what the client logged on it: the meals, which are eaten, and the
 * eaten macros. Shared by the Nutrition tab and the meal screen so both read the same day the same way.
 * `requested` is the picked ISO date; anything outside this week falls back to today.
 */
export function useMealDay(planDays: PlanDay[] | undefined, requested?: string | null) {
  const todayLog = useTodayMealLog(true);
  const weekLog = useNutritionDayLog(localToday());

  // The server knows the client's local today; the device date only stands in until the log is loaded.
  const today = isoDay(weekLog.data?.today) || localToday();
  const weekStart = isoDay(weekLog.data?.weekStartDate) || mondayOf(today);
  const days = currentWeekDays(weekStart, planDays);
  const selected = requested && days.some(({ date }) => date === requested) ? requested : today;
  const selectedDay = days.find(({ date }) => date === selected);
  const meals = dayMeals(selectedDay?.day);
  const phase = dayPhase(selected, today);
  const isToday = phase === 'today';
  const logAvailable = isToday ? todayLog.data !== undefined : weekLog.data !== undefined;

  const logEntryOf = (mealId: string) =>
    isToday ? findMealLog(todayLog.data, mealId) : findLoggedMeal(weekLog.data, selected, mealId);
  const isEaten = (mealId: string): boolean =>
    isToday ? isMealEaten(findMealLog(todayLog.data, mealId)) : findLoggedMeal(weekLog.data, selected, mealId)?.eaten === true;
  const statusOf = (meal: NutritionMeal): MealStatus =>
    mealStatus({
      eaten: isEaten(meal.mealId),
      partial: isMealPartlyEaten(logEntryOf(meal.mealId), isEaten(meal.mealId)),
      logAvailable,
      date: selected,
      today,
      planFinished: false,
    });

  /** A day is done when it has meals, has begun, and every one of them is eaten. */
  const isDayDone = ({ date, day }: WeekDay): boolean => {
    const dayOfMeals = dayMeals(day);
    if (dayOfMeals.length === 0 || date > today) return false;
    return dayOfMeals.every((meal) =>
      date === today
        ? isMealEaten(findMealLog(todayLog.data, meal.mealId))
        : findLoggedMeal(weekLog.data, date, meal.mealId)?.eaten === true,
    );
  };

  const eaten: Macros =
    phase === 'future'
      ? EMPTY_MACROS
      : isToday
        ? todayLog.data
          ? macrosOf(todayLog.data.totalConsumed)
          : EMPTY_MACROS
        : eatenMacros(meals, (meal) => ({
            eaten: isEaten(meal.mealId),
            itemIds: findLoggedMeal(weekLog.data, selected, meal.mealId)?.eatenItemIds ?? [],
          }));

  return {
    today,
    days,
    selected,
    selectedDay,
    meals,
    phase,
    isToday,
    todayLog,
    weekLog,
    logAvailable,
    logEntryOf,
    isEaten,
    statusOf,
    isDayDone,
    eaten,
  };
}
