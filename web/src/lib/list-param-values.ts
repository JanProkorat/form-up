/**
 * Helpers for multi-value list filters kept in the URL as one comma-joined param (`?body=Chest,Back`).
 * A legacy single-value URL (`?body=Chest`) is a list of one, so it parses without a special case.
 */

/** The In use filter's values as they read in the URL (`?inUse=yes,no`); both together mean no filter. */
export type InUseValue = 'yes' | 'no';
export const IN_USE_VALUES: readonly InUseValue[] = ['yes', 'no'];

/** Splits a param into trimmed, non-empty items. */
function splitItems(value: string | null): string[] {
  return value ? value.split(',').map((item) => item.trim()).filter(Boolean) : [];
}

/** Items of the param that are in `valid`, deduplicated; unknown items are dropped one by one. */
export function parseEnumList<T extends string>(value: string | null, valid: readonly string[]): T[] {
  return Array.from(new Set(splitItems(value).filter((item) => valid.includes(item)))) as T[];
}

/** Integers of the param within [min, max], deduplicated; anything else is dropped one by one. */
export function parseIntList(value: string | null, min: number, max: number): number[] {
  const numbers = splitItems(value)
    .map((item) => (/^\d+$/.test(item) ? Number(item) : Number.NaN))
    .filter((item) => Number.isInteger(item) && item >= min && item <= max);
  return Array.from(new Set(numbers));
}

/** The param value for a list, or `null` (param removed) when the list is empty. */
export function serializeList(values: readonly (string | number)[]): string | null {
  const deduped = Array.from(new Set(values));
  return deduped.length ? deduped.join(',') : null;
}
