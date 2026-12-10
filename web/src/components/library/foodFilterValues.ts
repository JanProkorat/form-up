import { FoodCategory, FoodOwnerFilter } from '@/api/food-types';

/** Order of the Owner filter's options on the Ingredients and Recipes pages. */
export const OWNER_FILTER_ORDER: readonly FoodOwnerFilter[] = [
  FoodOwnerFilter.Mine,
  FoodOwnerFilter.System,
  FoodOwnerFilter.OtherCoaches,
];

/** Order of the Category filter's options on the Ingredients page. */
export const CATEGORY_FILTER_ORDER: readonly FoodCategory[] = [
  FoodCategory.Fruit,
  FoodCategory.Vegetables,
  FoodCategory.Meat,
  FoodCategory.FishAndSeafood,
  FoodCategory.Dairy,
  FoodCategory.GrainsAndCereals,
  FoodCategory.Legumes,
  FoodCategory.NutsAndSeeds,
  FoodCategory.OilsAndFats,
  FoodCategory.SweetsAndSnacks,
  FoodCategory.Beverages,
  FoodCategory.Supplements,
  FoodCategory.Other,
];
