import { describe, expect, it } from 'vitest';
import { CHIP_ACCEPTS, DAY_ACCEPTS, WEEK_ACCEPTS, axisDropZone, gapDestination, insertionIndex, isPlacementPlan, planAxisDrop, planDrop } from '@/components/training/templates/editor/template-editor-drag';
import { docFromDetail } from '@/components/training/templates/editor/templateEditorModel';
import { LIBRARY_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import { templateDetail } from '@/test/trainingTemplateEditor';

const EXERCISE = { kind: 'library', exerciseId: 'ex-1', name: 'Back squat' };

describe('insertionIndex', () => {
  const rects = [
    { sessionId: 'a', top: 0, bottom: 40 },
    { sessionId: 'b', top: 46, bottom: 86 },
    { sessionId: 'c', top: 92, bottom: 132 },
  ];

  it('counts the chips whose midpoint is above the pointer', () => {
    expect(insertionIndex(10, rects)).toBe(0);
    expect(insertionIndex(30, rects)).toBe(1);
    expect(insertionIndex(70, rects)).toBe(2);
    expect(insertionIndex(125, rects)).toBe(3);
  });

  it('is the end below every chip and 0 on an empty day', () => {
    expect(insertionIndex(300, rects)).toBe(3);
    expect(insertionIndex(300, [])).toBe(0);
  });

  it('leaves the dragged chip out', () => {
    expect(insertionIndex(125, rects, 'c')).toBe(2);
    expect(insertionIndex(10, rects, 'a')).toBe(0);
  });
});

describe('planDrop carries the insertion index', () => {
  const doc = docFromDetail(templateDetail());

  it('on library sessions, workouts, exercises and chips', () => {
    expect(planDrop(doc, { kind: 'library-session', templateId: 'lib-1', name: 'Upper' }, 'template-day:2:3', false, 1)).toMatchObject({
      kind: 'addLibrarySession',
      index: 1,
    });
    expect(planDrop(doc, { kind: 'workout', workoutId: 'wk-1', name: 'C' }, 'template-day:2:3', false, 0)).toMatchObject({ kind: 'newSessionFromWorkout', index: 0 });
    expect(planDrop(doc, EXERCISE, 'template-day:2:3', false, 2)).toMatchObject({ kind: 'newSessionFromExercise', index: 2 });
    const chip = { kind: 'chip', sessionId: 's-full' };
    expect(planDrop(doc, chip, 'template-chip:s-pull', false, 1)).toMatchObject({ kind: 'moveSession', weekNumber: 1, dayOfWeek: 5, index: 1 });
    expect(planDrop(doc, chip, 'template-day:2:5', true, 0)).toMatchObject({ kind: 'copySession', index: 0 });
  });

  it('keeps a workout on a chip joining that session, with no index', () => {
    const plan = planDrop(doc, { kind: 'workout', workoutId: 'wk-1', name: 'C' }, 'template-chip:s-pull', false, 1);
    expect(plan).toEqual({ kind: 'appendWorkout', workoutId: 'wk-1', sessionId: 's-pull' });
    expect(isPlacementPlan(plan)).toBe(false);
  });
});

describe('planDrop for weekday and week drags', () => {
  const doc = docFromDetail(templateDetail());

  it('leaves them to the pointer zone: no target, with or without Alt, plans anything', () => {
    for (const source of [{ kind: 'day-column', dayOfWeek: 1 }, { kind: 'week', weekNumber: 1 }]) {
      for (const target of ['template-day:2:3', 'template-week:2', 'template-chip:s-full2']) {
        expect(planDrop(doc, source, target, false)).toEqual({ kind: 'none' });
        expect(planDrop(doc, source, target, true)).toEqual({ kind: 'none' });
      }
    }
  });

  it('applies a library template on a week, a day or a chip counting as its week', () => {
    const template = { kind: 'library-template', templateId: 't-1', name: 'T' };
    expect(planDrop(doc, template, 'template-week:2', false)).toEqual({ kind: 'applyTemplate', templateId: 't-1', weekNumber: 2 });
    expect(planDrop(doc, template, 'template-day:2:3', false)).toEqual({ kind: 'applyTemplate', templateId: 't-1', weekNumber: 2 });
    expect(planDrop(doc, template, 'template-chip:s-full2', false)).toEqual({ kind: 'applyTemplate', templateId: 't-1', weekNumber: 2 });
  });
});

describe('axisDropZone', () => {
  // Four items of width 100 with 10 between them: 0-100, 110-210, 220-320, 330-430.
  const rects = [0, 110, 220, 330].map((start) => ({ start, end: start + 100 }));

  it('is onto an item in its middle half', () => {
    expect(axisDropZone(165, rects, 0)).toEqual({ kind: 'onto', index: 1 });
    expect(axisDropZone(140, rects, 0)).toEqual({ kind: 'onto', index: 1 });
    expect(axisDropZone(180, rects, 0)).toEqual({ kind: 'onto', index: 1 });
  });

  it('is the gap beside an item in its outer quarter on either side', () => {
    expect(axisDropZone(120, rects, 3)).toEqual({ kind: 'gap', before: 1 });
    expect(axisDropZone(200, rects, 0)).toEqual({ kind: 'gap', before: 2 });
  });

  it('is the gap between two items when the pointer is in the space between', () => {
    expect(axisDropZone(105, rects, 3)).toEqual({ kind: 'gap', before: 1 });
    expect(axisDropZone(325, rects, 0)).toEqual({ kind: 'gap', before: 3 });
  });

  it('treats the outer quarter of the first and last item as the gap at that end', () => {
    expect(axisDropZone(5, rects, 2)).toEqual({ kind: 'gap', before: 0 });
    expect(axisDropZone(425, rects, 1)).toEqual({ kind: 'gap', before: 4 });
    expect(axisDropZone(50, rects, 2)).toEqual({ kind: 'onto', index: 0 });
  });

  it('is the gap at an end beyond the first or last item', () => {
    expect(axisDropZone(-20, rects, 2)).toEqual({ kind: 'gap', before: 0 });
    expect(axisDropZone(500, rects, 1)).toEqual({ kind: 'gap', before: 4 });
  });

  it('is null on the source and in the gaps right beside it', () => {
    expect(axisDropZone(165, rects, 1)).toBeNull();
    expect(axisDropZone(112, rects, 1)).toBeNull();
    expect(axisDropZone(208, rects, 1)).toBeNull();
    expect(axisDropZone(215, rects, 1)).toBeNull();
    expect(axisDropZone(-20, rects, 0)).toBeNull();
    expect(axisDropZone(500, rects, 3)).toBeNull();
  });

  it('is null without items', () => {
    expect(axisDropZone(10, [], 0)).toBeNull();
  });
});

describe('gapDestination', () => {
  it('is the gap index when moving left and one less when moving right', () => {
    expect(gapDestination(1, 3)).toBe(1);
    expect(gapDestination(4, 1)).toBe(3);
  });
});

describe('planAxisDrop', () => {
  const column = { kind: 'day-column', dayOfWeek: 2 };
  const week = { kind: 'week', weekNumber: 2 };
  const weeks = [1, 2, 3, 4];

  it('copies a weekday onto another and moves it into a gap', () => {
    expect(planAxisDrop(column, { kind: 'onto', index: 4 }, weeks)).toEqual({ kind: 'copyDay', fromDay: 2, toDay: 5 });
    expect(planAxisDrop(column, { kind: 'gap', before: 5 }, weeks)).toEqual({ kind: 'moveDay', fromDay: 2, toDay: 5 });
    expect(planAxisDrop(column, { kind: 'gap', before: 0 }, weeks)).toEqual({ kind: 'moveDay', fromDay: 2, toDay: 1 });
    expect(planAxisDrop(column, { kind: 'gap', before: 7 }, weeks)).toEqual({ kind: 'moveDay', fromDay: 2, toDay: 7 });
  });

  it('copies a week onto another and moves it into a gap', () => {
    expect(planAxisDrop(week, { kind: 'onto', index: 3 }, weeks)).toEqual({ kind: 'copyWeek', fromWeekNumber: 2, toWeekNumber: 4 });
    expect(planAxisDrop(week, { kind: 'gap', before: 4 }, weeks)).toEqual({ kind: 'reorderWeek', fromWeekNumber: 2, toWeekNumber: 4 });
    expect(planAxisDrop(week, { kind: 'gap', before: 0 }, weeks)).toEqual({ kind: 'reorderWeek', fromWeekNumber: 2, toWeekNumber: 1 });
  });

  it('does nothing without a zone, for another drag, or for an unknown week', () => {
    expect(planAxisDrop(column, null, weeks)).toEqual({ kind: 'none' });
    expect(planAxisDrop({ kind: 'chip', sessionId: 's-full' }, { kind: 'onto', index: 1 }, weeks)).toEqual({ kind: 'none' });
    expect(planAxisDrop({ kind: 'week', weekNumber: 9 }, { kind: 'onto', index: 1 }, weeks)).toEqual({ kind: 'none' });
  });
});

describe('planDrop with a library exercise', () => {
  const doc = docFromDetail(templateDetail());

  it('on a day starts a new session there', () => {
    expect(planDrop(doc, EXERCISE, 'template-day:2:3', false)).toEqual({
      kind: 'newSessionFromExercise',
      exerciseId: 'ex-1',
      name: 'Back squat',
      weekNumber: 2,
      dayOfWeek: 3,
    });
  });

  it('on a chip or a week does nothing', () => {
    expect(planDrop(doc, EXERCISE, 'template-chip:s-full', false)).toEqual({ kind: 'none' });
    expect(planDrop(doc, EXERCISE, 'template-week:1', false)).toEqual({ kind: 'none' });
  });

  it('is accepted by a day cell only', () => {
    expect(DAY_ACCEPTS).toContain(LIBRARY_DRAG);
    expect(CHIP_ACCEPTS).not.toContain(LIBRARY_DRAG);
    expect(WEEK_ACCEPTS).not.toContain(LIBRARY_DRAG);
  });
});
