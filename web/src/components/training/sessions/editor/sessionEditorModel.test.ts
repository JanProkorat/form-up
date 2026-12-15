import { describe, expect, it } from 'vitest';
import {
  LibraryVisibility,
  MovementType,
  SetType,
  WorkoutFormat,
  WorkoutScoring,
  type SessionExercise,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import {
  addBlock,
  blockFromExercise,
  blockFromWorkout,
  blockLetter,
  buildUpdateRequest,
  draftFromDetail,
  editBlockRows,
  editorReducer,
  estimateMinutes,
  initialState,
  moveBlock,
  validateSession,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';
import { removeExercise } from '@/components/training/workouts/editor/workoutEditorModel';
import { sessionDetail } from '@/test/msw/sessions';
import { workoutDetail } from '@/test/msw/workouts';

function exercise(name: string, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, weightKg: 80 }],
    ...overrides,
  };
}

/** A workout the way the workout editor stores an EMOM: slots, goal, superset and a rep range on its rows. */
function richWorkout(): WorkoutTemplateResponse {
  return workoutDetail({
    templateId: 'b0000000-0000-4000-8000-0000000000aa',
    name: 'Swing EMOM',
    defaultFormat: WorkoutFormat.EMOM,
    defaultFormatConfig: { intervalSeconds: 60, totalRounds: 10 },
    defaultExercises: [
      exercise('Swing', {
        order: 1,
        slots: [1, 3],
        goal: 'Max reps',
        supersetGroup: 1,
        sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, repsMax: 10, weightKg: 24 }],
      }),
      exercise('Burpee', { order: 2, slots: [2], supersetGroup: 1 }),
    ],
  });
}

function draftOf(overrides: Partial<Parameters<typeof sessionDetail>[0]> = {}): SessionDraft {
  return draftFromDetail(sessionDetail(overrides));
}

describe('copying a workout into a block', () => {
  it('strips slots, goal, superset group and rep ranges, which a session refuses', () => {
    const block = blockFromWorkout(richWorkout());
    for (const row of block.exercises) {
      expect(row.slots).toEqual([]);
      expect(row.goal).toBe('');
      expect(row.supersetGroup).toBeNull();
      for (const set of row.sets) {
        expect(set.repsMax).toBe('');
      }
    }
    expect(block.exercises[0]?.sets[0]?.reps).toBe('8');

    const request = buildUpdateRequest(addBlock(draftOf(), block), 1);
    const sent = request.workouts?.[0]?.exercises ?? [];
    expect(sent).toHaveLength(2);
    for (const row of sent) {
      expect(row).not.toHaveProperty('slots');
      expect(row).not.toHaveProperty('goal');
      expect(row).not.toHaveProperty('supersetGroup');
      for (const set of row.sets ?? []) {
        expect(set).not.toHaveProperty('repsMax');
      }
    }
  });

  it('links the block to the source workout and keeps the format numbers as they were', () => {
    const block = blockFromWorkout(richWorkout());
    expect(block.source).toEqual({ sourceWorkoutId: 'b0000000-0000-4000-8000-0000000000aa', sourceWorkoutName: 'Swing EMOM', isChanged: false });
    expect(block.format).toBe(WorkoutFormat.EMOM);
    const request = buildUpdateRequest(addBlock(draftOf(), block), 1);
    expect(request.workouts?.[0]?.formatConfig).toEqual({ intervalSeconds: 60, totalRounds: 10 });
    expect(request.workoutSources).toEqual([{ workoutId: block.workoutId, sourceWorkoutId: 'b0000000-0000-4000-8000-0000000000aa' }]);
  });

  it('keeps a Sets & reps circuit config through the copy and the save, and sends one set per exercise', () => {
    const config = { totalRounds: 3, restBetweenRoundsSeconds: 60, scoring: WorkoutScoring.Sets };
    const block = blockFromWorkout(
      workoutDetail({
        name: 'Kettlebell circuit',
        defaultFormat: WorkoutFormat.Standard,
        defaultFormatConfig: config,
        defaultExercises: [exercise('Swing', { order: 1 }), exercise('Squat', { order: 2 })],
      }),
    );
    expect(block.formatConfig).toEqual(config);

    const request = buildUpdateRequest(addBlock(draftOf(), block), 1);
    expect(request.workouts?.[0]?.formatConfig).toEqual(config);
    expect(request.workouts?.[0]?.exercises?.map((row) => row.sets?.length)).toEqual([1, 1]);
  });

  it('sends a plain Standard workout without a config as before', () => {
    const block = blockFromWorkout(workoutDetail({ defaultFormat: WorkoutFormat.Standard, defaultFormatConfig: undefined }));
    expect(buildUpdateRequest(addBlock(draftOf(), block), 1).workouts?.[0]?.formatConfig).toBeUndefined();
  });

  it('shows a saved circuit block as one target per round in the row editor', () => {
    const detail = sessionDetail({
      workouts: [
        {
          workoutId: 'w1',
          order: 1,
          name: 'Circuit',
          format: WorkoutFormat.Standard,
          formatConfig: { totalRounds: 4 },
          exercises: [exercise('Swing', { order: 1 })],
        },
      ],
    });
    const draft = draftFromDetail(detail);
    expect(draft.blocks[0]?.formatConfig).toEqual({ totalRounds: 4 });
    expect(buildUpdateRequest(draft, 1).workouts?.[0]?.formatConfig).toEqual({ totalRounds: 4 });
  });

  it('falls back to Sets & reps for a format name it does not know', () => {
    const block = blockFromWorkout(workoutDetail({ defaultFormat: 'Mystery', defaultFormatConfig: { timeCapSeconds: 60 } }));
    expect(block.format).toBe(WorkoutFormat.Standard);
    expect(block.formatConfig).toBeUndefined();
  });
});

