import { describe, expect, it } from 'vitest';
import { SetType, WorkoutFormat, type SessionExercise, type TrainingSession, type WorkoutTemplateResponse } from '@/api/generated';
import { editBlockRows } from '@/components/training/sessions/editor/sessionEditorModel';
import {
  addSession,
  copyDay,
  copyLastWeek,
  copySession,
  copyWeek,
  docFromDetail,
  duplicateWeek,
  planSessionRequest,
  sessionFromLibrary,
  validateDoc,
  workoutFromLibrary,
  type OpResult,
  type TemplateDoc,
  type WeeksDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import {
  buildCreateSessionRequest,
  copySessionToWeeks,
  draftFromSession,
  newBlockFromWorkout,
  sessionFromBlocks,
  type ExerciseIds,
} from '@/components/training/templates/editor/templateSessionAdapter';
import { patchExercise } from '@/components/training/workouts/editor/workoutEditorModel';
import { templateDetail } from '@/test/trainingTemplateEditor';

function planExercise(name: string, order: number, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    order,
    supersetGroup: 1,
    slots: [1, 3],
    goal: 'Max reps',
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8 }],
    ...overrides,
  };
}

/** A session holding all four plan fields, in a workout that inherits the session's format. */
const PLAN_SESSION: TrainingSession = {
  sessionId: 's-plan',
  name: 'Supersets',
  order: 1,
  workouts: [{ workoutId: 'w-1', order: 1, name: 'A', exercises: [planExercise('Press', 1), planExercise('Row', 2)] }],
  standaloneExercises: [planExercise('Curl', 2, { supersetGroup: undefined, slots: undefined, goal: undefined })],
};

const LIBRARY_WORKOUT: WorkoutTemplateResponse = {
  templateId: 'lw',
  name: 'Library supersets',
  defaultFormat: WorkoutFormat.Standard,
  defaultExercises: [planExercise('Dip', 1), planExercise('Chin', 2)],
};

interface PlanDoc extends WeeksDoc {
  startDate: string;
  targetWeightKg: number;
}

function planDoc(): PlanDoc {
  const base = docFromDetail(templateDetail());
  const doc: PlanDoc = { name: 'Plan', description: '', trainingDays: [1], weeks: base.weeks, startDate: '2027-01-04', targetWeightKg: 80 };
  return ok(addSession(doc, 1, 2, PLAN_SESSION));
}

function ok<D extends WeeksDoc>(result: OpResult<D>): D {
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result.doc;
}

/** The sessions of one day of one week. */
function sessionsOn(doc: WeeksDoc, weekNumber: number, dayOfWeek: number): TrainingSession[] {
  return doc.weeks.find((week) => week.weekNumber === weekNumber)?.days?.find((day) => day.dayOfWeek === dayOfWeek)?.sessions ?? [];
}

/** The four fields of every exercise, workouts first. */
function planFieldsOf(session: TrainingSession | undefined) {
  const exercises = [...(session?.workouts ?? []).flatMap((workout) => workout.exercises ?? []), ...(session?.standaloneExercises ?? [])];
  return exercises.map((exercise) => ({
    slots: exercise.slots,
    supersetGroup: exercise.supersetGroup,
    goal: exercise.goal,
    repsMax: exercise.sets?.map((set) => set.repsMax),
  }));
}

const KEPT = [
  { slots: [1, 3], supersetGroup: 1, goal: 'Max reps', repsMax: [8] },
  { slots: [1, 3], supersetGroup: 1, goal: 'Max reps', repsMax: [8] },
  { slots: undefined, supersetGroup: undefined, goal: undefined, repsMax: [8] },
];
const DROPPED = KEPT.map(() => ({ slots: undefined, supersetGroup: undefined, goal: undefined, repsMax: [undefined] }));

