import { describe, expect, it } from 'vitest';
import { SessionEditLockState, type TrainingSession } from '@/api/generated';
import { applyTrainingTemplate } from '@/components/training/plan-editor/applyTrainingTemplate';
import { docFromPlan, type ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import {
  breaksLocks,
  buildLockModel,
  changesFrozenWeek,
  daySummary,
  findLockConflicts,
  pinLocked,
  restoreConflict,
  sessionContent,
} from '@/components/training/plan-editor/trainingLocks';
import {
  addSession,
  clearWeek,
  copyDay,
  copyWeek,
  deleteWeek,
  locateSession,
  moveDay,
  moveSession,
  removeSession,
  setDayNote,
  setDayNoteInAllWeeks,
  setWeekNote,
  weeksLockedForMove,
  type OpResult,
} from '@/components/training/templates/editor/templateEditorModel';
import { replaceSession } from '@/components/training/templates/editor/templateSessionAdapter';
import { lockedPlan, supersetSession } from '@/test/clientTrainingEditor';

const model = buildLockModel(lockedPlan());
const skips = { day: model.isPast, session: model.isLockedSession };
const start = () => docFromPlan(lockedPlan());

function ok<D>(result: OpResult<D extends ClientPlanDoc ? D : never>) {
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result.doc;
}

const idsOn = (doc: ClientPlanDoc, week: number, day: number) =>
  (doc.weeks[week - 1]!.days![day - 1]!.sessions ?? []).map((session) => session.sessionId);
const noteOn = (doc: ClientPlanDoc, week: number, day: number) => doc.weeks[week - 1]!.days![day - 1]!.note;
const renamed = (doc: ClientPlanDoc, sessionId: string, name: string) =>
  replaceSession(doc, sessionId, { ...locateSession(doc, sessionId)!.session, name });
const extra = (sessionId: string): TrainingSession => ({ ...supersetSession(sessionId), name: 'Extra' });

describe('buildLockModel', () => {
  it('reads status, lock reason and the dates from the plan', () => {
    expect([model.session('s-done'), model.session('s-partly'), model.session('s-missed'), model.session('s-open')].map(
      ({ locked, reason, status }) => [locked, reason, status],
    )).toEqual([
      [true, 'Finished', 'done'],
      [true, 'DayPassed', 'partly'],
      [true, 'DayPassed', 'missed'],
      [false, undefined, undefined],
    ]);
    expect([model.date(2, 3), model.isToday(2, 3), model.isPast(2, 2), model.isPast(2, 3), model.currentWeek]).toEqual([
      '2030-01-16',
      true,
      true,
      false,
      2,
    ]);
  });

  it('calls nothing missed in a draft week and keeps a started session locked on a coming day', () => {
    const plan = lockedPlan({ sessionLocks: [{ sessionId: 's-open', isLocked: true, lockState: SessionEditLockState.Started }] });
    plan.weeks![0]!.status = 'Draft' as never;
    const draft = buildLockModel(plan);
    expect(draft.session('s-missed')).toMatchObject({ locked: true, status: undefined });
    expect(draft.session('s-open')).toMatchObject({ locked: true, reason: 'Started' });
  });
});

describe('comparing like the server', () => {
  it('ignores instance ids, the source template and spaces, and sees a changed set', () => {
    const session = supersetSession();
    const same = {
      ...session,
      sourceSessionTemplateId: undefined,
      order: 3,
      notes: '  Warm up first ',
      workouts: session.workouts!.map((workout) => ({ ...workout, workoutId: 'other' })),
    };
    expect(sessionContent(same)).toBe(sessionContent(session));
    const heavier = structuredClone(session);
    heavier.standaloneExercises![0]!.sets![0]!.weightKg = 41;
    expect(sessionContent(heavier)).not.toBe(sessionContent(session));
  });

  it.each<[string, (doc: ClientPlanDoc) => ClientPlanDoc]>([
    ['renaming a locked session', (doc) => renamed(doc, 's-done', 'Changed')],
    ['removing a locked session', (doc) => removeSession(doc, 's-partly')],
    ['moving a locked session', (doc) => ok(moveSession(doc, 's-missed', 2, 4))],
    ['adding to a past day', (doc) => ok(addSession(doc, 2, 1, extra('new')))],
    ['moving an open session into the past', (doc) => ok(moveSession(doc, 's-open', 2, 1))],
    ['a past day note', (doc) => setDayNote(doc, 1, 3, 'Late')],
  ])('refuses %s', (_, change) => {
    expect(breaksLocks(model, start(), change(start()))).toBe(true);
    expect(findLockConflicts(model, change(start())).length).toBeGreaterThan(0);
  });

  it.each<[string, (doc: ClientPlanDoc) => ClientPlanDoc]>([
    ['changing an open session', (doc) => renamed(doc, 's-open', 'Changed')],
    ['adding to today', (doc) => ok(addSession(doc, 2, 3, extra('new')))],
    ['a past week note', (doc) => setWeekNote(doc, 1, 'Recap')],
  ])('allows %s', (_, change) => {
    expect(breaksLocks(model, start(), change(start()))).toBe(false);
  });

  it('lets an earlier edit of a session that has since locked stay, or go back', () => {
    const edited = renamed(start(), 's-done', 'Mine');
    expect(breaksLocks(model, edited, setWeekNote(edited, 2, 'x'))).toBe(false);
    expect(breaksLocks(model, edited, start())).toBe(false);
    expect(breaksLocks(model, edited, renamed(edited, 's-done', 'Again'))).toBe(true);
  });

  it('refuses removing a week that holds a locked session or a past day', () => {
    const doc = start();
    expect(changesFrozenWeek(model, doc, ok(deleteWeek(doc, 2)))).toBe(true);
    expect(changesFrozenWeek(model, doc, ok(deleteWeek(doc, 3)))).toBe(false);
  });
});

describe('pinLocked', () => {
  it('keeps a locked session as the document has it, once', () => {
    const current = start();
    const older = ok(moveSession(renamed(current, 's-done', 'Old name'), 's-done', 3, 1));
    const pinned = pinLocked(model, current, older);
    expect(locateSession(pinned, 's-done')!.session.name).toBe('Upper');
    expect([idsOn(pinned, 1, 1), idsOn(pinned, 3, 1)]).toEqual([['s-done'], []]);
  });

  it('drops a new session the step would put on a past day, and takes the rest of the step', () => {
    const current = start();
    const snapshot = setWeekNote(ok(addSession(current, 2, 2, extra('gone'))), 2, 'Deload');
    const pinned = pinLocked(model, current, snapshot);
    expect(idsOn(pinned, 2, 2)).toEqual([]);
    expect(pinned.weeks[1]!.note).toBe('Deload');
  });

  it('leaves an open session where it is when the step would move it into the past', () => {
    const current = start();
    const pinned = pinLocked(model, current, ok(moveSession(current, 's-open', 2, 1)));
    expect([idsOn(pinned, 2, 1), idsOn(pinned, 2, 5)]).toEqual([[], ['s-open']]);
  });
});

describe('whole-week actions around locks', () => {
  it('moves a weekday only in the weeks it can, and leaves the plan when it can in none', () => {
    expect(weeksLockedForMove(start(), 5, 6, skips)).toEqual([1]);
    const moved = ok(moveDay(start(), 5, 6, skips));
    expect([idsOn(moved, 2, 6), moved.trainingDays]).toEqual([['s-open'], [1, 3]]);
    const source = { ...start(), weeks: start().weeks.slice(0, 2) };
    expect(ok(moveDay(source, 1, 2, skips))).toBe(source);
  });

  it('copies a weekday into open weeks and reports the locked ones', () => {
    const result = copyDay(start(), 5, 6, 'append', 'keep', skips);
    expect([result.locked, idsOn(result.doc, 2, 6).length]).toEqual([undefined, 1]);
    const onto = copyDay(start(), 1, 4, 'append', 'keep', skips);
    expect(onto.locked).toEqual([1]);
  });

  it('copies a week around past days and locked sessions', () => {
    const copied = ok(copyWeek(start(), 1, 2, 'replace', 'keep', skips));
    expect([idsOn(copied, 2, 1), idsOn(copied, 2, 2), idsOn(copied, 2, 4).length, idsOn(copied, 2, 5)]).toEqual([[], [], 1, []]);
    const past = start();
    expect(ok(copyWeek(past, 3, 1, 'replace', 'keep', skips))).toBe(past);
  });

  it('clears only what is open', () => {
    const cleared = ok(clearWeek(start(), 2, skips));
    expect(idsOn(cleared, 2, 5)).toEqual([]);
    const past = start();
    expect(ok(clearWeek(past, 1, skips))).toBe(past);
  });

  it('puts a weekday note on the coming weeks only', () => {
    const noted = setDayNoteInAllWeeks(start(), 1, 'Walk', skips);
    expect([noteOn(noted, 1, 1), noteOn(noted, 2, 1), noteOn(noted, 3, 1)]).toEqual([undefined, undefined, 'Walk']);
    expect(breaksLocks(model, start(), noted)).toBe(false);
  });

  it('applies a template around past days', () => {
    const draft = start();
    const template = { weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [extra('t')] }, { dayOfWeek: 6, sessions: [extra('u')] }] }], trainingDays: [1] };
    const applied = applyTrainingTemplate(draft, template, new Set(), true, skips);
    expect(applied.weeks[0]).toEqual(draft.weeks[0]);
    expect([idsOn(applied, 2, 1), idsOn(applied, 2, 5), idsOn(applied, 2, 6).length]).toEqual([[], [], 1]);
    expect(breaksLocks(model, draft, applied)).toBe(false);
  });
});

