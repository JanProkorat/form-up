import { describe, expect, it } from 'vitest';
import { LibraryVisibility, MovementType, SetType, WorkoutFormat, type TrainingSession, type WorkoutTemplateResponse } from '@/api/generated';
import { planDrop } from '@/components/training/templates/editor/template-editor-drag';
import {
  MAX_SESSIONS_PER_WEEK,
  MAX_WEEKS,
  addSession,
  addWeek,
  addWorkoutToSession,
  buildUpdateRequest,
  copySession,
  dayOf,
  docFromDetail,
  editorReducer,
  infoWeek,
  initialState,
  locateSession,
  moveSession,
  nextFreeDay,
  sessionFromLibrary,
  sessionFromWorkout,
  sessionMinutes,
  toggleTrainingDay,
  validateDoc,
  weekAverageMinutes,
  weekBodyParts,
  weekDayCount,
  weekLoad,
  weekSessionCount,
  workoutFromLibrary,
  type OpResult,
  type TemplateDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import { exercise, session, templateDetail } from '@/test/trainingTemplateEditor';

function doc(): TemplateDoc {
  return docFromDetail(templateDetail());
}

function ok(result: OpResult): TemplateDoc {
  if (!result.ok) {
    throw new Error(`refused: ${result.reason}`);
  }
  return result.doc;
}

function namesOn(source: TemplateDoc, weekNumber: number, dayOfWeek: number): string[] {
  const week = source.weeks.find((candidate) => candidate.weekNumber === weekNumber);
  return ((week ? dayOf(week, dayOfWeek)?.sessions : undefined) ?? []).map((item) => item.name ?? '');
}

const LIBRARY_WORKOUT: WorkoutTemplateResponse = {
  templateId: 'b0000000-0000-4000-8000-000000000001',
  name: 'Conditioning',
  notes: 'Go hard',
  defaultFormat: WorkoutFormat.AMRAP,
  defaultFormatConfig: { timeCapSeconds: 720 },
  defaultExercises: [{ ...exercise('Swing', 1), slots: [1], goal: 'Max reps', supersetGroup: 2 }],
  visibility: LibraryVisibility.Private,
};

/** A week of `count` one-workout sessions on Monday. */
function fullWeekDoc(count: number): TemplateDoc {
  const base = doc();
  const sessions = Array.from({ length: count }, (_, index) => session(`full-${index}`, `S${index}`, index + 1));
  return {
    ...base,
    weeks: [{ weekNumber: 1, days: Array.from({ length: 7 }, (_, index) => ({ dayOfWeek: index + 1, sessions: index === 0 ? sessions : [] })) }],
  };
}

describe('docFromDetail', () => {
  it('lays every week out as seven ordered days and drops the computed allExercises', () => {
    const loaded = docFromDetail(
      templateDetail({
        weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 3, sessions: [{ ...session('a', 'A', 2), allExercises: [exercise('x', 1)] }, session('b', 'B', 1)] }] }],
      }),
    );
    expect(loaded.weeks[0]?.days?.map((day) => day.dayOfWeek)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(namesOn(loaded, 1, 3)).toEqual(['B', 'A']);
    expect(loaded.weeks[0]?.days?.[2]?.sessions?.[1]?.allExercises).toBeUndefined();
  });
});

