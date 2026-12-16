import { describe, expect, it } from 'vitest';
import { CHIP_ACCEPTS, DAY_ACCEPTS, WEEK_ACCEPTS, insertionIndex, isPlacementPlan, planDrop } from '@/components/training/templates/editor/template-editor-drag';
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
