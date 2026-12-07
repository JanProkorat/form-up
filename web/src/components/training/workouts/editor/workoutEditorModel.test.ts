import { describe, expect, it } from 'vitest';
import { MovementType, SetType, WorkoutFormat, type SessionExercise } from '@/api/generated';
import {
  addExercise,
  addSet,
  buildUpdateRequest,
  copyIdsOf,
  draftFromResponse,
  linkWithPrevious,
  moveExercise,
  patchExercise,
  patchSet,
  removeExercise,
  repairSupersets,
  setFormatField,
  setPath,
  slotOwner,
  summarize,
  switchFormat,
  toggleSlot,
  unlinkExercise,
  validateDraft,
  type DraftExercise,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { workoutDetail } from '@/test/msw/workouts';

function exercise(id: string, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${id}`,
    exerciseExternalId: `e-${id}`,
    exerciseName: `Exercise ${id}`,
    order: 1,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, weightKg: 40 }],
    ...overrides,
  };
}

function draftOf(format: WorkoutFormat, exercises: SessionExercise[], config = {}): WorkoutDraft {
  return draftFromResponse(
    workoutDetail({
      defaultFormat: format,
      defaultFormatConfig: config,
      defaultExercises: exercises.map((item, index) => ({ ...item, order: index + 1 })),
    }),
  );
}

const groups = (exercises: DraftExercise[]) => exercises.map((item) => item.supersetGroup);

describe('copyIdsOf', () => {
  it('collects the copy ids of a workout and skips a copy without one', () => {
    const ids = copyIdsOf(workoutDetail({ exerciseCopies: [{ copyId: 'c-1', name: 'Bench' }, { name: 'No id' }, { copyId: 'c-2' }] }));
    expect([...ids]).toEqual(['c-1', 'c-2']);
  });

  it('is empty when the server sent no copies', () => {
    expect(copyIdsOf(workoutDetail()).size).toBe(0);
  });
});

describe('supersets', () => {
  it('keeps only runs of two or more adjacent members and numbers them 1..n', () => {
    const draft = draftOf(WorkoutFormat.Standard, [
      exercise('a', { supersetGroup: 5 }),
      exercise('b', { supersetGroup: 5 }),
      exercise('c', { supersetGroup: 9 }),
      exercise('d'),
      exercise('e', { supersetGroup: 7 }),
      exercise('f', { supersetGroup: 7 }),
    ]);
    expect(groups(draft.exercises)).toEqual([1, 1, null, null, 2, 2]);
  });

  it('links an exercise to the one above and starts a new group', () => {
    const draft = draftOf(WorkoutFormat.Standard, [exercise('a'), exercise('b'), exercise('c')]);
    expect(groups(linkWithPrevious(draft.exercises, 1))).toEqual([1, 1, null]);
    expect(groups(linkWithPrevious(linkWithPrevious(draft.exercises, 1), 2))).toEqual([1, 1, 1]);
  });

  it('dissolves a pair when one member leaves and splits a group when a middle member leaves', () => {
    const pair = draftOf(WorkoutFormat.Standard, [exercise('a', { supersetGroup: 1 }), exercise('b', { supersetGroup: 1 })]);
    expect(groups(unlinkExercise(pair.exercises, 0))).toEqual([null, null]);
    const four = repairSupersets(
      draftOf(WorkoutFormat.Standard, [1, 2, 3, 4].map((n) => exercise(String(n), { supersetGroup: 1 }))).exercises,
    );
    expect(groups(unlinkExercise(four, 1))).toEqual([null, null, 1, 1]);
  });

  it('breaks a group apart when a move or removal makes its members non-adjacent', () => {
    const draft = draftOf(WorkoutFormat.Standard, [
      exercise('a', { supersetGroup: 1 }),
      exercise('b', { supersetGroup: 1 }),
      exercise('c'),
    ]);
    expect(groups(moveExercise(draft, 0, 2).exercises)).toEqual([null, null, null]);
    const triple = draftOf(WorkoutFormat.Standard, [1, 2, 3].map((n) => exercise(String(n), { supersetGroup: 1 })));
    expect(groups(removeExercise(triple, triple.exercises[0]?.key ?? '').exercises)).toEqual([1, 1]);
  });
});

describe('slots', () => {
  const emom = () =>
    draftOf(WorkoutFormat.EMOM, [exercise('a', { slots: [1, 3] }), exercise('b', { slots: [2] })], { intervalSeconds: 60, totalRounds: 4 });

  it('refuses a minute another exercise already holds', () => {
    const draft = emom();
    const second = draft.exercises[1];
    expect(toggleSlot(draft, second?.key ?? '', 1)).toBe(draft);
    expect(slotOwner(draft.exercises, 4)).toBeUndefined();
  });

  it('toggles a free minute on and off, ascending, and ignores minutes beyond the total', () => {
    const draft = emom();
    const second = draft.exercises[1]?.key ?? '';
    const added = toggleSlot(draft, second, 4);
    expect(added.exercises[1]?.slots).toEqual([2, 4]);
    expect(toggleSlot(added, second, 4).exercises[1]?.slots).toEqual([2]);
    expect(toggleSlot(draft, second, 5)).toBe(draft);
  });

  it('drops slots past a shortened EMOM and clears them on a format that has none', () => {
    const shorter = setFormatField(emom(), 'rounds', '2');
    expect(shorter.exercises.map((item) => item.slots)).toEqual([[1], [2]]);
    expect(switchFormat(emom(), WorkoutFormat.AMRAP).exercises.map((item) => item.slots)).toEqual([[], []]);
  });
});

describe('summary', () => {
  it('counts rest minutes as the minutes no exercise claims', () => {
    const draft = draftOf(WorkoutFormat.EMOM, [exercise('a', { slots: [1, 3] })], { intervalSeconds: 60, totalRounds: 4 });
    expect(summarize(draft)).toMatchObject({ workSlots: 2, totalSlots: 4, exercises: 1 });
  });

  it('adds a new exercise with the format default sets', () => {
    const standard = addExercise(draftOf(WorkoutFormat.Standard, []), { exerciseId: 'e-1', name: 'Squat' });
    expect(standard.exercises[0]?.sets).toHaveLength(3);
    expect(addExercise(draftOf(WorkoutFormat.Tabata, []), { exerciseId: 'e-1', name: 'Squat' }).exercises[0]?.sets).toHaveLength(0);
    expect(addSet(standard, standard.exercises[0]?.key ?? '').exercises[0]?.sets).toHaveLength(4);
  });
});

describe('validation', () => {
  it('flags a rep range whose top is not above its bottom, and rest outside 0..600', () => {
    const draft = draftOf(WorkoutFormat.Standard, [exercise('a', { sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, repsMax: 8, restSeconds: 601 }] })]);
    const ex = draft.exercises[0];
    const set = ex?.sets[0];
    const paths = validateDraft(draft).map((issue) => issue.path);
    expect(paths).toContain(setPath(ex?.key ?? '', set?.key ?? '', 'repsMax'));
    expect(paths).toContain(setPath(ex?.key ?? '', set?.key ?? '', 'restSeconds'));
    expect(validateDraft({ ...draft, restBetweenSets: '601' }).map((issue) => issue.path)).toContain('restBetweenSets');
  });

  it('flags a Tabata goal over 60 characters, and accepts exactly 60', () => {
    const tabata = { workSeconds: 20, restSeconds: 10, totalRounds: 8 };
    const draft = draftOf(WorkoutFormat.Tabata, [exercise('a', { slots: [1], goal: 'x'.repeat(61) })], tabata);
    const key = draft.exercises[0]?.key ?? '';
    expect(validateDraft(draft).map((issue) => issue.path)).toEqual([`goal:${key}`]);
    expect(validateDraft(draftOf(WorkoutFormat.Tabata, [exercise('a', { slots: [1], goal: 'x'.repeat(60) })], tabata))).toEqual([]);
  });

  it('accepts a valid range and a draft with no exercises', () => {
    const draft = draftOf(WorkoutFormat.Standard, [exercise('a', { sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8 }] })]);
    expect(validateDraft(draft)).toEqual([]);
    expect(validateDraft(draftOf(WorkoutFormat.AMRAP, [], { timeCapSeconds: 720 }))).toEqual([]);
  });
});

describe('update request', () => {
  it('sends rest defaults, supersets and rep ranges for Sets & reps, never slots', () => {
    const base = draftOf(WorkoutFormat.Standard, [
      exercise('a', { supersetGroup: 3, slots: [1], sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8 }] }),
      exercise('b', { supersetGroup: 3 }),
    ]);
    const request = buildUpdateRequest({ ...base, restBetweenSets: '90', restBetweenExercises: '120' }, 4);
    expect(request).toMatchObject({ version: 4, defaultFormat: 'Standard', restBetweenSetsSeconds: 90, restBetweenExercisesSeconds: 120 });
    expect(request.defaultExercises?.map((item) => [item.order, item.supersetGroup, item.slots])).toEqual([
      [1, 1, undefined],
      [2, 1, undefined],
    ]);
    expect(request.defaultExercises?.[0]?.sets?.[0]).toMatchObject({ reps: 6, repsMax: 8, setNumber: 1 });
  });

  it('strips rest defaults and supersets after switching to AMRAP', () => {
    const base = draftOf(WorkoutFormat.Standard, [exercise('a', { supersetGroup: 1 }), exercise('b', { supersetGroup: 1 })]);
    const switched = switchFormat({ ...base, restBetweenSets: '90', restBetweenExercises: '60' }, WorkoutFormat.AMRAP);
    const request = buildUpdateRequest(switched, 2);
    expect(request.restBetweenSetsSeconds).toBeUndefined();
    expect(request.restBetweenExercisesSeconds).toBeUndefined();
    expect(request.defaultFormatConfig).toEqual({ timeCapSeconds: 720 });
    expect(request.defaultExercises?.every((item) => item.supersetGroup === undefined && item.slots === undefined)).toBe(true);
  });

  it('sends only the first set of a single-target format and slots only for EMOM and Tabata', () => {
    const two = exercise('a', {
      slots: [2, 1],
      sets: [
        { setNumber: 1, type: SetType.Normal, reps: 10 },
        { setNumber: 2, type: SetType.Normal, reps: 5 },
      ],
    });
    const emom = buildUpdateRequest(draftOf(WorkoutFormat.EMOM, [two], { intervalSeconds: 60, totalRounds: 10 }), 1);
    expect(emom.defaultExercises?.[0]?.slots).toEqual([1, 2]);
    expect(emom.defaultExercises?.[0]?.sets).toHaveLength(1);
    const tabata = buildUpdateRequest(draftOf(WorkoutFormat.Tabata, [two], { workSeconds: 20, restSeconds: 10, totalRounds: 8 }), 1);
    expect(tabata.defaultFormatConfig).toEqual({ workSeconds: 20, restSeconds: 10, totalRounds: 8 });
    expect(tabata.defaultExercises?.[0]?.slots).toEqual([1, 2]);
    const forTime = buildUpdateRequest(draftOf(WorkoutFormat.ForTime, [two], { timeCapSeconds: 1200 }), 1);
    expect(forTime.defaultExercises?.[0]?.slots).toBeUndefined();
  });

  it('writes a step target to the field its measure names', () => {
    const step = exercise('a', { movementType: MovementType.Distance, sets: [{ setNumber: 1, type: SetType.Normal, distanceMeters: 1000 }] });
    const request = buildUpdateRequest(draftOf(WorkoutFormat.ForTime, [step], { timeCapSeconds: 1200 }), 1);
    expect(request.defaultExercises?.[0]).toMatchObject({ movementType: 'Distance' });
    expect(request.defaultExercises?.[0]?.sets?.[0]).toMatchObject({ distanceMeters: 1000 });
  });

  it('drops the leftover reps of a step whose measure was switched away from Reps', () => {
    const base = draftOf(WorkoutFormat.ForTime, [exercise('a', { sets: [{ setNumber: 1, type: SetType.Normal, reps: 10 }] })], { timeCapSeconds: 1200 });
    const key = base.exercises[0]?.key ?? '';
    const setKey = base.exercises[0]?.sets[0]?.key ?? '';
    const asTime = patchSet(patchExercise(base, key, { movementType: MovementType.Time }), key, setKey, { durationSeconds: '90' });
    const timeSet = buildUpdateRequest(asTime, 1).defaultExercises?.[0]?.sets?.[0];
    expect(timeSet).toMatchObject({ durationSeconds: 90 });
    expect(timeSet?.reps).toBeUndefined();
    expect(timeSet?.repsMax).toBeUndefined();
    const asDistance = patchSet(patchExercise(base, key, { movementType: MovementType.Distance }), key, setKey, {
      distanceMeters: '400',
      durationSeconds: '90',
    });
    const distanceSet = buildUpdateRequest(asDistance, 1).defaultExercises?.[0]?.sets?.[0];
    expect(distanceSet).toMatchObject({ distanceMeters: 400 });
    expect(distanceSet?.reps).toBeUndefined();
    expect(distanceSet?.durationSeconds).toBeUndefined();
  });

  it('numbers exercises 1..n in list order regardless of the saved order values', () => {
    const draft = draftOf(WorkoutFormat.Standard, [exercise('a'), exercise('b'), exercise('c')]);
    const moved = moveExercise(draft, 2, 0);
    expect(buildUpdateRequest(moved, 1).defaultExercises?.map((item) => [item.order, item.exerciseExternalId])).toEqual([
      [1, 'e-c'],
      [2, 'e-a'],
      [3, 'e-b'],
    ]);
  });
});

describe('saved workouts with empty numbers', () => {
  it('opens JSON null numbers as empty fields that pass validation', () => {
    // The API sends null for unset numbers, although the generated types only say undefined.
    const saved: unknown = JSON.parse(
      JSON.stringify({
        ...workoutDetail({ defaultFormat: WorkoutFormat.Standard, defaultExercises: [exercise('a')] }),
        restBetweenSetsSeconds: null,
        restBetweenExercisesSeconds: null,
      }),
    );
    const withNullSet = saved as Parameters<typeof draftFromResponse>[0];
    const firstSet = withNullSet.defaultExercises?.[0]?.sets?.[0] as Record<string, unknown>;
    firstSet['weightKg'] = null;
    firstSet['repsMax'] = null;

    const draft = draftFromResponse(withNullSet);

    expect(draft.restBetweenSets).toBe('');
    expect(draft.restBetweenExercises).toBe('');
    expect(draft.exercises[0]?.sets[0]?.weightKg).toBe('');
    expect(draft.exercises[0]?.sets[0]?.repsMax).toBe('');
    expect(validateDraft(draft)).toEqual([]);
  });

  it('opens a JSON null goal as an empty field that is left out of the request', () => {
    const withNull = draftFromResponse({
      ...workoutDetail({ defaultFormat: WorkoutFormat.Tabata, defaultFormatConfig: { workSeconds: 20, restSeconds: 10, totalRounds: 8 } }),
      // The API sends null for an unset goal, although the generated type only says undefined.
      defaultExercises: [{ ...exercise('a', { slots: [1] }), goal: null as unknown as undefined }],
    });
    expect(withNull.exercises[0]?.goal).toBe('');
    expect(buildUpdateRequest(withNull, 1).defaultExercises?.[0]?.goal).toBeUndefined();
  });
});