describe('block order and letters', () => {
  it('letters blocks A, B, C and carries on past Z', () => {
    expect([0, 1, 2, 25, 26, 27, 51, 52].map(blockLetter)).toEqual(['A', 'B', 'C', 'Z', 'AA', 'AB', 'AZ', 'BA']);
  });

  it('numbers workouts and standalone exercises in one sequence from 1', () => {
    let draft = draftOf();
    draft = addBlock(draft, blockFromWorkout(richWorkout()));
    draft = addBlock(draft, blockFromExercise({ exerciseId: 'e-plank', name: 'Plank' }));
    draft = addBlock(draft, blockFromWorkout(workoutDetail({ name: 'Finisher', defaultExercises: [exercise('Bike', { order: 1 })] })));
    const request = buildUpdateRequest(draft, 1);
    expect(request.workouts?.map((workout) => [workout.name, workout.order])).toEqual([
      ['Swing EMOM', 1],
      ['Finisher', 3],
    ]);
    expect(request.standaloneExercises?.map((row) => [row.exerciseName, row.order])).toEqual([['Plank', 2]]);
  });

  it('renumbers after a move and a removal, and keeps the rows of a workout in their own sequence', () => {
    let draft = draftOf();
    draft = addBlock(draft, blockFromWorkout(richWorkout()));
    draft = addBlock(draft, blockFromExercise({ exerciseId: 'e-plank', name: 'Plank' }));
    draft = moveBlock(draft, 1, 0);
    let request = buildUpdateRequest(draft, 1);
    expect(request.standaloneExercises?.[0]?.order).toBe(1);
    expect(request.workouts?.[0]?.order).toBe(2);
    expect(request.workouts?.[0]?.exercises?.map((row) => row.order)).toEqual([1, 2]);

    draft = { ...draft, blocks: draft.blocks.slice(1) };
    request = buildUpdateRequest(draft, 1);
    expect(request.workouts?.[0]?.order).toBe(1);
    expect(request.standaloneExercises).toEqual([]);
  });

  it('puts a saved session back in its merged order, workouts before standalone exercises on a tie', () => {
    const draft = draftOf({
      workouts: [{ workoutId: 'w1', order: 2, name: 'Conditioning', exercises: [exercise('Swing', { order: 1 })] }],
      standaloneExercises: [exercise('Plank', { order: 1 }), exercise('Row', { order: 2 })],
    });
    expect(draft.blocks.map((block) => block.name)).toEqual(['Plank', 'Conditioning', 'Row']);
  });
});

