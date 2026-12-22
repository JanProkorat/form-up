import { describe, expect, it } from 'vitest';
import {
  addWeek,
  clearWeek,
  copyLastWeek,
  copyWeek,
  deleteWeek,
  docFromDetail,
  duplicateWeek,
  editorReducer,
  initialState,
  insertWeek,
  moveDay,
  moveWeek,
  setWeekNote,
  type OpResult,
  type TemplateDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { templateDetail } from '@/test/trainingTemplateEditor';

/** Weeks with the given numbers, each a copy of the fake's first week. */
function doc(...numbers: number[]): TemplateDoc {
  const base = docFromDetail(templateDetail());
  const source = base.weeks[0]!;
  return { ...base, weeks: numbers.map((weekNumber) => ({ ...source, weekNumber, days: [...(source.days ?? [])] })) };
}

function refused(before: TemplateDoc, published: number[], run: (doc: TemplateDoc) => OpResult): boolean {
  const result = run(before);
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return changesPublishedWeek(before, result.doc, new Set(published));
}

describe('changesPublishedWeek', () => {
  it.each<[string, number[], number[], (doc: TemplateDoc) => OpResult]>([
    ['insert above a published week', [1, 2, 3], [2], (d) => insertWeek(d, 1)],
    ['insert at the start', [1, 2, 3], [3], (d) => insertWeek(d, 0)],
    ['delete a published week', [1, 2, 3], [2], (d) => deleteWeek(d, 2)],
    ['delete the published last week', [1, 2, 3], [3], (d) => deleteWeek(d, 3)],
    ['delete a week above a published one', [1, 2, 3], [2], (d) => deleteWeek(d, 1)],
    ['move a published week', [1, 2, 3], [1], (d) => moveWeek(d, 1, 3)],
    ['move another week across a published one', [1, 2, 3], [2], (d) => moveWeek(d, 3, 1)],
    ['duplicate above a published week', [1, 2, 3], [2], (d) => duplicateWeek(d, 1)],
    ['copy the last week over a number gap', [1, 2, 4], [4], (d) => copyLastWeek(d, false)],
    ['insert below that closes a number gap', [1, 3], [3], (d) => insertWeek(d, 2)],
  ])('refuses: %s', (_, numbers, published, run) => {
    expect(refused(doc(...numbers), published, run)).toBe(true);
  });

  it.each<[string, number[], number[], (doc: TemplateDoc) => OpResult]>([
    ['append an empty week', [1, 2], [2], addWeek],
    ['append after a number gap', [1, 3], [3], addWeek],
    ['copy the last published week', [1, 2], [2], (d) => copyLastWeek(d, true)],
    ['duplicate the last published week', [1, 2], [2], (d) => duplicateWeek(d, 2)],
    ['insert below the published weeks', [1, 2, 3], [1], (d) => insertWeek(d, 1)],
    ['move drafts below a published week', [1, 2, 3], [1], (d) => moveWeek(d, 3, 2)],
    ['clear a published week', [1, 2], [1], (d) => clearWeek(d, 1)],
    ['copy a week onto a published one', [1, 2], [2], (d) => copyWeek(d, 1, 2, 'replace')],
    ['move a weekday in every week', [1, 2], [1, 2], (d) => moveDay(d, 1, 3)],
    ['edit a week note', [1, 2], [1], (d) => ({ ok: true, doc: setWeekNote(d, 1, 'Deload') })],
    ['any change with nothing published', [1, 2, 3], [], (d) => moveWeek(d, 1, 3)],
  ])('allows: %s', (_, numbers, published, run) => {
    expect(refused(doc(...numbers), published, run)).toBe(false);
  });
});

describe('changesPublishedWeek after a save', () => {
  /** An insert that was saved: the server's copy replaced the document, so every week list is a new one. */
  function savedInsert() {
    const inserted = editorReducer(initialState(doc(1, 2)), { type: 'edit', update: withInsert, coalesceKey: null });
    return editorReducer(inserted, { type: 'saved', baseline: structuredClone(inserted.doc), sent: inserted.doc });
  }

  function withInsert(d: TemplateDoc): TemplateDoc {
    const result = insertWeek(d, 0);
    return result.ok ? result.doc : d;
  }

  it('still refuses an undo that would renumber a published week', () => {
    const state = savedInsert();
    expect(changesPublishedWeek(state.doc, state.past.at(-1)!, new Set([2]))).toBe(true);
  });
});