describe('copies of a session with plan fields', () => {
  const copies: [string, (doc: PlanDoc, planFields?: 'keep' | 'drop') => TrainingSession | undefined][] = [
    ['copySession', (doc, planFields) => sessionsOn(ok(copySession(doc, 's-plan', 2, 3, undefined, planFields)), 2, 3)[0]],
    ['copyWeek', (doc, planFields) => sessionsOn(ok(copyWeek(doc, 1, 2, 'replace', planFields)), 2, 2)[0]],
    ['copyLastWeek', (doc, planFields) => sessionsOn(ok(copyLastWeek(ok(copyWeek(doc, 1, 2, 'replace', 'keep')), false, planFields)), 3, 2)[0]],
    ['duplicateWeek', (doc, planFields) => sessionsOn(ok(duplicateWeek(doc, 1, planFields)), 2, 2)[0]],
    ['copyDay', (doc, planFields) => sessionsOn(copyDay(doc, 2, 4, 'copy', planFields).doc, 1, 4)[0]],
    ['copySessionToWeeks', (doc, planFields) => sessionsOn(copySessionToWeeks(doc, 's-plan', [2], planFields).doc, 2, 2)[0]],
  ];

  it.each(copies)('%s keeps them in keep mode', (_, copy) => {
    expect(planFieldsOf(copy(planDoc(), 'keep'))).toEqual(KEPT);
  });

  it.each(copies)('%s drops them by default', (_, copy) => {
    expect(planFieldsOf(copy(planDoc()))).toEqual(DROPPED);
  });

  it('keeps the other fields of a plan document', () => {
    const doc = ok(duplicateWeek(planDoc(), 1, 'keep'));
    expect([doc.startDate, doc.targetWeightKg]).toEqual(['2027-01-04', 80]);
  });
});

describe('library content', () => {
  it('keeps supersets and ranges in keep mode', () => {
    const workout = workoutFromLibrary(LIBRARY_WORKOUT, 1, 'keep');
    expect(planFieldsOf({ workouts: [workout] })).toEqual(KEPT.slice(0, 2));
    const session = sessionFromLibrary({ workouts: [LIBRARY_AS_WORKOUT], standaloneExercises: [] }, 'keep');
    expect(planFieldsOf(session)).toEqual(KEPT.slice(0, 2));
  });

  it('drops them by default', () => {
    expect(planFieldsOf({ workouts: [workoutFromLibrary(LIBRARY_WORKOUT)] })).toEqual(DROPPED.slice(0, 2));
    expect(planFieldsOf(sessionFromLibrary({ workouts: [LIBRARY_AS_WORKOUT] }))).toEqual(DROPPED.slice(0, 2));
  });

  it('keeps them on a block added to a session, only in keep mode', () => {
    for (const [planFields, expected] of [
      ['keep', KEPT.slice(0, 2)],
      ['drop', DROPPED.slice(0, 2)],
    ] as const) {
      const ids: ExerciseIds = new Map();
      const block = newBlockFromWorkout(LIBRARY_WORKOUT, ids, planFields);
      const written = sessionFromBlocks({ workouts: [], standaloneExercises: [] }, [block], ids, planFields);
      expect(planFieldsOf(written)).toEqual(expected);
    }
  });
});

const LIBRARY_AS_WORKOUT = { workoutId: 'x', order: 1, name: 'L', exercises: LIBRARY_WORKOUT.defaultExercises };

describe('editing a session with plan fields', () => {
  function editNote(planFields: 'keep' | 'drop', session: TrainingSession = PLAN_SESSION): TrainingSession {
    const ids: ExerciseIds = new Map();
    const draft = draftFromSession(session, ids, planFields);
    const first = draft.blocks[0];
    const next = editBlockRows(draft, first?.key ?? '', (view) => patchExercise(view, first?.exercises[0]?.key ?? '', { notes: 'Slow' }), planFields);
    return sessionFromBlocks(session, next.blocks, ids, planFields);
  }

  it('keeps the four fields when another field changes', () => {
    const written = editNote('keep');
    expect(planFieldsOf(written)).toEqual(KEPT);
    expect(written.workouts?.[0]?.exercises?.[0]?.notes).toBe('Slow');
  });

  it('drops them by default', () => {
    expect(planFieldsOf(editNote('drop'))).toEqual(DROPPED);
  });

  it('leaves an inherited workout format empty in keep mode', () => {
    const inheriting: TrainingSession = { ...PLAN_SESSION, format: WorkoutFormat.Tabata, formatConfig: { workSeconds: 20 } };
    const kept = editNote('keep', inheriting);
    expect(kept.workouts?.[0]?.format).toBeUndefined();
    expect(kept.workouts?.[0]?.formatConfig).toBeUndefined();
    // Drop mode keeps writing the resolved format, as before.
    expect(editNote('drop', inheriting).workouts?.[0]?.format).toBe(WorkoutFormat.Tabata);
  });
});

