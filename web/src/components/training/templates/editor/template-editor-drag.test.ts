import { describe, expect, it } from 'vitest';
import { CHIP_ACCEPTS, DAY_ACCEPTS, WEEK_ACCEPTS, planDrop } from '@/components/training/templates/editor/template-editor-drag';
import { docFromDetail } from '@/components/training/templates/editor/templateEditorModel';
import { LIBRARY_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import { templateDetail } from '@/test/trainingTemplateEditor';

const EXERCISE = { kind: 'library', exerciseId: 'ex-1', name: 'Back squat' };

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
