import { Allergen, DietaryPreference } from '@/api/generated';

/** One fixed colour per diet type, the same in light and dark (Mix board TagColours). */
export const dietColours: Record<DietaryPreference, string> = {
  [DietaryPreference.Vegan]: '#2FB67C',
  [DietaryPreference.Vegetarian]: '#9BC53D',
  [DietaryPreference.Pescatarian]: '#2FA4E7',
  [DietaryPreference.GlutenFree]: '#E8A33D',
  [DietaryPreference.LactoseFree]: '#A78BDB',
  [DietaryPreference.DairyFree]: '#5FB8C9',
  [DietaryPreference.Keto]: '#E2557A',
  [DietaryPreference.LowCarb]: '#7C6CF0',
};

/** One fixed colour per EU allergen, the same in light and dark. */
export const allergenColours: Record<Allergen, string> = {
  [Allergen.Gluten]: '#C9962B',
  [Allergen.Crustaceans]: '#F2775A',
  [Allergen.Eggs]: '#F2C230',
  [Allergen.Fish]: '#2F7FD1',
  [Allergen.Peanuts]: '#B07A4F',
  [Allergen.Soy]: '#8DB33A',
  [Allergen.Milk]: '#9AAAB8',
  [Allergen.TreeNuts]: '#8A5A3C',
  [Allergen.Celery]: '#4FAE5A',
  [Allergen.Mustard]: '#C7B52A',
  [Allergen.Sesame]: '#D9A86C',
  [Allergen.Sulphites]: '#B05CC4',
  [Allergen.Lupin]: '#5C6BD6',
  [Allergen.Molluscs]: '#2AA89A',
};

/** Share of the tag colour used as the pill fill (the board mixes 18% colour into transparent). */
export const tagTintAlpha = 0.18;

/** `#RRGGBB` to `rgba(r,g,b,alpha)`. */
export const withAlpha = (hex: string, alpha: number): string => {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
};
