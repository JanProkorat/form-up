import { describe, expect, it } from 'vitest';
import { MovementType, SetType, WorkoutFormat, WorkoutScoring, type SessionExercise } from '@/api/generated';
import {
  addExercise,
  addSet,
  applyPreset,
  buildUpdateRequest,
  circuitMinutes,
  copyIdsOf,
  draftFromResponse,
  linkWithPrevious,
  moveExercise,
  patchExercise,
  patchSet,
  removeExercise,
  repairSupersets,
  setFormatField,
  setScoring,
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
import { WORKOUT_PRESETS, type WorkoutPresetId } from '@/components/training/workouts/workoutPresets';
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

const threeSets: SessionExercise['sets'] = [
  { setNumber: 1, type: SetType.Normal, reps: 8, weightKg: 40 },
  { setNumber: 2, type: SetType.Normal, reps: 8, weightKg: 40 },
  { setNumber: 3, type: SetType.Normal, reps: 8, weightKg: 40 },
];

describe('rounds and circuits', () => {
  const standard = () => ({
    ...draftOf(WorkoutFormat.Standard, [exercise('a', { sets: threeSets }), exercise('b', { sets: threeSets })]),
    restBetweenSets: '90',
    restBetweenExercises: '15',
  });

  it('collapses each exercise to its first set and drops rest between sets when rounds go from 1 to 3', () => {
    const circuit = setFormatField(standard(), 'rounds', '3');
    expect(circuit.exercises.map((item) => item.sets.length)).toEqual([1, 1]);
    expect(circuit.restBetweenSets).toBe('');

    const request = buildUpdateRequest(circuit, 4);
    expect(request.defaultFormatConfig).toEqual({ totalRounds: 3 });
    expect(request.restBetweenSetsSeconds).toBeUndefined();
    expect(request.restBetweenExercisesSeconds).toBe(15);
    expect(request.defaultExercises?.map((item) => item.sets?.length)).toEqual([1, 1]);
    expect(request.defaultExercises?.[0]?.sets?.[0]).toMatchObject({ reps: 8, weightKg: 40 });
  });

  it('invents no sets when the rounds go back to 1', () => {
    const back = setFormatField(setFormatField(standard(), 'rounds', '3'), 'rounds', '1');
    expect(back.exercises.map((item) => item.sets.length)).toEqual([1, 1]);
    expect(back.restBetweenSets).toBe('');
    expect(buildUpdateRequest(back, 1).defaultExercises?.map((item) => item.sets?.length)).toEqual([1, 1]);
  });

  it('never sends rest between sets or extra sets for a circuit, even from a draft that still holds them', () => {
    const request = buildUpdateRequest({ ...standard(), fields: { ...standard().fields, rounds: '2' } }, 1);
    expect(request.restBetweenSetsSeconds).toBeUndefined();
    expect(request.defaultExercises?.map((item) => item.sets?.length)).toEqual([1, 1]);
  });

  it('drops the rest between rounds from the request when the rounds go from 3 to 1', () => {
    const draft = draftOf(WorkoutFormat.ForTime, [exercise('a')], { totalRounds: 3, restBetweenRoundsSeconds: 60 });
    expect(buildUpdateRequest(draft, 1).defaultFormatConfig).toEqual({ totalRounds: 3, restBetweenRoundsSeconds: 60 });
    expect(buildUpdateRequest(setFormatField(draft, 'rounds', '1'), 1).defaultFormatConfig).toEqual({ totalRounds: 1 });
  });

  it('adds a new exercise to a circuit with one target, not three sets', () => {
    const circuit = setFormatField(draftOf(WorkoutFormat.Standard, []), 'rounds', '2');
    expect(addExercise(circuit, { exerciseId: 'e-1', name: 'Squat' }).exercises[0]?.sets).toHaveLength(1);
  });

  it('counts a circuit as rounds x exercises sets and estimates its length', () => {
    const circuit = {
      ...setFormatField(standard(), 'rounds', '4'),
      fields: { ...standard().fields, rounds: '4', restBetweenRounds: '90' },
    };
    expect(summarize(circuit)).toMatchObject({ rounds: 4, exercises: 2, sets: 8 });
    // 8 reps x 3 s per exercise, 15 s between the two, 90 s between rounds: (48 + 15) x 4 + 270 s = 9 min.
    expect(circuitMinutes(circuit)).toBe(9);
  });
});

describe('client records in the editor', () => {
  it('resets the scoring to the format default when the new format does not allow it', () => {
    const sets = setScoring(draftOf(WorkoutFormat.Standard, []), WorkoutScoring.Sets);
    expect(switchFormat(sets, WorkoutFormat.AMRAP).scoring).toBeNull();
    expect(switchFormat(sets, WorkoutFormat.ForTime).scoring).toBeNull();
    expect(switchFormat(setScoring(sets, WorkoutScoring.Time), WorkoutFormat.ForTime).scoring).toBe(WorkoutScoring.Time);
    expect(switchFormat(setScoring(sets, WorkoutScoring.None), WorkoutFormat.EMOM).scoring).toBe(WorkoutScoring.None);
  });

  it('sends a stored scoring and never writes the default for a workout that has none', () => {
    const none = draftOf(WorkoutFormat.ForTime, [exercise('a')], { timeCapSeconds: 600 });
    expect(none.scoring).toBeNull();
    expect(buildUpdateRequest(none, 1).defaultFormatConfig).toEqual({ timeCapSeconds: 600 });
    const picked = setScoring(none, WorkoutScoring.RoundsAndReps);
    expect(buildUpdateRequest(picked, 1).defaultFormatConfig).toEqual({ timeCapSeconds: 600, scoring: 'RoundsAndReps' });
    expect(draftOf(WorkoutFormat.ForTime, [], { timeCapSeconds: 600, scoring: WorkoutScoring.None }).scoring).toBe(WorkoutScoring.None);
  });
});

describe('applying a preset', () => {
  function presetOf(id: WorkoutPresetId) {
    const preset = WORKOUT_PRESETS.find((candidate) => candidate.id === id);
    if (!preset) {
      throw new Error(`no preset ${id}`);
    }
    return preset;
  }

  const apply = (id: WorkoutPresetId) => {
    const from = { ...draftOf(WorkoutFormat.Standard, [exercise('a', { sets: threeSets })]), restBetweenSets: '90' };
    return buildUpdateRequest(applyPreset(from, presetOf(id)), 2);
  };

  it('fills format, numbers, rest between exercises and scoring, and keeps the exercises', () => {
    const circuit = apply('circuit');
    expect(circuit).toMatchObject({ defaultFormat: 'Standard', restBetweenExercisesSeconds: 15 });
    expect(circuit.defaultFormatConfig).toEqual({ totalRounds: 3, restBetweenRoundsSeconds: 60, scoring: 'Sets' });
    expect(circuit.restBetweenSetsSeconds).toBeUndefined();
    expect(circuit.defaultExercises?.[0]?.sets).toHaveLength(1);

    const roundsNoScore = apply('roundsNoScore');
    expect(roundsNoScore.defaultFormat).toBe('ForTime');
    expect(roundsNoScore.defaultFormatConfig).toEqual({ totalRounds: 3, scoring: 'None' });
    expect(roundsNoScore.restBetweenExercisesSeconds).toBeUndefined();
    expect(roundsNoScore.defaultExercises).toHaveLength(1);

    expect(apply('forTime').defaultFormatConfig).toEqual({ totalRounds: 1, timeCapSeconds: 1200, scoring: 'Time' });
    expect(apply('amrap').defaultFormatConfig).toEqual({ timeCapSeconds: 720, scoring: 'RoundsAndReps' });
    expect(apply('emom').defaultFormatConfig).toEqual({ intervalSeconds: 60, totalRounds: 10, scoring: 'RepsPerRound' });
  });

  it('leaves everything editable afterwards', () => {
    const applied = applyPreset(draftOf(WorkoutFormat.Standard, []), presetOf('forTime'));
    const edited = setFormatField(applied, 'timeCap', '8');
    expect(buildUpdateRequest(edited, 1).defaultFormatConfig).toEqual({ totalRounds: 1, timeCapSeconds: 480, scoring: 'Time' });
  });
});

describe('validation of the setup numbers', () => {
  it('refuses an AMRAP without a cap and rounds outside 1 to 50, with translated message keys', () => {
    const amrap = { ...draftOf(WorkoutFormat.AMRAP, [], { timeCapSeconds: 720 }) };
    expect(validateDraft(setFormatField(amrap, 'timeCap', ''))).toEqual([
      { path: 'field:timeCap', messageKey: 'workoutsPage.editor.validation.fieldInvalid' },
    ]);
    const forTime = draftOf(WorkoutFormat.ForTime, [], { timeCapSeconds: 600 });
    expect(validateDraft(setFormatField(forTime, 'rounds', '51'))).toEqual([
      { path: 'field:rounds', messageKey: 'workoutsPage.setup.validation.rounds' },
    ]);
    expect(validateDraft(setFormatField(forTime, 'rounds', '50'))).toEqual([]);
  });

  it('allows an empty cap on For time and Sets & reps', () => {
    expect(validateDraft(draftOf(WorkoutFormat.ForTime, []))).toEqual([]);
    expect(validateDraft(draftOf(WorkoutFormat.Standard, []))).toEqual([]);
  });
});

describe('old workouts open unchanged and save byte-identical', () => {
  const sent = (draft: WorkoutDraft) => buildUpdateRequest(draft, 1);

  it('Sets & reps with no config sends no config and keeps its rest defaults', () => {
    const draft = draftFromResponse(
      workoutDetail({ defaultFormat: WorkoutFormat.Standard, defaultFormatConfig: undefined, restBetweenSetsSeconds: 90, defaultExercises: [exercise('a', { sets: threeSets })] }),
    );
    const request = sent(draft);
    expect(request.defaultFormatConfig).toBeUndefined();
    expect(request.restBetweenSetsSeconds).toBe(90);
    expect(request.defaultExercises?.[0]?.sets).toHaveLength(3);
    expect(draft.scoring).toBeNull();
  });

  it('keeps a saved config exactly, adding no scoring, rounds or rest between rounds', () => {
    const configs = [
      { format: WorkoutFormat.ForTime, config: { timeCapSeconds: 1200 } },
      { format: WorkoutFormat.AMRAP, config: { timeCapSeconds: 720 } },
      { format: WorkoutFormat.EMOM, config: { intervalSeconds: 60, totalRounds: 10 } },
      { format: WorkoutFormat.Tabata, config: { workSeconds: 20, restSeconds: 10, totalRounds: 8 } },
    ];
    for (const { format, config } of configs) {
      const request = sent(draftOf(format, [], config));
      expect(JSON.stringify(request.defaultFormatConfig)).toBe(JSON.stringify(config));
    }
  });

  it('does not fill a For time workout without a cap with 20 minutes', () => {
    expect(sent(draftOf(WorkoutFormat.ForTime, [], undefined)).defaultFormatConfig).toBeUndefined();
    expect(sent(draftFromResponse(workoutDetail({ defaultFormat: WorkoutFormat.ForTime, defaultFormatConfig: undefined }))).defaultFormatConfig).toBeUndefined();
  });

  it('round-trips a saved circuit with its scoring', () => {
    const config = { totalRounds: 3, restBetweenRoundsSeconds: 60, scoring: WorkoutScoring.Sets };
    const draft = draftOf(WorkoutFormat.Standard, [exercise('a')], config);
    expect(draft.fields.rounds).toBe('3');
    expect(draft.scoring).toBe(WorkoutScoring.Sets);
    expect(sent(draft).defaultFormatConfig).toEqual(config);
  });
});
