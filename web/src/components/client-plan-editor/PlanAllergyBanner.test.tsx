import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { Allergen, MealKind } from '@/api/generated';
import PlanAllergyBanner from '@/components/client-plan-editor/PlanAllergyBanner';
import { planAllergyMatches } from '@/components/client-plan-editor/planAllergyMatches';
import type {
  EditorDocument,
  EditorFood,
  EditorMeal,
  EditorRecipe,
} from '@/components/plan-editor/plan-editor-types';
import { renderWithProviders } from '@/test/render';

const NUTRIENTS = {};

function food(foodExternalId: string): EditorFood {
  return { foodExternalId, foodName: foodExternalId, nutrientValuePer100Grams: NUTRIENTS, amountGrams: 100 };
}

function recipe(recipeId: string): EditorRecipe {
  return { recipeId, recipeName: recipeId, nutrientValuePerServing: NUTRIENTS, servings: 1 };
}

function meal(order: number, foods: EditorFood[], recipes: EditorRecipe[] = []): EditorMeal {
  return { mealId: `meal-${order}`, kind: MealKind.Lunch, order, foods, recipes };
}

function docOf(...meals: EditorMeal[]): EditorDocument {
  return {
    name: 'Plan',
    targets: {},
    weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, meals }] }],
  };
}

describe('planAllergyMatches', () => {
  const lookups = {
    clientAllergens: [Allergen.Milk, Allergen.Peanuts],
    foodAllergens: { yogurt: [Allergen.Milk], cheese: [Allergen.Milk], bread: [Allergen.Gluten] },
    recipeAllergens: { pancakes: [Allergen.Milk, Allergen.Gluten] },
  };

  it('counts a meal once even when two foods carry the allergen', () => {
    const result = planAllergyMatches(docOf(meal(1, [food('yogurt'), food('cheese')])), lookups);
    expect(result).toEqual([
      { allergen: Allergen.Milk, mealCount: 1, locations: [{ weekIndex: 0, dayOfWeek: 1, mealId: 'meal-1' }] },
    ]);
  });

  it('counts a recipe match and one meal per matching meal', () => {
    const result = planAllergyMatches(docOf(meal(1, [food('yogurt')]), meal(2, [], [recipe('pancakes')])), lookups);
    expect(result).toEqual([
      {
        allergen: Allergen.Milk,
        mealCount: 2,
        locations: [
          { weekIndex: 0, dayOfWeek: 1, mealId: 'meal-1' },
          { weekIndex: 0, dayOfWeek: 1, mealId: 'meal-2' },
        ],
      },
    ]);
  });

  it('ignores allergens the client did not list and ids missing from the lookups', () => {
    const result = planAllergyMatches(docOf(meal(1, [food('bread'), food('unknown')], [recipe('gone')])), lookups);
    expect(result).toEqual([]);
  });

  it('returns matches in the order of the client allergens', () => {
    const result = planAllergyMatches(docOf(meal(1, [food('peanut-butter'), food('yogurt')])), {
      ...lookups,
      foodAllergens: { ...lookups.foodAllergens, 'peanut-butter': [Allergen.Peanuts] },
    });
    expect(result.map((match) => match.allergen)).toEqual([Allergen.Milk, Allergen.Peanuts]);
  });
});

describe('PlanAllergyBanner', () => {
  const lookups = {
    clientAllergens: [Allergen.Milk, Allergen.Eggs],
    foodAllergens: { yogurt: [Allergen.Milk], omelette: [Allergen.Eggs] },
  };

  it('renders nothing when no meal matches', () => {
    renderWithProviders(
      <PlanAllergyBanner doc={docOf(meal(1, [food('rice')]))} clientFirstName="Eva" {...lookups} />,
    );
    expect(screen.queryByTestId('allergen-banner')).toBeNull();
  });

  it('shows the singular text for one meal', () => {
    renderWithProviders(
      <PlanAllergyBanner doc={docOf(meal(1, [food('yogurt')]))} clientFirstName="Eva" {...lookups} />,
    );
    const banner = screen.getByTestId('allergen-banner');
    expect(banner).toHaveTextContent("1 meal contains milk — in Eva's allergies");
  });

  it('shows the plural text for two meals', () => {
    renderWithProviders(
      <PlanAllergyBanner doc={docOf(meal(1, [food('yogurt')]), meal(2, [food('yogurt')]))} clientFirstName="Eva" {...lookups} />,
    );
    expect(screen.getByTestId('allergen-banner')).toHaveTextContent("2 meals contain milk — in Eva's allergies");
  });

  it('has no "Show them" action when the editor offers none', () => {
    renderWithProviders(
      <PlanAllergyBanner doc={docOf(meal(1, [food('yogurt')]))} clientFirstName="Eva" {...lookups} />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows one line per matched allergen', () => {
    renderWithProviders(
      <PlanAllergyBanner doc={docOf(meal(1, [food('yogurt'), food('omelette')]))} clientFirstName="Eva" {...lookups} />,
    );
    const banner = screen.getByTestId('allergen-banner');
    expect(within(banner).getAllByText(/allergies/)).toHaveLength(2);
    expect(banner).toHaveTextContent('1 meal contains eggs');
  });

  it('falls back to a generic suffix without a client name', () => {
    renderWithProviders(<PlanAllergyBanner doc={docOf(meal(1, [food('yogurt')]))} clientFirstName="" {...lookups} />);
    expect(screen.getByTestId('allergen-banner')).toHaveTextContent("in the client's allergies");
  });
});
