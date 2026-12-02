/** Slot identity and grid rows for custom-named meals: (kind, normalised name, occurrence). */
import { describe, expect, it } from 'vitest';
import { MealKind } from '@/api/generated';
import {
  compareSlots,
  dayRowIndexes,
  normalizeMealName,
  rowMeal,
  sameSlot,
  slotKey,
  slotOf,
  weekRows,
} from '@/components/plan-editor/plan-editor-ops';
import type { EditorDay, EditorMeal, EditorWeek } from '@/components/plan-editor/plan-editor-types';

function meal(id: string, kind: MealKind, name?: string): EditorMeal {
  return { mealId: id, kind, name, order: 1, foods: [], recipes: [] };
}

function day(dayOfWeek: number, meals: EditorMeal[]): EditorDay {
  return { dayOfWeek, meals };
}

describe('slot identity', () => {
  it('trims names and treats blank as none', () => {
    expect(normalizeMealName('  Shake ')).toBe('Shake');
    expect(normalizeMealName('   ')).toBeNull();
    expect(normalizeMealName(undefined)).toBeNull();
    expect(slotOf(meal('a', MealKind.Lunch, ' Shake '))).toEqual({ kind: MealKind.Lunch, name: 'Shake' });
  });

  it('matches slots by kind and normalised name only', () => {
    expect(sameSlot(meal('a', MealKind.Lunch), meal('b', MealKind.Lunch, '  '))).toBe(true);
    expect(sameSlot(meal('a', MealKind.Lunch, 'Shake'), meal('b', MealKind.Lunch, ' Shake'))).toBe(true);
    expect(sameSlot(meal('a', MealKind.Lunch, 'Shake'), meal('b', MealKind.Lunch))).toBe(false);
    expect(sameSlot(meal('a', MealKind.Lunch, 'Shake'), meal('b', MealKind.Dinner, 'Shake'))).toBe(false);
    expect(slotKey(meal('a', MealKind.Lunch, 'Shake'))).not.toBe(slotKey(meal('b', MealKind.Lunch)));
  });

  it('orders by kind, then the plain slot, then names', () => {
    const slots = [
      { kind: MealKind.Dinner, name: null },
      { kind: MealKind.Lunch, name: 'Zeta' },
      { kind: MealKind.Lunch, name: 'Alpha' },
      { kind: MealKind.Lunch, name: null },
      { kind: MealKind.Breakfast, name: null },
    ].sort(compareSlots);
    expect(slots.map((slot) => `${slot.kind}:${slot.name ?? ''}`)).toEqual([
      `${MealKind.Breakfast}:`,
      `${MealKind.Lunch}:`,
      `${MealKind.Lunch}:Alpha`,
      `${MealKind.Lunch}:Zeta`,
      `${MealKind.Dinner}:`,
    ]);
  });
});

describe('weekRows with named meals', () => {
  const week: EditorWeek = {
    weekNumber: 1,
    days: [
      day(1, [meal('m1', MealKind.Lunch), meal('m2', MealKind.Lunch, 'Shake')]),
      day(2, [meal('m3', MealKind.Lunch, 'Shake'), meal('m4', MealKind.Lunch, 'Shake')]),
    ],
  };

  it('gives each named slot its own row and adds an occurrence for a repeat in one day', () => {
    const rows = weekRows(week);
    expect(rows.map((row) => [row.kind, row.name, row.occurrence])).toEqual([
      [MealKind.Lunch, null, 0],
      [MealKind.Lunch, 'Shake', 0],
      [MealKind.Lunch, 'Shake', 1],
    ]);
  });

  it('places meals into the matching row and never into a plain row of the same kind', () => {
    const rows = weekRows(week);
    expect(rowMeal(week.days[0], rows[0])?.mealId).toBe('m1');
    expect(rowMeal(week.days[0], rows[1])?.mealId).toBe('m2');
    expect(rowMeal(week.days[0], rows[2])).toBeUndefined();
    expect(rowMeal(week.days[1], rows[0])).toBeUndefined();
    expect(rowMeal(week.days[1], rows[2])?.mealId).toBe('m4');
    expect([...dayRowIndexes(week, week.days[1])]).toEqual([
      ['m3', 1],
      ['m4', 2],
    ]);
  });
});