describe('planSessionRequest', () => {
  it('sends the four fields and no allExercises', () => {
    const request = planSessionRequest({ ...PLAN_SESSION, allExercises: [] });
    expect(planFieldsOf(request as TrainingSession)).toEqual(KEPT);
    expect(request).not.toHaveProperty('allExercises');
  });
});

describe('save to my sessions', () => {
  it('strips all four fields, which the library refuses', () => {
    const request = buildCreateSessionRequest(PLAN_SESSION);
    expect(planFieldsOf(request)).toEqual(DROPPED);
    expect(JSON.stringify(request)).not.toMatch(/slots|supersetGroup|goal|repsMax/);
    expect(request.workouts?.[0]?.exercises?.[0]?.exerciseName).toBe('Press');
    // The plan's own session is left as it was.
    expect(planFieldsOf(PLAN_SESSION)).toEqual(KEPT);
  });
});

describe('validateDoc with rep ranges', () => {
  function docWithSet(reps: number | undefined, repsMax: number): TemplateDoc {
    const session: TrainingSession = {
      ...PLAN_SESSION,
      workouts: [],
      standaloneExercises: [planExercise('Curl', 1, { slots: undefined, sets: [{ setNumber: 1, type: SetType.Normal, reps, repsMax }] })],
    };
    return ok(addSession(docFromDetail(templateDetail()), 1, 2, session));
  }
  const keys = (doc: TemplateDoc) => validateDoc(doc, 'keep').map((issue) => issue.messageKey);

  it.each([
    [8, 8],
    [8, 6],
    [undefined, 8],
  ])('refuses %s to %s in keep mode', (reps, repsMax) => {
    expect(keys(docWithSet(reps, repsMax))).toEqual(['trainingTemplates.editor.errors.repRange']);
  });

  it('accepts a range that goes up', () => {
    expect(keys(docWithSet(6, 8))).toEqual([]);
  });

  it('does not check ranges by default, where they are never sent', () => {
    expect(validateDoc(docWithSet(8, 6))).toEqual([]);
  });
});

describe('editing a single-set block that holds several sets', () => {
  const sets = [1, 2, 3].map((setNumber) => ({ setNumber, type: SetType.Normal, reps: 5 }));

  /** Sets sent back after a note is changed on a block of `format`. */
  function setsAfterEdit(format: WorkoutFormat, planFields: 'keep' | 'drop') {
    const session: TrainingSession = {
      sessionId: 's',
      name: 'S',
      order: 1,
      workouts: [{ workoutId: 'w', order: 1, name: 'A', format, exercises: [planExercise('Press', 1, { sets })] }],
      standaloneExercises: [],
    };
    const ids: ExerciseIds = new Map();
    const draft = draftFromSession(session, ids, planFields);
    const block = draft.blocks[0];
    const next = editBlockRows(draft, block?.key ?? '', (view) => patchExercise(view, block?.exercises[0]?.key ?? '', { notes: 'x' }), planFields);
    return sessionFromBlocks(session, next.blocks, ids, planFields).workouts?.[0]?.exercises?.[0]?.sets;
  }

  it.each([WorkoutFormat.EMOM, WorkoutFormat.Tabata])('keeps them all for %s in keep mode', (format) => {
    expect(setsAfterEdit(format, 'keep')).toHaveLength(3);
  });

  it('keeps one in drop mode, as before', () => {
    expect(setsAfterEdit(WorkoutFormat.EMOM, 'drop')).toHaveLength(1);
  });

  it('keeps one for a circuit, which the server limits to one', () => {
    const circuit: TrainingSession = {
      sessionId: 's',
      name: 'S',
      order: 1,
      workouts: [
        {
          workoutId: 'w',
          order: 1,
          name: 'A',
          format: WorkoutFormat.Standard,
          formatConfig: { totalRounds: 3 },
          exercises: [planExercise('Press', 1, { sets })],
        },
      ],
      standaloneExercises: [],
    };
    const ids: ExerciseIds = new Map();
    const draft = draftFromSession(circuit, ids, 'keep');
    const written = sessionFromBlocks(circuit, draft.blocks, ids, 'keep');
    expect(written.workouts?.[0]?.exercises?.[0]?.sets).toHaveLength(1);
  });
});