describe('the week cap around a locked session', () => {
  it('counts what a replace has to keep', () => {
    const full = start();
    full.weeks[2]!.days![5]!.sessions = Array.from({ length: 14 }, (_, index) => extra(`e${index}`));
    expect(copyWeek(full, 3, 2, 'replace', 'keep', skips)).toEqual({ ok: true, doc: expect.anything() });
    full.weeks[1]!.days![4]!.sessions = [extra('kept')];
    const locked = { ...skips, session: (sessionId: string) => sessionId === 'kept' };
    expect(copyWeek(full, 3, 2, 'replace', 'keep', locked)).toEqual({ ok: false, reason: 'weekSessions' });
  });
});

describe('restoring a refused item', () => {
  // s-up is open on Friday of week 2; a second past session and a past note give the order and note cases something to hold.
  const plan = lockedPlan();
  plan.weeks![0]!.days![0]!.sessions!.push({ ...extra('s-second'), order: 2 });
  plan.weeks![0]!.days![0]!.note = 'Stored note';
  const stored = buildLockModel(plan);
  const base = () => docFromPlan(plan);

  it.each<[string, (doc: ClientPlanDoc) => ClientPlanDoc, string]>([
    ['a changed locked session', (doc) => renamed(doc, 's-done', 'Changed'), 'session|s-done'],
    ['a moved locked session', (doc) => ok(moveSession(doc, 's-partly', 3, 1)), 'session|s-partly'],
    ['a deleted locked session', (doc) => removeSession(doc, 's-missed'), 'session|s-missed'],
    ['a new session on a past day', (doc) => ok(addSession(doc, 2, 1, extra('new'))), 'session|new'],
    ['an open session moved onto a past day', (doc) => ok(moveSession(doc, 's-open', 2, 2)), 'session|s-open'],
    ['a past day note', (doc) => setDayNote(doc, 1, 1, 'Mine'), 'note|1|1'],
    ['a reordered past day', (doc) => ok(moveSession(doc, 's-second', 1, 1, 0)), 'order|1|1'],
  ])('undoes %s, and undo and redo keep it that way', (_, change, key) => {
    const refused = change(base());
    const conflicts = findLockConflicts(stored, refused);
    expect(conflicts.map((conflict) => conflict.key)).toContain(key);

    const restored = restoreConflict(stored, refused, conflicts.find((conflict) => conflict.key === key)!)!;

    expect(findLockConflicts(stored, restored)).toEqual([]);
    expect(breaksLocks(stored, refused, restored)).toBe(false);
    const undone = pinLocked(stored, restored, base());
    expect(findLockConflicts(stored, undone)).toEqual([]);
    const redone = pinLocked(stored, undone, restored);
    expect(findLockConflicts(stored, redone)).toEqual([]);
    const ids = (doc: ClientPlanDoc) => doc.weeks.flatMap((week) => week.days!.flatMap((day) => (day.sessions ?? []).map((s) => s.sessionId)));
    expect(new Set(ids(redone)).size).toBe(ids(redone).length);
    expect(ids(redone).sort()).toEqual(ids(restored).sort());
  });

  it('has nothing to restore into once the stored week is gone', () => {
    const current = docFromPlan(plan);
    const gone = { ...current, weeks: current.weeks.slice(1) };
    const conflict = findLockConflicts(stored, gone).find((candidate) => candidate.key === 'session|s-done')!;
    expect(restoreConflict(stored, gone, conflict)).toBeUndefined();
  });
});

describe('the summary of a day', () => {
  it.each([
    [['done', 'done'], 'done'],
    [['missed', 'missed'], 'missed'],
    [['done', 'missed'], 'partly'],
    [['partly', 'missed'], 'partly'],
    [['done', 'partly'], 'partly'],
    [['done', undefined], 'done'],
    [[undefined], undefined],
    [[], undefined],
  ] as const)('reads %j as %s', (statuses, expected) => {
    expect(daySummary([...statuses])).toBe(expected);
  });
});