describe('drop outcomes', () => {
  it('copies a library session onto a day, linked to its source, with fresh ids and renumbered blocks', () => {
    const copy = sessionFromLibrary({
      templateId: 'c0000000-0000-4000-8000-000000000001',
      name: 'Upper push day',
      workouts: [{ workoutId: 'w-lib', order: 3, name: 'Strength', exercises: [{ ...exercise('Bench', 1), slots: [1], supersetGroup: 1, goal: 'x' }] }],
      standaloneExercises: [{ ...exercise('Plank', 1), order: 7 }],
    });
    expect(copy.sourceSessionTemplateId).toBe('c0000000-0000-4000-8000-000000000001');
    expect(copy.workouts?.[0]?.workoutId).not.toBe('w-lib');
    expect(copy.workouts?.map((workout) => workout.order)).toEqual([0]);
    expect(copy.standaloneExercises?.map((item) => item.order)).toEqual([1]);
    expect(copy.workouts?.[0]?.exercises?.[0]).toMatchObject({ slots: undefined, supersetGroup: undefined, goal: undefined });

    const next = ok(addSession(doc(), 2, 3, copy));
    expect(namesOn(next, 2, 3)).toEqual(['Upper push day']);
    expect(dayOf(next.weeks[1]!, 3)?.sessions?.[0]).toMatchObject({ order: 1, sourceSessionTemplateId: 'c0000000-0000-4000-8000-000000000001' });
  });

  it('starts a new session from a workout dropped on the empty part of a day, as block A', () => {
    const created = sessionFromWorkout(LIBRARY_WORKOUT);
    expect(created.name).toBe('Conditioning');
    expect(created.workouts).toHaveLength(1);
    expect(created.workouts?.[0]).toMatchObject({ order: 0, name: 'Conditioning', format: WorkoutFormat.AMRAP, formatConfig: { timeCapSeconds: 720 } });
    // Slots, supersets and goals are refused on a session.
    expect(created.workouts?.[0]?.exercises?.[0]).toMatchObject({ slots: undefined, supersetGroup: undefined, goal: undefined });
    const next = ok(addSession(doc(), 2, 5, created));
    expect(namesOn(next, 2, 5)).toEqual(['Conditioning']);
  });

  it('appends a workout dropped on a chip as the session\'s next block', () => {
    const next = ok(addWorkoutToSession(doc(), 's-full', workoutFromLibrary(LIBRARY_WORKOUT)));
    const updated = locateSession(next, 's-full')?.session;
    expect(updated?.workouts?.map((workout) => workout.name)).toEqual(['Block 1', 'Block 2', 'Conditioning']);
    expect(updated?.workouts?.map((workout) => workout.order)).toEqual([0, 1, 2]);
  });

  it('moves a chip to another day and renumbers both days', () => {
    const next = ok(moveSession(doc(), 's-mob', 2, 3));
    expect(namesOn(next, 1, 1)).toEqual(['Full body C']);
    expect(dayOf(next.weeks[0]!, 1)?.sessions?.map((item) => item.order)).toEqual([1]);
    expect(namesOn(next, 2, 3)).toEqual(['Mobility reset']);
    expect(locateSession(next, 's-mob')).toMatchObject({ weekNumber: 2, dayOfWeek: 3 });
  });

  it('copies a chip with Alt: the original stays and the copy has new ids', () => {
    const next = ok(copySession(doc(), 's-full', 2, 5));
    expect(namesOn(next, 1, 1)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(next, 2, 5)).toEqual(['Full body C']);
    const copy = dayOf(next.weeks[1]!, 5)?.sessions?.[0];
    expect(copy?.sessionId).not.toBe('s-full');
    expect(copy?.workouts?.[0]?.workoutId).not.toBe('s-full-w0');
    expect(weekSessionCount(next.weeks[1]!)).toBe(2);
  });

  it('refuses a drop that would break a cap and leaves the document alone', () => {
    const full = fullWeekDoc(MAX_SESSIONS_PER_WEEK);
    expect(addSession(full, 1, 2, session('extra', 'Extra', 1))).toEqual({ ok: false, reason: 'weekSessions' });
    expect(copySession(full, 'full-0', 1, 4)).toEqual({ ok: false, reason: 'weekSessions' });

    const crowded = { ...doc(), weeks: [...full.weeks, ...doc().weeks.slice(1).map((week) => ({ ...week, weekNumber: 2 }))] };
    expect(moveSession(crowded, 's-full2', 1, 4)).toEqual({ ok: false, reason: 'weekSessions' });
    // Inside the same full week a move changes nothing about the count.
    expect(moveSession(full, 'full-0', 1, 4).ok).toBe(true);

    const manyWorkouts = ok(addSession(doc(), 1, 3, session('big', 'Big', 1, 14)));
    expect(addWorkoutToSession(manyWorkouts, 'big', workoutFromLibrary(LIBRARY_WORKOUT))).toEqual({ ok: false, reason: 'sessionWorkouts' });

    const tooLong = { ...workoutFromLibrary(LIBRARY_WORKOUT), exercises: Array.from({ length: 31 }, (_, index) => exercise(`e${index}`, index + 1)) };
    expect(addWorkoutToSession(doc(), 's-full', tooLong)).toEqual({ ok: false, reason: 'workoutExercises' });
  });

  it('adds a week numbered after the last, up to 52', () => {
    const next = ok(addWeek(doc()));
    expect(next.weeks.map((week) => week.weekNumber)).toEqual([1, 2, 3]);
    expect(next.weeks[2]?.days).toHaveLength(7);
    const max = { ...doc(), weeks: Array.from({ length: MAX_WEEKS }, (_, index) => ({ weekNumber: index + 1, days: [] })) };
    expect(addWeek(max)).toEqual({ ok: false, reason: 'weeks' });
  });

  it('puts a library "+" on the first free training day', () => {
    expect(nextFreeDay(doc())).toEqual({ weekNumber: 1, dayOfWeek: 3 });
    const fillThird = ok(addSession(doc(), 1, 3, session('x', 'X', 1)));
    expect(nextFreeDay(fillThird)).toEqual({ weekNumber: 2, dayOfWeek: 3 });
  });
});