describe('buildUpdateRequest', () => {
  it('sends back what the editor does not edit and never sends allExercises', () => {
    const detail = sessionDetail({
      name: 'Full body C',
      visibility: LibraryVisibility.Public,
      localizedNames: { cs: 'Celé tělo C', en: 'Full body C' },
      format: WorkoutFormat.AMRAP,
      formatConfig: { timeCapSeconds: 600 },
      workouts: [
        {
          workoutId: 'w1',
          order: 1,
          name: 'Strength',
          format: WorkoutFormat.Standard,
          exercises: [exercise('Squat', { order: 1, restSeconds: 120 }), exercise('Copy row', { order: 2, exerciseExternalId: 'copy-1' })],
        },
      ],
      workoutSources: [{ workoutId: 'w1', sourceWorkoutId: 'b0000000-0000-4000-8000-000000000001', sourceWorkoutName: 'Lower', isChanged: true }],
      exerciseCopies: [{ copyId: 'copy-1', name: 'Copy row' }],
      allExercises: [exercise('Squat'), exercise('Copy row')],
      version: 7,
    });
    const request = buildUpdateRequest(draftFromDetail(detail), 7);
    expect(request).not.toHaveProperty('allExercises');
    expect(request).not.toHaveProperty('exerciseCopies');
    expect(request.visibility).toBe(LibraryVisibility.Public);
    expect(request.localizedNames).toEqual({ cs: 'Celé tělo C', en: 'Full body C' });
    expect(request.format).toBe(WorkoutFormat.AMRAP);
    expect(request.formatConfig).toEqual({ timeCapSeconds: 600 });
    expect(request.version).toBe(7);
    expect(request.workoutSources).toEqual([{ workoutId: 'w1', sourceWorkoutId: 'b0000000-0000-4000-8000-000000000001' }]);
    const rows = request.workouts?.[0]?.exercises ?? [];
    expect(rows.map((row) => row.exerciseExternalId)).toEqual(['e-Squat', 'copy-1']);
    expect(rows[0]?.restSeconds).toBe(120);
  });

  it('leaves the override out once it is cleared, and sends it while it is set', () => {
    const draft = draftOf({ estimatedDurationMinutes: 50 });
    expect(draft.estimatedMinutes).toBe('50');
    expect(buildUpdateRequest(draft, 1).estimatedDurationMinutes).toBe(50);
    const cleared = { ...draft, estimatedMinutes: '' };
    expect(JSON.parse(JSON.stringify(buildUpdateRequest(cleared, 1)))).not.toHaveProperty('estimatedDurationMinutes');
  });

  it('keeps the link of an untouched block and drops the one of a block without a source', () => {
    const draft = draftOf({
      workouts: [
        { workoutId: 'w1', order: 1, name: 'Linked', exercises: [exercise('A', { order: 1 })] },
        { workoutId: 'w2', order: 2, name: 'Unlinked', exercises: [exercise('B', { order: 1 })] },
      ],
      workoutSources: [
        { workoutId: 'w1', sourceWorkoutId: 'b0000000-0000-4000-8000-000000000001', sourceWorkoutName: 'Src', isChanged: false },
        { workoutId: 'w2', sourceWorkoutName: 'Gone', isChanged: false },
      ],
    });
    expect(buildUpdateRequest(draft, 1).workoutSources).toEqual([{ workoutId: 'w1', sourceWorkoutId: 'b0000000-0000-4000-8000-000000000001' }]);
  });
});

describe('the session note', () => {
  it('opens as the saved note, or empty when the session has none', () => {
    expect(draftOf({ notes: 'Warm up first' }).notes).toBe('Warm up first');
    expect(draftOf().notes).toBe('');
  });

  it('is sent trimmed on a save, and left out when blank so the replace clears it', () => {
    const draft = draftOf({ notes: 'Warm up first' });
    expect(buildUpdateRequest({ ...draft, notes: '  Keep it light \n' }, 1).notes).toBe('Keep it light');
    expect(buildUpdateRequest(draft, 1).notes).toBe('Warm up first');
    expect(buildUpdateRequest({ ...draft, notes: '   ' }, 1).notes).toBeUndefined();
  });

  it('is refused past 1000 characters', () => {
    expect(validateSession({ ...draftOf(), notes: 'a'.repeat(1000) })).toEqual([]);
    expect(validateSession({ ...draftOf(), notes: 'a'.repeat(1001) })).toEqual([
      { path: 'notes', messageKey: 'sessionsPage.editor.validation.notesTooLong' },
    ]);
  });
});

