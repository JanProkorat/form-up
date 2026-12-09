import type { Allergen, ClientRecipeListItem, DietaryPreference } from '@/api/generated';
import { MealKind } from '@/api/generated';

export type MealChip = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const MEAL_CHIPS: readonly MealChip[] = ['breakfast', 'lunch', 'dinner', 'snack'];

/** The time choices of the filter sheet, in minutes; 0 means any. */
export const TIME_LIMITS: readonly number[] = [0, 15, 30, 60];

/** Planned meal kinds each chip stands for; pre- and post-workout recipes only appear with no meal chosen. */
const CHIP_KINDS: Record<MealChip, readonly MealKind[]> = {
  breakfast: [MealKind.Breakfast],
  lunch: [MealKind.Lunch],
  dinner: [MealKind.Dinner],
  snack: [MealKind.MorningSnack, MealKind.AfternoonSnack],
};

/** What the filter sheet and the search field have chosen; empty lists and no limit mean "everything". */
export type RecipeFilters = {
  meals: readonly MealChip[];
  /** A recipe must satisfy every chosen diet. */
  diets: readonly DietaryPreference[];
  /** A recipe is left out when it contains any of these. */
  allergens: readonly Allergen[];
  /** Longest prep plus cook time in minutes, or undefined for any. */
  maxMinutes: number | undefined;
  query: string;
};

const normalize = (value: string): string => value.trim().toLocaleLowerCase();

/** Preparation plus cooking time of a recipe; 0 when neither is known. */
export const totalMinutes = (item: ClientRecipeListItem): number =>
  (item.prepTimeMinutes ?? 0) + (item.cookTimeMinutes ?? 0);

/** Applies the sheet's filters and the name search to the loaded list. A recipe with no known time fails a time limit. */
export function filterRecipes(items: readonly ClientRecipeListItem[], filters: RecipeFilters): ClientRecipeListItem[] {
  const needle = normalize(filters.query);
  return items.filter((item) => {
    if (
      filters.meals.length > 0 &&
      !filters.meals.some((chip) => (item.mealKinds ?? []).some((kind) => CHIP_KINDS[chip].includes(kind)))
    ) {
      return false;
    }
    const diets = item.dietaryPreferences ?? [];
    if (!filters.diets.every((diet) => diets.includes(diet))) return false;
    const allergens = item.allergens ?? [];
    if (filters.allergens.some((allergen) => allergens.includes(allergen))) return false;
    if (filters.maxMinutes !== undefined) {
      const minutes = totalMinutes(item);
      if (minutes === 0 || minutes > filters.maxMinutes) return false;
    }
    return needle === '' || normalize(item.name ?? '').includes(needle);
  });
}

export type RecipeGroup = {
  planId: string;
  planName: string;
  nutritionistName: string;
  startDate: string | undefined;
  endDate: string | undefined;
  isCurrentPlan: boolean;
  items: ClientRecipeListItem[];
};

/** Groups by plan in the order the server sent them (newest plan first). */
export function groupByPlan(items: readonly ClientRecipeListItem[]): RecipeGroup[] {
  const groups = new Map<string, RecipeGroup>();
  for (const item of items) {
    const planId = item.planId ?? '';
    const existing = groups.get(planId);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(planId, {
        planId,
        planName: item.planName ?? '',
        nutritionistName: item.nutritionistName ?? '',
        startDate: item.startDate,
        endDate: item.endDate,
        isCurrentPlan: item.isCurrentPlan === true,
        items: [item],
      });
    }
  }
  return [...groups.values()];
}

export type RecipeRow =
  | { type: 'header'; key: string; group: RecipeGroup }
  | { type: 'pair'; key: string; items: readonly [ClientRecipeListItem, ClientRecipeListItem | undefined] };

/** Flattens items (optionally under plan headers) into rows of two cards for a single-column list. */
export function toRows(items: readonly ClientRecipeListItem[], grouped: boolean): RecipeRow[] {
  const rows: RecipeRow[] = [];
  const pushPairs = (list: readonly ClientRecipeListItem[], prefix: string) => {
    for (let index = 0; index < list.length; index += 2) {
      const first = list[index];
      if (!first) continue;
      rows.push({ type: 'pair', key: `${prefix}-${index}`, items: [first, list[index + 1]] });
    }
  };
  if (!grouped) {
    pushPairs(items, 'recipes');
    return rows;
  }
  for (const group of groupByPlan(items)) {
    rows.push({ type: 'header', key: `header-${group.planId}`, group });
    pushPairs(group.items, group.planId);
  }
  return rows;
}

export const recipeKey = (item: ClientRecipeListItem): string => `${item.planId ?? ''}:${item.recipeId ?? ''}`;

/** The kind a card is labelled with: the first planned meal kind. */
export const primaryKind = (item: ClientRecipeListItem): MealKind | undefined => item.mealKinds?.[0];