describe('planDrop', () => {
  const librarySession = { kind: 'library-session', templateId: 'lib-1', name: 'Upper' };
  const workout = { kind: 'workout', workoutId: 'wk-1', name: 'Conditioning' };
  const chip = { kind: 'chip', sessionId: 's-full' };

  it('maps a library session on a day to a copy for that day', () => {
    expect(planDrop(doc(), librarySession, 'template-day:2:3', false)).toEqual({ kind: 'addLibrarySession', templateId: 'lib-1', weekNumber: 2, dayOfWeek: 3 });
  });

  it('maps a workout on a day to a new session and on a chip to an appended block', () => {
    expect(planDrop(doc(), workout, 'template-day:1:5', false)).toEqual({ kind: 'newSessionFromWorkout', workoutId: 'wk-1', weekNumber: 1, dayOfWeek: 5 });
    expect(planDrop(doc(), workout, 'template-chip:s-pull', false)).toEqual({ kind: 'appendWorkout', workoutId: 'wk-1', sessionId: 's-pull' });
  });

  it('moves a dragged chip, and copies it with Alt', () => {
    expect(planDrop(doc(), chip, 'template-day:2:5', false)).toEqual({ kind: 'moveSession', sessionId: 's-full', weekNumber: 2, dayOfWeek: 5 });
    expect(planDrop(doc(), chip, 'template-day:2:5', true)).toEqual({ kind: 'copySession', sessionId: 's-full', weekNumber: 2, dayOfWeek: 5 });
    // A chip dropped on another chip lands on that chip's day.
    expect(planDrop(doc(), chip, 'template-chip:s-pull', false)).toEqual({ kind: 'moveSession', sessionId: 's-full', weekNumber: 1, dayOfWeek: 5 });
  });

  it('ignores a library exercise and unknown targets', () => {
    expect(planDrop(doc(), { kind: 'library', exerciseId: 'e1', name: 'Squat' }, 'template-day:1:1', false)).toEqual({ kind: 'none' });
    expect(planDrop(doc(), chip, 'something-else', false)).toEqual({ kind: 'none' });
    expect(planDrop(doc(), chip, 'template-chip:missing', false)).toEqual({ kind: 'none' });
  });
});

describe('load', () => {
  it('sums the estimated minutes of a week and follows an added session', () => {
    const before = doc();
    expect(sessionMinutes(before.weeks[0]!.days![0]!.sessions![0]!)).toBe(2);
    expect(weekLoad(before.weeks[0]!)).toBe(5);
    expect(weekLoad(before.weeks[1]!)).toBe(2);

    const after = ok(addSession(before, 1, 3, sessionFromWorkout(LIBRARY_WORKOUT)));
    // The AMRAP's own 12 min time cap replaces its sets.
    expect(weekLoad(after.weeks[0]!)).toBe(5 + 12);
  });

  it('counts standalone exercises and a time-capped format', () => {
    const mixed: TrainingSession = {
      sessionId: 'm',
      name: 'Mixed',
      order: 1,
      workouts: [{ workoutId: 'w', order: 0, name: 'AMRAP', format: WorkoutFormat.AMRAP, formatConfig: { timeCapSeconds: 600 }, exercises: [exercise('a', 1)] }],
      standaloneExercises: [
        {
          exerciseId: 'p',
          exerciseExternalId: 'e-p',
          exerciseName: 'Plank',
          order: 1,
          movementType: MovementType.Time,
          sets: [{ setNumber: 1, type: SetType.Normal, durationSeconds: 60, restSeconds: 0 }],
        },
      ],
    };
    expect(sessionMinutes(mixed)).toBe(11);
  });
});

