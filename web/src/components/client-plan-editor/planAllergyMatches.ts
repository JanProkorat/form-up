import type { Allergen } from '@/api/generated';
import type { EditorDocument, EditorMeal } from '@/components/plan-editor/plan-editor-types';

export interface PlanAllergens {
  clientAllergens?: Allergen[];
  foodAllergens?: { [foodExternalId: string]: Allergen[] };
  recipeAllergens?: { [recipeId: string]: Allergen[] };
}

export interface AllergyMatch {
  allergen: Allergen;
  /** Number of meals in the whole plan with a food or recipe carrying the allergen. */
  mealCount: number;
}

function mealAllergens(meal: EditorMeal, lookups: PlanAllergens): Set<Allergen> {
  const found = new Set<Allergen>();
  for (const food of meal.foods) {
    lookups.foodAllergens?.[food.foodExternalId]?.forEach((allergen) => found.add(allergen));
  }
  for (const recipe of meal.recipes) {
    lookups.recipeAllergens?.[recipe.recipeId]?.forEach((allergen) => found.add(allergen));
  }
  return found;
}

/** Per client allergen (in the client's order), how many meals of the current plan contain it. Zero counts are omitted. */
export function planAllergyMatches(doc: EditorDocument, lookups: PlanAllergens): AllergyMatch[] {
  const clientAllergens = lookups.clientAllergens ?? [];
  if (clientAllergens.length === 0) return [];

  const counts = new Map<Allergen, number>();
  for (const week of doc.weeks) {
    for (const day of week.days) {
      for (const meal of day.meals) {
        const found = mealAllergens(meal, lookups);
        for (const allergen of clientAllergens) {
          if (found.has(allergen)) counts.set(allergen, (counts.get(allergen) ?? 0) + 1);
        }
      }
    }
  }
  return clientAllergens
    .filter((allergen, index) => clientAllergens.indexOf(allergen) === index && counts.has(allergen))
    .map((allergen) => ({ allergen, mealCount: counts.get(allergen) ?? 0 }));
}
