import { describe, expect, it } from 'vitest';
import { LibraryVisibility, MovementType, SetType, WorkoutFormat } from '@/api/generated';
import { fieldsFromConfig } from '@/components/training/workouts/workoutFormatModel';
import type { DraftExercise, DraftSet, WorkoutDraft } from '@/components/training/workouts/editor/workoutEditorModel';
import { MAX_POPUP_SETS, setOnAllSets, setSetCount, setsAgree } from '@/components/training/templates/editor/popoverBlockEdit';

function set(overrides: Partial<DraftSet> = {}): DraftSet {
  return {
    key: `s-${Math.random()}`,
    type: SetType.Normal,
    reps: '10',
    repsMax: '',
    weightKg: '20',
    rpe: '',
    restSeconds: '60',
    durationSeconds: '',
    distanceMeters: '',
    ...overrides,
  };
}

function view(sets: DraftSet[]): WorkoutDraft {
  const exercise: DraftExercise = {
    key: 'x1',
    exerciseExternalId: 'e1',
    exerciseName: 'Squat',
    notes: '',
    movementType: MovementType.Reps,
    slots: [],
    supersetGroup: null,
    goal: '',
    sets,
  };
  return {
    name: 'Legs',
    notes: '',
    format: WorkoutFormat.Standard,
    visibility: LibraryVisibility.Private,
    fields: fieldsFromConfig(WorkoutFormat.Standard, undefined),
    scoring: null,
    restBetweenSets: '',
    restBetweenExercises: '',
    exercises: [exercise],
  };
}

describe('popover block editing', () => {
  it('tells equal sets from differing ones, a rep range counting as different', () => {
    expect(setsAgree(view([set(), set()]).exercises[0]!, ['reps', 'weightKg'])).toBe(true);
    expect(setsAgree(view([set(), set({ reps: '8' })]).exercises[0]!, ['reps', 'weightKg'])).toBe(false);
    expect(setsAgree(view([set({ repsMax: '12' })]).exercises[0]!, ['reps'])).toBe(false);
  });

  it('writes one value to every set, and a typed reps value clears a rep range', () => {
    const next = setOnAllSets(view([set({ repsMax: '12' }), set({ reps: '8' })]), 'x1', 'reps', '6');
    expect(next.exercises[0]!.sets.map((candidate) => [candidate.reps, candidate.repsMax])).toEqual([
      ['6', ''],
      ['6', ''],
    ]);
    // A single-target format without sets gets its one target.
    expect(setOnAllSets(view([]), 'x1', 'weightKg', '12').exercises[0]!.sets).toHaveLength(1);
  });

  it('grows sets by copying the last one, shrinks from the end, and keeps the count within 1 and the cap', () => {
    const start = view([set({ reps: '10' }), set({ reps: '8' })]);
    expect(setSetCount(start, 'x1', 4).exercises[0]!.sets.map((candidate) => candidate.reps)).toEqual(['10', '8', '8', '8']);
    expect(setSetCount(start, 'x1', 1).exercises[0]!.sets.map((candidate) => candidate.reps)).toEqual(['10']);
    expect(setSetCount(start, 'x1', 0).exercises[0]!.sets).toHaveLength(1);
    expect(setSetCount(start, 'x1', 999).exercises[0]!.sets).toHaveLength(MAX_POPUP_SETS);
    expect(setSetCount(start, 'x1', 2)).toBe(start);
  });
});