describe('buildUpdateRequest', () => {
  it('sends the template info, training days and version back, and never allExercises', () => {
    const detail = templateDetail({
      weeks: [
        {
          weekNumber: 1,
          days: [{ dayOfWeek: 1, sessions: [{ ...session('s1', 'One', 1), sourceSessionTemplateId: 'lib-9', allExercises: [exercise('x', 1)] }] }],
        },
      ],
    });
    const request = buildUpdateRequest(docFromDetail(detail), 4);
    expect(request).toMatchObject({ name: 'Strength base — 8 weeks', description: 'Heavy lifts early in the week', goal: 'Performance', difficulty: 'Intermediate', trainingDays: [1, 3, 5], version: 4 });
    expect(request.weeks).toHaveLength(1);
    expect(request.weeks[0]?.days).toHaveLength(7);
    const sent = request.weeks[0]?.days?.[0]?.sessions?.[0];
    expect(sent).toMatchObject({ sessionId: 's1', sourceSessionTemplateId: 'lib-9' });
    expect(sent?.workouts?.[0]).toMatchObject({ workoutId: 's1-w0', order: 0 });
    expect(sent?.workouts?.[0]?.exercises?.[0]).toMatchObject({ exerciseId: 'i-One 0', exerciseExternalId: 'e-One 0' });
    expect(JSON.stringify(request)).not.toContain('allExercises');
  });

  it('keeps an empty training-days list empty instead of dropping it', () => {
    expect(buildUpdateRequest({ ...doc(), trainingDays: [] }, 1).trainingDays).toEqual([]);
  });
});

describe('validateDoc', () => {
  const keys = (source: TemplateDoc) => validateDoc(source).map((issue) => issue.messageKey.split('.').pop());

  it('accepts a loaded template', () => {
    expect(validateDoc(doc())).toEqual([]);
  });

  it('refuses a missing name, no weeks and too many weeks', () => {
    expect(keys({ ...doc(), name: '  ' })).toEqual(['nameRequired']);
    expect(keys({ ...doc(), weeks: [] })).toContain('weeks');
    const many = { ...doc(), weeks: Array.from({ length: MAX_WEEKS + 1 }, (_, index) => ({ weekNumber: index + 1, days: [] })) };
    expect(keys(many)).toContain('weeks');
  });

  it('refuses duplicate week numbers and duplicate days', () => {
    const base = doc();
    expect(keys({ ...base, weeks: [base.weeks[0]!, { ...base.weeks[1]!, weekNumber: 1 }] })).toContain('weekNumbers');
    const twice = { ...base.weeks[0]!, days: [...base.weeks[0]!.days!, { dayOfWeek: 1, sessions: [] }] };
    expect(keys({ ...base, weeks: [twice] })).toContain('days');
  });

  it('refuses more than 14 sessions in a week, summed over its days', () => {
    expect(keys(fullWeekDoc(MAX_SESSIONS_PER_WEEK))).toEqual([]);
    expect(keys(fullWeekDoc(MAX_SESSIONS_PER_WEEK + 1))).toContain('weekSessions');
    const spread = fullWeekDoc(MAX_SESSIONS_PER_WEEK);
    const day = spread.weeks[0]!.days!;
    const moved = { ...spread, weeks: [{ weekNumber: 1, days: day.map((entry, index) => (index === 1 ? { ...entry, sessions: [session('more', 'More', 1)] } : entry)) }] };
    expect(keys(moved)).toContain('weekSessions');
  });

  it('refuses a session without workout or exercise, a bad name, and a duplicate order', () => {
    const base = doc();
    const withSession = (item: TrainingSession): TemplateDoc => ({ ...base, weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [item] }] }] });
    expect(keys(withSession({ sessionId: 'e', name: 'Empty', order: 1, workouts: [], standaloneExercises: [] }))).toEqual(['sessionEmpty']);
    expect(keys(withSession({ ...session('n', ' ', 1) }))).toContain('sessionName');
    expect(keys(withSession({ ...session('n', 'x'.repeat(201), 1) }))).toContain('sessionName');
    const clash = session('c', 'Clash', 1, 2);
    expect(keys(withSession({ ...clash, workouts: clash.workouts?.map((workout) => ({ ...workout, order: 1 })) }))).toContain('sessionOrder');
    // One sequence across workouts and standalone exercises.
    expect(keys(withSession({ ...session('c2', 'Mixed', 1), standaloneExercises: [{ ...exercise('Plank', 0) }] }))).toContain('sessionOrder');
  });

  it('refuses more than 14 workouts in a session and 30 exercises in a workout', () => {
    const base = doc();
    const withSession = (item: TrainingSession): TemplateDoc => ({ ...base, weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [item] }] }] });
    expect(keys(withSession(session('w', 'W', 1, 15)))).toContain('sessionWorkouts');
    const crowded = session('x', 'X', 1);
    crowded.workouts = [{ ...crowded.workouts![0]!, exercises: Array.from({ length: 31 }, (_, index) => exercise(`e${index}`, index + 1)) }];
    expect(keys(withSession(crowded))).toContain('workoutExercises');
  });
});