describe('editing a block', () => {
  it('drops a standalone-exercise block when its exercise is removed', () => {
    const draft = addBlock(draftOf(), blockFromExercise({ exerciseId: 'e-plank', name: 'Plank' }));
    const block = draft.blocks[0];
    const key = block?.exercises[0]?.key ?? '';
    const next = editBlockRows(draft, block?.key ?? '', (view) => removeExercise(view, key));
    expect(next.blocks).toEqual([]);
  });

  it('never lets a superset, slot or goal survive an edit', () => {
    const draft = addBlock(draftOf(), blockFromWorkout(richWorkout()));
    const block = draft.blocks[0];
    const next = editBlockRows(draft, block?.key ?? '', (view) => ({
      ...view,
      exercises: view.exercises.map((row) => ({ ...row, slots: [1], goal: 'x', supersetGroup: 1 })),
    }));
    for (const row of next.blocks[0]?.exercises ?? []) {
      expect(row.slots).toEqual([]);
      expect(row.goal).toBe('');
      expect(row.supersetGroup).toBeNull();
    }
  });
});

describe('estimate', () => {
  it('uses the format numbers when a block has them and the sets otherwise, rounded up', () => {
    const amrap = blockFromWorkout(workoutDetail({ defaultFormat: WorkoutFormat.AMRAP, defaultFormatConfig: { timeCapSeconds: 720 }, defaultExercises: [] }));
    const sets = blockFromExercise({ exerciseId: 'e-plank', name: 'Plank' });
    // Three sets of 45 s work and 60 s rest: 315 s, so 6 minutes with the 12 from the AMRAP.
    expect(estimateMinutes([amrap])).toBe(12);
    expect(estimateMinutes([amrap, sets])).toBe(18);
  });
});

describe('validateSession', () => {
  it('asks for a name and a whole-number override', () => {
    const draft: SessionDraft = { ...draftOf(), name: ' ', estimatedMinutes: '4.5' };
    expect(validateSession(draft).map((issue) => issue.path)).toEqual(['name', 'estimatedMinutes']);
    expect(validateSession({ ...draftOf(), estimatedMinutes: '' })).toEqual([]);
  });
});

describe('undo and redo', () => {
  it('steps back and forth, merges typing into one step and clears redo on a new edit', () => {
    let state = initialState(draftOf({ name: 'A' }));
    const rename = (name: string) => (doc: SessionDraft) => ({ ...doc, name });
    state = editorReducer(state, { type: 'edit', update: rename('Ab'), coalesceKey: 'name' });
    state = editorReducer(state, { type: 'edit', update: rename('Abc'), coalesceKey: 'name' });
    expect(state.past).toHaveLength(1);
    state = editorReducer(state, { type: 'undo' });
    expect(state.doc.name).toBe('A');
    state = editorReducer(state, { type: 'redo' });
    expect(state.doc.name).toBe('Abc');
    state = editorReducer(state, { type: 'undo' });
    state = editorReducer(state, { type: 'edit', update: rename('Z'), coalesceKey: null });
    expect(state.future).toEqual([]);
  });

  it('adopts the server copy after a save only if nothing changed meanwhile', () => {
    const state = initialState(draftOf({ name: 'A' }));
    const edited = editorReducer(state, { type: 'edit', update: (doc) => ({ ...doc, name: 'B' }), coalesceKey: null });
    const server = draftOf({ name: 'B', version: 2 });
    const settled = editorReducer(edited, { type: 'saved', baseline: server, sent: edited.doc });
    expect(settled.doc).toBe(server);
    const later = editorReducer(edited, { type: 'edit', update: (doc) => ({ ...doc, name: 'C' }), coalesceKey: null });
    const kept = editorReducer(later, { type: 'saved', baseline: server, sent: edited.doc });
    expect(kept.doc.name).toBe('C');
  });
});
