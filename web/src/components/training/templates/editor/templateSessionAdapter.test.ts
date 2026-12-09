import { describe, expect, it } from 'vitest';
import {
  MAX_SESSIONS_PER_WEEK,
  docFromDetail,
  locateSession,
  weekSessionCount,
} from '@/components/training/templates/editor/templateEditorModel';
import {
  blocksFromSession,
  buildCreateSessionRequest,
  copySessionToWeeks,
  linkSessionSource,
  newBlockFromExercise,
  replaceSession,
  sessionFromBlocks,
  type ExerciseIds,
} from '@/components/training/templates/editor/templateSessionAdapter';
import { session, templateDetail } from '@/test/trainingTemplateEditor';

function allIds(s: ReturnType<typeof session>): string[] {
  return [
    s.sessionId ?? '',
    ...(s.workouts ?? []).flatMap((w) => [w.workoutId ?? '', ...(w.exercises ?? []).map((e) => e.exerciseId ?? '')]),
    ...(s.standaloneExercises ?? []).map((e) => e.exerciseId ?? ''),
  ];
}

describe('session <-> block draft round trip', () => {
  it('keeps workout and exercise ids, renumbers orders 0..n-1 and writes edited reps as numbers', () => {
    const original = session('s1', 'Full body', 1, 2);
    const ids: ExerciseIds = new Map();
    const blocks = blocksFromSession(original, ids);
    expect(blocks.map((block) => block.workoutId)).toEqual(['s1-w0', 's1-w1']);

    const edited = blocks.map((block, index) =>
      index === 0 ? { ...block, exercises: block.exercises.map((row) => ({ ...row, sets: row.sets.map((set) => ({ ...set, reps: '12' })) })) } : block,
    );
    const back = sessionFromBlocks(original, edited, ids);

    expect(back.workouts?.map((w) => w.workoutId)).toEqual(['s1-w0', 's1-w1']);
    expect(back.workouts?.map((w) => w.order)).toEqual([0, 1]);
    expect(back.workouts?.[0]?.exercises?.[0]?.exerciseId).toBe('i-Full body 0');
    expect(back.workouts?.[0]?.exercises?.[0]?.sets?.[0]?.reps).toBe(12);
    expect(back.workouts?.[1]?.exercises?.[0]?.sets?.[0]?.reps).toBe(8);
    expect(back.name).toBe('Full body');
  });

  it('mints an id for a new exercise block once and keeps it on the next write', () => {
    const original = session('s2', 'Pull', 1, 1);
    const ids: ExerciseIds = new Map();
    const blocks = blocksFromSession(original, ids);
    const added = newBlockFromExercise({ exerciseId: 'ex-1', name: 'Row' }, ids);

    const first = sessionFromBlocks(original, [...blocks, added], ids);
    const second = sessionFromBlocks(first, [...blocks, added], ids);

    const orders = [...(first.workouts ?? []).map((w) => w.order), ...(first.standaloneExercises ?? []).map((e) => e.order)];
    expect(new Set(orders).size).toBe(orders.length);
    expect(first.standaloneExercises?.[0]?.exerciseId).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.standaloneExercises?.[0]?.exerciseId).toBe(first.standaloneExercises?.[0]?.exerciseId);
    expect(first.standaloneExercises?.[0]?.order).toBe(1);
  });
});

describe('copySessionToWeeks', () => {
  it('copies to the same day of each chosen week with fresh session, workout and exercise ids', () => {
    const doc = docFromDetail(templateDetail());
    const source = locateSession(doc, 's-full');
    expect(source).toBeDefined();

    const result = copySessionToWeeks(doc, 's-full', [1, 2]);

    // Week 1 holds the source: skipped. Week 2 gets the copy on Monday.
    expect(result.copied).toEqual([2]);
    const monday = doc.weeks[1]?.days?.[0]?.sessions ?? [];
    expect(monday).toHaveLength(1);
    const copies = result.doc.weeks[1]?.days?.[0]?.sessions ?? [];
    expect(copies).toHaveLength(2);
    const copy = copies[1];
    expect(copy?.name).toBe('Full body C');
    const sourceIds = new Set(allIds(source!.session));
    expect(allIds(copy!).every((id) => id !== '' && !sourceIds.has(id))).toBe(true);
    // The original document is untouched.
    expect(weekSessionCount(doc.weeks[1]!)).toBe(1);
  });

  it('refuses a week at the 14-session cap on its own and still copies to the others', () => {
    let doc = docFromDetail(templateDetail());
    doc = {
      ...doc,
      weeks: [
        ...doc.weeks,
        {
          weekNumber: 3,
          days: (doc.weeks[0]?.days ?? []).map((day, index) => ({
            dayOfWeek: day.dayOfWeek,
            sessions: index === 1 ? Array.from({ length: MAX_SESSIONS_PER_WEEK }, (_, n) => session(`full-${n}`, `S${n}`, n + 1)) : [],
          })),
        },
        { weekNumber: 4, days: doc.weeks[1]?.days?.map((day) => ({ dayOfWeek: day.dayOfWeek, sessions: [] })) },
      ],
    };

    const result = copySessionToWeeks(doc, 's-full', [2, 3, 4]);

    expect(result.refused).toEqual([{ weekNumber: 3, reason: 'weekSessions' }]);
    expect(result.copied).toEqual([2, 4]);
    expect(weekSessionCount(result.doc.weeks[2]!)).toBe(MAX_SESSIONS_PER_WEEK);
    expect(weekSessionCount(result.doc.weeks[3]!)).toBe(1);
  });
});

describe('save to my sessions', () => {
  it('builds a create request without visibility and links only the chosen session', () => {
    const doc = docFromDetail(templateDetail());
    const found = locateSession(doc, 's-pull')!;

    const request = buildCreateSessionRequest(found.session);
    expect(request.name).toBe('Pull day');
    expect(request.workouts).toHaveLength(2);
    expect('visibility' in request).toBe(false);
    expect(JSON.stringify(request)).not.toContain('allExercises');

    const linked = linkSessionSource(doc, 's-pull', 'lib-1');
    expect(locateSession(linked, 's-pull')?.session.sourceSessionTemplateId).toBe('lib-1');
    expect(locateSession(linked, 's-full')?.session.sourceSessionTemplateId).toBeUndefined();
    expect(linkSessionSource(doc, 'missing', 'lib-1')).toBe(doc);
    expect(replaceSession(doc, 'missing', found.session)).toBe(doc);
  });
});