describe('editorReducer', () => {
  it('undoes and redoes an edit and tracks the saved baseline', () => {
    const start = initialState(doc());
    const edited = editorReducer(start, { type: 'edit', update: (current) => ok(addWeek(current)), coalesceKey: null });
    expect(edited.doc.weeks).toHaveLength(3);
    expect(edited.past).toHaveLength(1);

    const undone = editorReducer(edited, { type: 'undo' });
    expect(undone.doc.weeks).toHaveLength(2);
    expect(editorReducer(undone, { type: 'redo' }).doc.weeks).toHaveLength(3);

    const saved = editorReducer(edited, { type: 'saved', baseline: edited.doc, sent: edited.doc });
    expect(saved.baselineSignature).not.toBe(start.baselineSignature);
  });
});

describe('template info helpers', () => {
  const detail = templateDetail();

  it('picks the selected session\'s week, else the first week', () => {
    const source = doc();
    expect(infoWeek(source, null)?.weekNumber).toBe(1);
    expect(infoWeek(source, 's-full2')?.weekNumber).toBe(2);
    expect(infoWeek(source, 'missing')?.weekNumber).toBe(1);
    expect(infoWeek({ ...source, weeks: [] }, null)).toBeUndefined();
  });

  it('counts the days with a session and averages the minutes per session', () => {
    const week = doc().weeks[0]!;
    expect(weekDayCount(week)).toBe(2);
    expect(weekSessionCount(week)).toBe(3);
    expect(weekLoad(week)).toBe(5);
    expect(weekAverageMinutes(week)).toBe(2);
  });

  it('has no average for a week without sessions', () => {
    const empty = ok(addWeek(doc())).weeks[2]!;
    expect(weekAverageMinutes(empty)).toBeUndefined();
    expect(weekDayCount(empty)).toBe(0);
  });

  it('lists the distinct main muscles of a week in first-seen order', () => {
    const [one, two] = doc().weeks;
    expect(weekBodyParts(one!, detail.exerciseBodyParts)).toEqual(['Quadriceps', 'Glutes', 'Back', 'Biceps']);
    expect(weekBodyParts(two!, detail.exerciseBodyParts)).toEqual(['Quadriceps', 'Glutes', 'Back']);
    expect(weekBodyParts(one!, undefined)).toEqual([]);
  });

  it('toggles a training day on and off, keeping the days sorted', () => {
    const source = doc();
    expect(toggleTrainingDay(source, 2).trainingDays).toEqual([1, 2, 3, 5]);
    expect(toggleTrainingDay(source, 3).trainingDays).toEqual([1, 5]);
    expect(source.trainingDays).toEqual([1, 3, 5]);
  });
});
