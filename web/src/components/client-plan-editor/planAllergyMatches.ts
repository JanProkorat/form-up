import type { Allergen } from '@/api/generated';
import type { MealLocation } from '@/components/plan-editor/MealHighlightContext';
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
  /** The meals carrying the allergen, in plan order (week, day, meal). */
  locations: MealLocation[];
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

  const found = new Map<Allergen, MealLocation[]>();
  doc.weeks.forEach((week, weekIndex) => {
    for (const day of week.days) {
      for (const meal of day.meals) {
        const present = mealAllergens(meal, lookups);
        for (const allergen of clientAllergens) {
          if (!present.has(allergen)) continue;
          const list = found.get(allergen) ?? [];
          list.push({ weekIndex, dayOfWeek: day.dayOfWeek, mealId: meal.mealId });
          found.set(allergen, list);
        }
      }
    }
  });
  return clientAllergens
    .filter((allergen, index) => clientAllergens.indexOf(allergen) === index && found.has(allergen))
    .map((allergen) => {
      const locations = found.get(allergen) ?? [];
      return { allergen, mealCount: locations.length, locations };
    });
}
