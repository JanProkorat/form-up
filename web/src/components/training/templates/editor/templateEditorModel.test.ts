import { describe, expect, it } from 'vitest';
import { LibraryVisibility, MovementType, SetType, WorkoutFormat, WorkoutScoring, type TrainingSession, type WorkoutTemplateResponse } from '@/api/generated';
import {
  CHIP_ACCEPTS,
  DAY_ACCEPTS,
  LIBRARY_TEMPLATE_DRAG,
  WEEK_DRAG,
  planDrop,
} from '@/components/training/templates/editor/template-editor-drag';
import {
  MAX_SESSIONS_PER_WEEK,
  MAX_WEEKS,
  addSession,
  addWeek,
  addWorkoutToSession,
  applyTemplateByDay,
  applyTemplateWeeks,
  buildUpdateRequest,
  clearWeek,
  copyDay,
  copyLastWeek,
  copySession,
  copyWeek,
  dayHasSessions,
  dayOf,
  moveDay,
  weekAppendExceedsCap,
  deleteWeek,
  docFromDetail,
  duplicateWeek,
  editorReducer,
  firstEmptyWeekNumber,
  infoWeek,
  initialState,
  insertWeek,
  locateSession,
  moveSession,
  moveWeek,
  progressSession,
  removeSession,
  reorderSession,
  nextFreeDay,
  sessionFromLibrary,
  sessionBarSegments,
  sessionBodyParts,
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
import { sessionFromExercise } from '@/components/training/templates/editor/templateSessionAdapter';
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
    expect(copy.workouts?.map((workout) => workout.order)).toEqual([1]);
    expect(copy.standaloneExercises?.map((item) => item.order)).toEqual([2]);
    expect(copy.workouts?.[0]?.exercises?.[0]).toMatchObject({ slots: undefined, supersetGroup: undefined, goal: undefined });

    const next = ok(addSession(doc(), 2, 3, copy));
    expect(namesOn(next, 2, 3)).toEqual(['Upper push day']);
    expect(dayOf(next.weeks[1]!, 3)?.sessions?.[0]).toMatchObject({ order: 1, sourceSessionTemplateId: 'c0000000-0000-4000-8000-000000000001' });
  });

  it('numbers the blocks of a library session 1..N when a standalone exercise comes first', () => {
    const copy = sessionFromLibrary({
      templateId: 'c0000000-0000-4000-8000-000000000002',
      name: 'Exercise first',
      workouts: [{ workoutId: 'w-lib', order: 2, name: 'Strength', exercises: [exercise('Bench', 1)] }],
      standaloneExercises: [{ ...exercise('Plank', 1), order: 1 }, { ...exercise('Row', 1), order: 3 }],
    });
    expect(copy.standaloneExercises?.map((item) => item.order)).toEqual([1, 3]);
    expect(copy.workouts?.map((workout) => workout.order)).toEqual([2]);
    const orders = [...(copy.workouts ?? []), ...(copy.standaloneExercises ?? [])].map((block) => block.order).sort();
    expect(orders).toEqual([1, 2, 3]);
  });

  it('keeps a Sets & reps circuit config when a library workout is copied in', () => {
    const config = { totalRounds: 3, restBetweenRoundsSeconds: 60, scoring: WorkoutScoring.Sets };
    const circuit: WorkoutTemplateResponse = { ...LIBRARY_WORKOUT, defaultFormat: WorkoutFormat.Standard, defaultFormatConfig: config };
    expect(workoutFromLibrary(circuit)).toMatchObject({ format: WorkoutFormat.Standard, formatConfig: config });
    expect(sessionFromWorkout(circuit).workouts?.[0]?.formatConfig).toEqual(config);
    // A Standard workout with no config still carries none.
    expect(workoutFromLibrary({ ...circuit, defaultFormatConfig: undefined }).formatConfig).toBeUndefined();
  });

  it('keeps a Standard session config when a library session is copied in, and names its format', () => {
    const config = { totalRounds: 2 };
    const copy = sessionFromLibrary({ templateId: 'c0000000-0000-4000-8000-000000000003', name: 'Circuit day', format: WorkoutFormat.Standard, formatConfig: config });
    expect(copy).toMatchObject({ format: WorkoutFormat.Standard, formatConfig: config });
    const plain = sessionFromLibrary({ templateId: 'c0000000-0000-4000-8000-000000000004', name: 'Plain day', format: WorkoutFormat.Standard });
    expect(plain.format).toBeUndefined();
    expect(plain.formatConfig).toBeUndefined();
  });

  it('maps the library session note into the copy, trimmed, and leaves it out when blank', () => {
    const base = { templateId: 'c0000000-0000-4000-8000-000000000005', name: 'Noted day', format: WorkoutFormat.Standard };
    expect(sessionFromLibrary({ ...base, notes: '  Bring a mat ' }).notes).toBe('Bring a mat');
    expect(sessionFromLibrary({ ...base, notes: '  ' }).notes).toBeUndefined();
    expect(sessionFromLibrary(base).notes).toBeUndefined();
  });

  it('numbers a block added to an empty session 1', () => {
    const empty: TrainingSession = { sessionId: 'empty', name: 'Empty', order: 1, workouts: [], standaloneExercises: [] };
    const base = ok(addSession(doc(), 1, 4, empty));
    const next = ok(addWorkoutToSession(base, 'empty', workoutFromLibrary(LIBRARY_WORKOUT)));
    expect(locateSession(next, 'empty')?.session.workouts?.map((workout) => workout.order)).toEqual([1]);
  });

  it('starts a new session from a workout dropped on the empty part of a day, as block A', () => {
    const created = sessionFromWorkout(LIBRARY_WORKOUT);
    expect(created.name).toBe('Conditioning');
    expect(created.workouts).toHaveLength(1);
    expect(created.workouts?.[0]).toMatchObject({ order: 1, name: 'Conditioning', format: WorkoutFormat.AMRAP, formatConfig: { timeCapSeconds: 720 } });
    // Slots, supersets and goals are refused on a session.
    expect(created.workouts?.[0]?.exercises?.[0]).toMatchObject({ slots: undefined, supersetGroup: undefined, goal: undefined });
    const next = ok(addSession(doc(), 2, 5, created));
    expect(namesOn(next, 2, 5)).toEqual(['Conditioning']);
  });

  it('appends a workout dropped on a chip as the session\'s next block', () => {
    const next = ok(addWorkoutToSession(doc(), 's-full', workoutFromLibrary(LIBRARY_WORKOUT)));
    const updated = locateSession(next, 's-full')?.session;
    expect(updated?.workouts?.map((workout) => workout.name)).toEqual(['Block 1', 'Block 2', 'Conditioning']);
    expect(updated?.workouts?.map((workout) => workout.order)).toEqual([1, 2, 3]);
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

describe('removeSession', () => {
  it('drops one session and keeps the others of its day', () => {
    expect(namesOn(removeSession(doc(), 's-full'), 1, 1)).toEqual(['Mobility reset']);
  });

  it('returns the same document for an unknown session', () => {
    const source = doc();
    expect(removeSession(source, 'missing')).toBe(source);
  });
});

describe('reorderSession', () => {
  it('moves a session to the place of another one on the same day, either way', () => {
    expect(namesOn(reorderSession(doc(), 's-mob', 's-full'), 1, 1)).toEqual(['Mobility reset', 'Full body C']);
    const swapped = reorderSession(doc(), 's-mob', 's-full');
    expect(namesOn(reorderSession(swapped, 's-mob', 's-full'), 1, 1)).toEqual(['Full body C', 'Mobility reset']);
  });

  it('leaves the document alone for another day or an unknown session', () => {
    const source = doc();
    expect(reorderSession(source, 's-mob', 's-pull')).toBe(source);
    expect(reorderSession(source, 's-mob', 'missing')).toBe(source);
    expect(reorderSession(source, 's-mob', 's-mob')).toBe(source);
  });
});

describe('drops at an insertion index', () => {
  /** Week 2, Wednesday holds A, B, C. */
  function threeOnDay(): TemplateDoc {
    let next = doc();
    for (const id of ['A', 'B', 'C']) {
      next = ok(addSession(next, 2, 3, session(id, id, 1)));
    }
    return next;
  }

  it('adds a session before, between or after the others', () => {
    expect(namesOn(ok(addSession(threeOnDay(), 2, 3, session('N', 'N', 1), 0)), 2, 3)).toEqual(['N', 'A', 'B', 'C']);
    expect(namesOn(ok(addSession(threeOnDay(), 2, 3, session('N', 'N', 1), 2)), 2, 3)).toEqual(['A', 'B', 'N', 'C']);
    expect(namesOn(ok(addSession(threeOnDay(), 2, 3, session('N', 'N', 1))), 2, 3)).toEqual(['A', 'B', 'C', 'N']);
    expect(dayOf(ok(addSession(threeOnDay(), 2, 3, session('N', 'N', 1), 1)).weeks[1]!, 3)?.sessions?.map((item) => item.order)).toEqual([1, 2, 3, 4]);
  });

  it('reorders a chip inside its day; the index does not count the moved chip', () => {
    expect(namesOn(ok(moveSession(threeOnDay(), 'C', 2, 3, 0)), 2, 3)).toEqual(['C', 'A', 'B']);
    expect(namesOn(ok(moveSession(threeOnDay(), 'A', 2, 3, 1)), 2, 3)).toEqual(['B', 'A', 'C']);
    expect(namesOn(ok(moveSession(threeOnDay(), 'A', 2, 3, 2)), 2, 3)).toEqual(['B', 'C', 'A']);
  });

  it('leaves the document untouched when a chip lands on its own slot, or on its own day without a position', () => {
    const source = threeOnDay();
    expect(ok(moveSession(source, 'B', 2, 3, 1))).toBe(source);
    expect(ok(moveSession(source, 'C', 2, 3, 2))).toBe(source);
    expect(ok(moveSession(source, 'A', 2, 3))).toBe(source);
  });

  it('moves a chip to an index of another day', () => {
    const next = ok(moveSession(threeOnDay(), 's-mob', 2, 3, 1));
    expect(namesOn(next, 2, 3)).toEqual(['A', 'Mobility reset', 'B', 'C']);
    expect(namesOn(next, 1, 1)).toEqual(['Full body C']);
  });

  it('copies a chip at an index; on its own day the index skips the original', () => {
    const early = ok(copySession(threeOnDay(), 'C', 2, 3, 0));
    expect(namesOn(early, 2, 3)).toEqual(['C', 'A', 'B', 'C']);
    const lateCopy = ok(copySession(threeOnDay(), 'A', 2, 3, 1));
    expect(namesOn(lateCopy, 2, 3)).toEqual(['A', 'B', 'A', 'C']);
    expect(ok(copySession(doc(), 's-full', 2, 3, 0)).weeks[1]?.days?.[2]?.sessions?.[0]?.sessionId).not.toBe('s-full');
    expect(namesOn(ok(copySession(doc(), 's-full', 1, 1, 0)), 1, 1)).toEqual(['Full body C', 'Full body C', 'Mobility reset']);
  });

  it('still refuses at 14 sessions a week', () => {
    const full = fullWeekDoc(MAX_SESSIONS_PER_WEEK);
    expect(addSession(full, 1, 1, session('extra', 'Extra', 1), 0)).toEqual({ ok: false, reason: 'weekSessions' });
    expect(copySession(full, 'full-0', 1, 1, 0)).toEqual({ ok: false, reason: 'weekSessions' });
  });
});

describe('weekday columns', () => {
  /** Two weeks; week 1 has 14 sessions on Monday, week 2 one. */
  function crowdedDoc(): TemplateDoc {
    const full = fullWeekDoc(MAX_SESSIONS_PER_WEEK);
    return { ...full, weeks: [...full.weeks, doc().weeks[1]!] };
  }

  it('moves a weekday in every week and shifts the ones between, towards the end', () => {
    const next = ok(moveDay(doc(), 1, 3));
    expect(namesOn(next, 1, 3)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(next, 1, 1)).toEqual([]);
    expect(namesOn(next, 2, 3)).toEqual(['Full body C']);
    expect(namesOn(next, 1, 5)).toEqual(['Pull day']);
    expect(locateSession(next, 's-full')).toMatchObject({ weekNumber: 1, dayOfWeek: 3 });
    expect(dayOf(next.weeks[0]!, 3)?.sessions?.map((item) => item.order)).toEqual([1, 2]);
  });

  it('moves a weekday towards the start, shifting the ones between up', () => {
    const next = ok(moveDay(doc(), 5, 1));
    expect(namesOn(next, 1, 1)).toEqual(['Pull day']);
    expect(namesOn(next, 1, 2)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(next, 1, 5)).toEqual([]);
    expect(namesOn(next, 2, 2)).toEqual(['Full body C']);
    expect(locateSession(next, 's-full2')).toMatchObject({ weekNumber: 2, dayOfWeek: 2 });
    expect(next.trainingDays).toEqual(doc().trainingDays);
  });

  it('changes nothing for the same weekday or weekdays that are empty everywhere', () => {
    const source = doc();
    expect(ok(moveDay(source, 2, 2))).toBe(source);
    expect(ok(moveDay(source, 3, 4))).toBe(source);
    expect(ok(moveDay(source, 3, 9))).toBe(source);
  });

  it('copies a weekday onto an empty one in every week, with fresh ids', () => {
    const { doc: next, skipped } = copyDay(doc(), 1, 3, 'copy');
    expect(skipped).toEqual([]);
    expect(namesOn(next, 1, 3)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(next, 2, 3)).toEqual(['Full body C']);
    expect(namesOn(next, 1, 1)).toEqual(['Full body C', 'Mobility reset']);
    expect(dayOf(next.weeks[0]!, 3)?.sessions?.map((item) => item.sessionId)).not.toContain('s-full');
    expect(dayOf(next.weeks[0]!, 3)?.sessions?.map((item) => item.order)).toEqual([1, 2]);
  });

  it('appends after the target weekday or replaces it', () => {
    expect(namesOn(copyDay(doc(), 1, 5, 'append').doc, 1, 5)).toEqual(['Pull day', 'Full body C', 'Mobility reset']);
    expect(namesOn(copyDay(doc(), 1, 5, 'append').doc, 2, 5)).toEqual(['Full body C']);
    const replaced = copyDay(doc(), 1, 5, 'replace').doc;
    expect(namesOn(replaced, 1, 5)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(replaced, 2, 5)).toEqual(['Full body C']);
    // A week whose source weekday is empty ends up with an empty target on Replace and is left alone on Append.
    const empty = copyDay(doc(), 2, 5, 'replace').doc;
    expect(namesOn(empty, 1, 5)).toEqual([]);
    const kept = copyDay(doc(), 2, 5, 'append').doc;
    expect(namesOn(kept, 1, 5)).toEqual(['Pull day']);
  });

  it('leaves out a week that would pass 14 sessions and names it', () => {
    const crowded = crowdedDoc();
    const appended = copyDay(crowded, 1, 2, 'append');
    expect(appended.skipped).toEqual([1]);
    expect(namesOn(appended.doc, 1, 2)).toEqual([]);
    expect(namesOn(appended.doc, 2, 2)).toEqual(['Full body C']);
    expect(copyDay(crowded, 1, 2, 'replace').skipped).toEqual([1]);
  });

  it('copying onto itself or out of range changes nothing', () => {
    const source = doc();
    expect(copyDay(source, 1, 1, 'append')).toEqual({ doc: source, skipped: [] });
    expect(copyDay(source, 1, 8, 'append').doc).toBe(source);
  });

  it('knows whether a weekday holds a session anywhere', () => {
    expect(dayHasSessions(doc(), 1)).toBe(true);
    expect(dayHasSessions(doc(), 3)).toBe(false);
  });
});

describe('week copy', () => {
  it('replaces the target week with a copy of the source, with fresh ids', () => {
    const next = ok(copyWeek(doc(), 1, 2, 'replace'));
    expect(namesOn(next, 2, 1)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(next, 2, 5)).toEqual(['Pull day']);
    expect(namesOn(next, 1, 1)).toEqual(['Full body C', 'Mobility reset']);
    expect(locateSession(next, 's-full2')).toBeUndefined();
    expect(dayOf(next.weeks[1]!, 1)?.sessions?.map((item) => item.sessionId)).not.toContain('s-full');
    expect(next.weeks[1]?.weekNumber).toBe(2);
  });

  it('appends each source day after the target day\'s own sessions', () => {
    const next = ok(copyWeek(doc(), 1, 2, 'append'));
    expect(namesOn(next, 2, 1)).toEqual(['Full body C', 'Full body C', 'Mobility reset']);
    expect(namesOn(next, 2, 5)).toEqual(['Pull day']);
    expect(locateSession(next, 's-full2')).toBeDefined();
    expect(dayOf(next.weeks[1]!, 1)?.sessions?.map((item) => item.order)).toEqual([1, 2, 3]);
  });

  it('refuses an Append past 14 sessions but lets Replace through', () => {
    const full = fullWeekDoc(MAX_SESSIONS_PER_WEEK);
    const crowded = { ...full, weeks: [...full.weeks, doc().weeks[1]!] };
    expect(weekAppendExceedsCap(crowded, 1, 2)).toBe(true);
    expect(copyWeek(crowded, 1, 2, 'append')).toEqual({ ok: false, reason: 'weekSessions' });
    expect(weekSessionCount(ok(copyWeek(crowded, 1, 2, 'replace')).weeks[1]!)).toBe(MAX_SESSIONS_PER_WEEK);
    expect(weekAppendExceedsCap(doc(), 1, 2)).toBe(false);
  });

  it('changes nothing for a week onto itself or an unknown week', () => {
    const source = doc();
    expect(ok(copyWeek(source, 1, 1, 'replace'))).toBe(source);
    expect(ok(copyWeek(source, 1, 9, 'replace'))).toBe(source);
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

  it('ignores unknown targets', () => {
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
    expect(sent?.workouts?.[0]).toMatchObject({ workoutId: 's1-w0', order: 1 });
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
    expect(keys(withSession({ ...session('c2', 'Mixed', 1), standaloneExercises: [{ ...exercise('Plank', 1) }] }))).toContain('sessionOrder');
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

  it('picks the shown week, else the first week', () => {
    const source = doc();
    expect(infoWeek(source, null)?.weekNumber).toBe(1);
    expect(infoWeek(source, 2)?.weekNumber).toBe(2);
    expect(infoWeek(source, 99)?.weekNumber).toBe(1);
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

  it('splits a session into bar segments with each workout\'s format, minutes and body parts', () => {
    const full = session('s-full', 'Full body C', 1, 2);
    const segments = sessionBarSegments(full, detail.exerciseBodyParts);
    expect(segments).toEqual([
      { name: 'Block 1', format: WorkoutFormat.Standard, minutes: 1, bodyParts: ['Quadriceps', 'Glutes'] },
      { name: 'Block 2', format: WorkoutFormat.Standard, minutes: 1, bodyParts: ['Back'] },
    ]);
    expect(sessionBodyParts(segments)).toEqual(['Quadriceps', 'Glutes', 'Back']);
    expect(sessionBarSegments(full, undefined).map((segment) => segment.bodyParts)).toEqual([[], []]);
  });

  it('toggles a training day on and off, keeping the days sorted', () => {
    const source = doc();
    expect(toggleTrainingDay(source, 2).trainingDays).toEqual([1, 2, 3, 5]);
    expect(toggleTrainingDay(source, 3).trainingDays).toEqual([1, 5]);
    expect(source.trainingDays).toEqual([1, 3, 5]);
  });
});

describe('week operations', () => {
  const sessionIds = (source: TemplateDoc, weekNumber: number) =>
    (source.weeks.find((week) => week.weekNumber === weekNumber)?.days ?? []).flatMap((day) => (day.sessions ?? []).map((item) => item.sessionId));
  const numbers = (source: TemplateDoc) => source.weeks.map((week) => week.weekNumber);

  /** A week-2-style doc whose last week holds a weighted, a reps-only, a timed, a Standard-in-AMRAP-session and an AMRAP block. */
  function progressionDoc(): TemplateDoc {
    const standard = session('p-std', 'Standard', 1, 1);
    standard.workouts![0]!.exercises = [
      { ...exercise('Squat', 1), sets: [{ setNumber: 1, type: SetType.Normal, reps: 5, weightKg: 100 }] },
      { ...exercise('Pull-up', 2), sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, repsMax: 10 }] },
      { ...exercise('Plank', 3), sets: [{ setNumber: 1, type: SetType.Normal, durationSeconds: 45 }] },
    ];
    const metcon = session('p-wod', 'Metcon', 2, 1, { format: WorkoutFormat.AMRAP });
    metcon.workouts![0]!.exercises = [{ ...exercise('Swing', 1), sets: [{ setNumber: 1, type: SetType.Normal, reps: 15, weightKg: 24 }] }];
    const mixed = session('p-mixed', 'Mixed', 3, 1, { format: WorkoutFormat.AMRAP });
    mixed.workouts![0]!.format = WorkoutFormat.Standard;
    mixed.workouts![0]!.exercises = [{ ...exercise('Row', 1), sets: [{ setNumber: 1, type: SetType.Normal, reps: 10, weightKg: 50 }] }];
    mixed.standaloneExercises = [{ ...exercise('Curl', 2), sets: [{ setNumber: 1, type: SetType.Normal, reps: 12 }] }];
    const base = doc();
    return { ...base, weeks: [{ weekNumber: 1, days: Array.from({ length: 7 }, (_, index) => ({ dayOfWeek: index + 1, sessions: index === 0 ? [standard, metcon, mixed] : [] })) }] };
  }

  it('copies the last week with fresh ids, kept source links and renumbered orders', () => {
    const base = doc();
    base.weeks[1]!.days![0]!.sessions![0]!.sourceSessionTemplateId = 'lib-1';
    const next = ok(copyLastWeek(base, false));
    expect(numbers(next)).toEqual([1, 2, 3]);
    const copied = dayOf(next.weeks[2]!, 1)!.sessions![0]!;
    expect(copied.sessionId).not.toBe('s-full2');
    expect(copied.sourceSessionTemplateId).toBe('lib-1');
    expect(copied.name).toBe('Full body C');
    expect(copied.order).toBe(1);
    expect(next.weeks[1]).toBe(base.weeks[1]);
  });

  it('copies with progression: +2.5 kg on weighted sets, +1 rep (and repsMax) otherwise, leaving timed and non-Standard blocks alone', () => {
    const next = ok(copyLastWeek(progressionDoc(), true));
    const [std, wod, mixed] = dayOf(next.weeks[1]!, 1)!.sessions!;
    const sets = std!.workouts![0]!.exercises!.map((item) => item.sets![0]!);
    expect(sets[0]).toMatchObject({ weightKg: 102.5, reps: 5 });
    expect(sets[1]).toMatchObject({ reps: 9 });
    expect(sets[2]).toMatchObject({ durationSeconds: 45 });
    expect(sets[2]!.reps).toBeUndefined();
    expect(wod!.workouts![0]!.exercises![0]!.sets![0]).toMatchObject({ weightKg: 24, reps: 15 });
    // A workout's own Standard format beats the session's AMRAP; a standalone Standard exercise counts.
    expect(mixed!.workouts![0]!.exercises![0]!.sets![0]).toMatchObject({ weightKg: 52.5 });
    expect(mixed!.standaloneExercises![0]!.sets![0]).toMatchObject({ reps: 13 });
  });

  it('progressSession bumps repsMax together with reps', () => {
    const source = session('p', 'P', 1);
    source.workouts![0]!.exercises = [{ ...exercise('Pull-up', 1), sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, repsMax: 10 }] }];
    expect(progressSession(source).workouts![0]!.exercises![0]!.sets![0]).toMatchObject({ reps: 9, repsMax: 11 });
  });

  it('refuses every week-adding op at 52 weeks', () => {
    let full = doc();
    while (full.weeks.length < MAX_WEEKS) {
      full = ok(addWeek(full));
    }
    expect(copyLastWeek(full, false)).toEqual({ ok: false, reason: 'weeks' });
    expect(insertWeek(full, 0)).toEqual({ ok: false, reason: 'weeks' });
    expect(duplicateWeek(full, 1)).toEqual({ ok: false, reason: 'weeks' });
    expect(applyTemplateWeeks(full, 52, doc().weeks)).toEqual({ ok: false, reason: 'weeks' });
  });

  it('inserts an empty week above or below and renumbers', () => {
    const above = ok(insertWeek(doc(), 0));
    expect(numbers(above)).toEqual([1, 2, 3]);
    expect(weekSessionCount(above.weeks[0]!)).toBe(0);
    expect(sessionIds(above, 2)).toContain('s-full');
    const below = ok(insertWeek(doc(), 1));
    expect(sessionIds(below, 1)).toContain('s-full');
    expect(weekSessionCount(below.weeks[1]!)).toBe(0);
    expect(sessionIds(below, 3)).toContain('s-full2');
  });

  it('duplicates a week right below it with fresh ids', () => {
    const next = ok(duplicateWeek(doc(), 1));
    expect(numbers(next)).toEqual([1, 2, 3]);
    expect(weekSessionCount(next.weeks[1]!)).toBe(3);
    expect(sessionIds(next, 2).some((id) => sessionIds(next, 1).includes(id))).toBe(false);
    expect(sessionIds(next, 3)).toContain('s-full2');
  });

  it('clears a week but keeps its number', () => {
    const next = ok(clearWeek(doc(), 1));
    expect(weekSessionCount(next.weeks[0]!)).toBe(0);
    expect(next.weeks[0]!.days).toHaveLength(7);
    expect(weekSessionCount(next.weeks[1]!)).toBe(1);
  });

  it('deletes a week, renumbers, and keeps the only week', () => {
    const next = ok(deleteWeek(doc(), 1));
    expect(numbers(next)).toEqual([1]);
    expect(sessionIds(next, 1)).toContain('s-full2');
    const only = next;
    expect(ok(deleteWeek(only, 1))).toBe(only);
  });

  it('reorders weeks and renumbers', () => {
    const next = ok(moveWeek(doc(), 1, 2));
    expect(numbers(next)).toEqual([1, 2]);
    expect(sessionIds(next, 1)).toContain('s-full2');
    expect(sessionIds(next, 2)).toContain('s-full');
    const same = doc();
    expect(ok(moveWeek(same, 1, 1))).toBe(same);
  });

  it('finds the first week with no sessions', () => {
    expect(firstEmptyWeekNumber(doc())).toBeUndefined();
    expect(firstEmptyWeekNumber(ok(clearWeek(doc(), 2)))).toBe(2);
  });

  it('applies a template from a week on: replaces, appends the extras, keeps source links, skips training days', () => {
    const source = docFromDetail(
      templateDetail({
        trainingDays: [2],
        weeks: [
          { weekNumber: 1, days: [{ dayOfWeek: 2, sessions: [{ ...session('src-1', 'Src one', 1), sourceSessionTemplateId: 'lib-9' }] }] },
          { weekNumber: 2, days: [{ dayOfWeek: 2, sessions: [session('src-2', 'Src two', 1)] }] },
          { weekNumber: 3, days: [{ dayOfWeek: 2, sessions: [session('src-3', 'Src three', 1)] }] },
        ],
      }),
    );
    const base = doc();
    const next = ok(applyTemplateWeeks(base, 2, source.weeks));
    expect(numbers(next)).toEqual([1, 2, 3, 4]);
    expect(next.trainingDays).toEqual(base.trainingDays);
    expect(next.weeks[0]).toBe(base.weeks[0]);
    expect(namesOn(next, 2, 2)).toEqual(['Src one']);
    expect(namesOn(next, 4, 2)).toEqual(['Src three']);
    expect(dayOf(next.weeks[1]!, 2)!.sessions![0]).toMatchObject({ sourceSessionTemplateId: 'lib-9' });
    expect(dayOf(next.weeks[1]!, 2)!.sessions![0]!.sessionId).not.toBe('src-1');
  });

  it('appends when the target week is gone and refuses past 52 weeks', () => {
    const source = doc().weeks;
    const appended = ok(applyTemplateWeeks(doc(), 9, source));
    expect(numbers(appended)).toEqual([1, 2, 3, 4]);
    let long = doc();
    while (long.weeks.length < 51) {
      long = ok(addWeek(long));
    }
    // Two source weeks from week 51 end on week 52; from past the end (an append) they would end on 53.
    expect(applyTemplateWeeks(long, 51, source).ok).toBe(true);
    expect(applyTemplateWeeks(long, 99, source)).toEqual({ ok: false, reason: 'weeks' });
  });

  it('plans week and template drops', () => {
    const base = doc();
    expect(planDrop(base, { kind: 'library-template', templateId: 't', name: 'T' }, 'template-day:2:3', false)).toEqual({ kind: 'applyTemplate', templateId: 't', weekNumber: 2 });
    expect(planDrop(base, { kind: 'library-template', templateId: 't', name: 'T' }, 'template-week:1', false)).toEqual({ kind: 'applyTemplate', templateId: 't', weekNumber: 1 });
    // A week drag is placed from the pointer zone (planAxisDrop), never from a target.
    expect(planDrop(base, { kind: 'week', weekNumber: 1 }, 'template-week:2', false)).toEqual({ kind: 'none' });
    expect(planDrop(base, { kind: 'chip', sessionId: 's-full' }, 'template-week:2', false)).toEqual({ kind: 'none' });
    expect(DAY_ACCEPTS).not.toContain(WEEK_DRAG);
    expect(DAY_ACCEPTS).not.toContain(LIBRARY_TEMPLATE_DRAG);
    expect(CHIP_ACCEPTS).not.toContain(WEEK_DRAG);
    expect(CHIP_ACCEPTS).not.toContain(LIBRARY_TEMPLATE_DRAG);
  });
});

describe('sessionFromExercise', () => {
  it('is a session named after the exercise with it as the only standalone block at order 1', () => {
    const made = sessionFromExercise({ exerciseId: 'ex-1', name: 'Back squat' });
    expect(made.name).toBe('Back squat');
    expect(made.order).toBe(1);
    expect(made.workouts).toEqual([]);
    expect(made.standaloneExercises).toHaveLength(1);
    const only = made.standaloneExercises?.[0];
    expect(only).toMatchObject({ exerciseExternalId: 'ex-1', exerciseName: 'Back squat', order: 1 });
    expect(only?.exerciseId).toBeTruthy();
    expect(only?.sets?.length).toBeGreaterThan(0);
  });

  it('caps a long exercise name at the session name limit', () => {
    expect(sessionFromExercise({ exerciseId: 'ex-1', name: 'x'.repeat(300) }).name).toHaveLength(200);
  });
});

describe('applyTemplateByDay', () => {
  /** A source: week 1 has A on Monday and B on Friday, week 2 has C on Monday. */
  function source() {
    return docFromDetail(
      templateDetail({
        weeks: [
          { weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [session('a', 'A', 1)] }, { dayOfWeek: 5, sessions: [session('b', 'B', 1)] }] },
          { weekNumber: 2, days: [{ dayOfWeek: 1, sessions: [session('c', 'C', 1)] }] },
        ],
      }),
    ).weeks;
  }

  it('Append puts the source sessions after the existing ones on the same week and day, with fresh ids', () => {
    const next = ok(applyTemplateByDay(doc(), source(), 'append'));
    expect(namesOn(next, 1, 1)).toEqual(['Full body C', 'Mobility reset', 'A']);
    expect(namesOn(next, 1, 5)).toEqual(['Pull day', 'B']);
    expect(namesOn(next, 2, 1)).toEqual(['Full body C', 'C']);
    const orders = (dayOf(next.weeks[0]!, 1)?.sessions ?? []).map((item) => item.order);
    expect(orders).toEqual([1, 2, 3]);
    const added = dayOf(next.weeks[0]!, 1)?.sessions?.[2];
    expect(added?.sessionId).not.toBe('a');
  });

  it('Override replaces the sessions only of the days the source fills', () => {
    const next = ok(applyTemplateByDay(doc(), source(), 'override'));
    expect(namesOn(next, 1, 1)).toEqual(['A']);
    expect(namesOn(next, 1, 5)).toEqual(['B']);
    expect(namesOn(next, 2, 1)).toEqual(['C']);
    expect(namesOn(doc(), 1, 1)).toEqual(['Full body C', 'Mobility reset']);
  });

  it('Override keeps days the source leaves empty', () => {
    const only = docFromDetail(templateDetail({ weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 3, sessions: [session('z', 'Z', 1)] }] }] })).weeks;
    const next = ok(applyTemplateByDay(doc(), only, 'override'));
    expect(namesOn(next, 1, 1)).toEqual(['Full body C', 'Mobility reset']);
    expect(namesOn(next, 1, 3)).toEqual(['Z']);
    expect(namesOn(next, 2, 1)).toEqual(['Full body C']);
  });

  it('appends source weeks beyond this template length as new weeks', () => {
    const three = [...source(), ...docFromDetail(templateDetail({ weeks: [{ weekNumber: 3, days: [{ dayOfWeek: 2, sessions: [session('d', 'D', 1)] }] }] })).weeks];
    const next = ok(applyTemplateByDay(doc(), three, 'append'));
    expect(next.weeks.map((week) => week.weekNumber)).toEqual([1, 2, 3]);
    expect(namesOn(next, 3, 2)).toEqual(['D']);
  });

  it('leaves the document alone when the source has no sessions', () => {
    const empty = docFromDetail(templateDetail({ weeks: [{ weekNumber: 1, days: [] }] })).weeks;
    const base = doc();
    expect(ok(applyTemplateByDay(base, empty, 'append'))).toBe(base);
  });

  it('refuses Append past 14 sessions in a week and changes nothing', () => {
    const result = applyTemplateByDay(fullWeekDoc(MAX_SESSIONS_PER_WEEK), source(), 'append');
    expect(result).toEqual({ ok: false, reason: 'weekSessions' });
  });

  it('Override can fit a full week because it replaces the day', () => {
    expect(applyTemplateByDay(fullWeekDoc(MAX_SESSIONS_PER_WEEK), source().slice(0, 1), 'override').ok).toBe(true);
  });

  it('refuses a source that would take the template past 52 weeks', () => {
    const base = doc();
    let full = base;
    while (full.weeks.length < MAX_WEEKS) {
      full = ok(addWeek(full));
    }
    const long = Array.from({ length: MAX_WEEKS + 1 }, (_, index) => ({ weekNumber: index + 1, days: [{ dayOfWeek: 1, sessions: [session(`l-${index}`, 'L', 1)] }] }));
    expect(applyTemplateByDay(full, long, 'append')).toEqual({ ok: false, reason: 'weeks' });
  });
});
