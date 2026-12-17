import { describe, expect, it } from 'vitest';
import {
  hitLabelZone,
  labelDragView,
  labelGapMove,
  type FrozenBand,
  type LabelDragBase,
} from '@/components/plan-editor/plan-editor-library';
import type { EditorDocument } from '@/components/plan-editor/plan-editor-types';

/** Three row bands of 100px with a 10px gap between them, 0-100, 110-210 and 220-320 down; 0-500 across. */
const ROWS: FrozenBand[] = [0, 1, 2].map((index) => ({
  index,
  left: 0,
  right: 500,
  top: index * 110,
  bottom: index * 110 + 100,
}));

/** Seven day bands of 100px wide with a 10px gap, from weekday 1; 0-300 down. */
const DAYS: FrozenBand[] = [1, 2, 3, 4, 5, 6, 7].map((index) => ({
  index,
  left: (index - 1) * 110,
  right: (index - 1) * 110 + 100,
  top: 0,
  bottom: 300,
}));

describe('hitLabelZone', () => {
  it('is onto a band in the middle half of it', () => {
    expect(hitLabelZone(ROWS, 'row', 250, 160)).toEqual({ kind: 'onto', index: 1 });
    expect(hitLabelZone(ROWS, 'row', 250, 135)).toEqual({ kind: 'onto', index: 1 });
    expect(hitLabelZone(ROWS, 'row', 250, 185)).toEqual({ kind: 'onto', index: 1 });
  });

  it('is the gap on a side in the outer quarter of a band that has a neighbour there', () => {
    expect(hitLabelZone(ROWS, 'row', 250, 120)).toEqual({ kind: 'gap', before: 1 });
    expect(hitLabelZone(ROWS, 'row', 250, 200)).toEqual({ kind: 'gap', before: 2 });
  });

  it('is the space between two bands', () => {
    expect(hitLabelZone(ROWS, 'row', 250, 105)).toEqual({ kind: 'gap', before: 1 });
    expect(hitLabelZone(ROWS, 'row', 250, 215)).toEqual({ kind: 'gap', before: 2 });
  });

  it('is the gap at an end in the outer quarter of the first or last band', () => {
    expect(hitLabelZone(ROWS, 'row', 250, 5)).toEqual({ kind: 'gap', before: 0 });
    expect(hitLabelZone(ROWS, 'row', 250, 315)).toEqual({ kind: 'gap', before: 3 });
    expect(hitLabelZone(DAYS, 'day', 10, 150)).toEqual({ kind: 'gap', before: 1 });
    expect(hitLabelZone(DAYS, 'day', 750, 150)).toEqual({ kind: 'gap', before: 8 });
  });

  it('is onto the first and last band in their middle half', () => {
    expect(hitLabelZone(ROWS, 'row', 250, 50)).toEqual({ kind: 'onto', index: 0 });
    expect(hitLabelZone(ROWS, 'row', 250, 270)).toEqual({ kind: 'onto', index: 2 });
  });

  it('is the gap at an end beyond the first or last band', () => {
    expect(hitLabelZone(ROWS, 'row', 250, -20)).toEqual({ kind: 'gap', before: 0 });
    expect(hitLabelZone(ROWS, 'row', 250, 400)).toEqual({ kind: 'gap', before: 3 });
  });

  it('is nothing outside the bands across the axis, or without bands', () => {
    expect(hitLabelZone(ROWS, 'row', 600, 160)).toBeNull();
    expect(hitLabelZone(ROWS, 'row', -5, 160)).toBeNull();
    expect(hitLabelZone([], 'row', 0, 0)).toBeNull();
  });

  it('reads x for days', () => {
    expect(hitLabelZone(DAYS, 'day', 160, 150)).toEqual({ kind: 'onto', index: 2 });
    expect(hitLabelZone(DAYS, 'day', 105, 150)).toEqual({ kind: 'gap', before: 2 });
    expect(hitLabelZone(DAYS, 'day', 120, 150)).toEqual({ kind: 'gap', before: 2 });
    expect(hitLabelZone(DAYS, 'day', 1000, 150)).toEqual({ kind: 'gap', before: 8 });
    expect(hitLabelZone(DAYS, 'day', 160, 400)).toBeNull();
  });

  it('does not depend on the order the bands are measured in', () => {
    expect(hitLabelZone([...ROWS].reverse(), 'row', 250, 120)).toEqual({ kind: 'gap', before: 1 });
  });
});

describe('labelGapMove', () => {
  it('moves to the gap, shifting what lies between', () => {
    expect(labelGapMove('row', 0, 2)).toEqual({ axis: 'row', from: 0, to: 1 });
    expect(labelGapMove('row', 2, 0)).toEqual({ axis: 'row', from: 2, to: 0 });
    expect(labelGapMove('day', 1, 8)).toEqual({ axis: 'day', from: 1, to: 7 });
    expect(labelGapMove('day', 7, 1)).toEqual({ axis: 'day', from: 7, to: 1 });
  });

  it('is nothing for the gaps right before and after the dragged one', () => {
    expect(labelGapMove('row', 1, 1)).toBeNull();
    expect(labelGapMove('row', 1, 2)).toBeNull();
    expect(labelGapMove('day', 7, 8)).toBeNull();
    expect(labelGapMove('day', 1, 1)).toBeNull();
  });
});

describe('labelDragView', () => {
  const doc: EditorDocument = { name: 'Plan', targets: {}, weeks: [{ weekNumber: 1, days: [] }] };
  const base: LabelDragBase = { axis: 'row', source: 1, tiles: [] };

  it('shows onto as the target, copying, with no gap and nothing to slide', () => {
    const view = labelDragView(doc, 0, base, { kind: 'onto', index: 2 });
    expect(view).toMatchObject({ target: 2, gap: null, moves: [] });
  });

  it('shows a gap as the line, with no target', () => {
    const view = labelDragView(doc, 0, base, { kind: 'gap', before: 3 });
    expect(view).toMatchObject({ target: null, gap: 3, moves: [] });
  });

  it('shows nothing for the dragged one or the gaps next to it', () => {
    for (const zone of [
      { kind: 'onto', index: 1 },
      { kind: 'gap', before: 1 },
      { kind: 'gap', before: 2 },
      null,
    ] as const) {
      expect(labelDragView(doc, 0, base, zone)).toMatchObject({ target: null, gap: null });
    }
  });
});
