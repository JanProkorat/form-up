/** How one day's meal logs count, shared by "This week" and the last plan's results. */
import type { NutritionPlanDetail, PlanMeal } from '@/api/plan-types';

export interface MealLogState {
  state: 'NotEaten' | 'PartlyEaten' | 'Eaten';
  eatenIds: ReadonlySet<string>;
}

/** The plan's logs keyed by meal and calendar date. */
export function mealLogStates(plan: NutritionPlanDetail): Map<string, MealLogState> {
  const states = new Map<string, MealLogState>();
  for (const log of plan.mealLogs ?? []) {
    const state = log.eatenState ?? (log.isEaten ? 'Eaten' : 'NotEaten');
    states.set(`${log.mealId}|${log.logDate.slice(0, 10)}`, { state, eatenIds: new Set(log.eatenItemIds ?? []) });
  }
  return states;
}

/** Share of a meal's items in `eatenIds`; mirrors the backend's MealItemEatenState.EatenShare. */
function eatenItemShare(meal: PlanMeal, eatenIds: ReadonlySet<string>): number {
  const total = meal.foods.length + (meal.recipes ?? []).length;
  if (total === 0) {
    return 0;
  }
  const eaten =
    meal.foods.filter((food) => food.itemId && eatenIds.has(food.itemId)).length +
    (meal.recipes ?? []).filter((recipe) => recipe.itemId && eatenIds.has(recipe.itemId)).length;
  return eaten / total;
}

/** A fully eaten meal counts 1, a partly eaten one its eaten items; a meal without items only when ticked. */
function shareOf(meal: PlanMeal, log: MealLogState | undefined): number {
  if (!log || log.state === 'NotEaten') {
    return 0;
  }
  return log.state === 'Eaten' ? 1 : eatenItemShare(meal, log.eatenIds);
}

/** The meals of the day `isoDay` with their logs: the fully and partly eaten ones and the eaten share. */
export function countDayMeals(meals: PlanMeal[], isoDay: string, states: Map<string, MealLogState>) {
  const logged = meals.map((meal) => ({ meal, log: states.get(`${meal.mealId}|${isoDay}`) }));
  return {
    eaten: logged.filter(({ log }) => log?.state === 'Eaten'),
    partly: logged.filter(({ log }) => log?.state === 'PartlyEaten'),
    share: logged.reduce((sum, { meal, log }) => sum + shareOf(meal, log), 0),
  };
}
