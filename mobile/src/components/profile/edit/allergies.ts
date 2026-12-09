import { Allergen } from '@/api/generated';

/** Chips in board order: the EU allergen list. */
export const ALLERGENS: readonly Allergen[] = Object.values(Allergen);

/**
 * Stored tokens that map to allergens, lower-cased. Mirrors the backend ClientAllergyMapping table:
 * enum names, the cs/en/de labels and the legacy onboarding option keys.
 */
const TOKENS: Readonly<Record<string, readonly Allergen[]>> = (() => {
  const table: Record<string, readonly Allergen[]> = {};
  const add = (allergens: readonly Allergen[], names: readonly string[]) => {
    for (const name of names) table[name.toLowerCase()] = allergens;
  };
  add([Allergen.Gluten], ['Gluten', 'Lepek']);
  add([Allergen.Crustaceans], ['Crustaceans', 'Krebstiere']);
  add([Allergen.Eggs], ['Eggs', 'Vejce', 'Eier']);
  add([Allergen.Fish], ['Fish', 'Ryby', 'Fisch']);
  add([Allergen.Peanuts], ['Peanuts', 'Arašídy', 'Erdnüsse']);
  add([Allergen.Soy], ['Soy', 'Sója', 'Soja']);
  add([Allergen.Milk], ['Milk', 'Mléko', 'Milch']);
  add([Allergen.TreeNuts], ['TreeNuts', 'Tree nuts', 'Schalenfrüchte', 'Skořápkové plody']);
  add([Allergen.Celery], ['Celery', 'Celer', 'Sellerie']);
  add([Allergen.Mustard], ['Mustard', 'Hořčice', 'Senf']);
  add([Allergen.Sesame], ['Sesame', 'Sezam', 'Sesam']);
  add([Allergen.Sulphites], ['Sulphites', 'Siřičitany', 'Sulfite']);
  add([Allergen.Lupin], ['Lupin', 'Vlčí bob', 'Lupinen']);
  add([Allergen.Molluscs], ['Molluscs', 'Měkkýši', 'Weichtiere']);
  add([Allergen.Milk], ['lactose', 'Laktóza', 'Laktose']);
  add([Allergen.TreeNuts, Allergen.Peanuts], ['nuts', 'Ořechy', 'Nüsse']);
  add([Allergen.Crustaceans, Allergen.Molluscs], ['shellfish', 'Korýši', 'Schalentiere']);
  return table;
})();

export type AllergyDraft = { selected: Allergen[]; extras: string[] };

/** Splits the stored list into ticked allergens and free-text entries; unknown tokens are kept as entries. */
export function parseAllergies(items: readonly string[]): AllergyDraft {
  const selected = new Set<Allergen>();
  const extras: string[] = [];
  for (const raw of items) {
    const item = raw.trim();
    if (item.length === 0) continue;
    const mapped = TOKENS[item.normalize('NFC').toLowerCase()];
    if (mapped) mapped.forEach((allergen) => selected.add(allergen));
    else if (!extras.some((existing) => existing.toLowerCase() === item.toLowerCase())) extras.push(item);
  }
  return { selected: ALLERGENS.filter((allergen) => selected.has(allergen)), extras };
}

/** The list that is saved: allergen enum names first, then the free-text entries. */
export function serializeAllergies(draft: AllergyDraft): string[] {
  return [...draft.selected, ...draft.extras];
}
