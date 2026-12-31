import { describe, expect, it } from 'vitest';
import { popupPlacement } from '@/components/training/templates/editor/useSessionPopupPlacement';

const tileAt = (left: number) => ({ left, right: left + 100 });

describe('popupPlacement', () => {
  it.each([
    ['right of a tile near the left edge', 100, { side: 'right', sideOffset: 8 }],
    ['left of a tile near the right edge', 1000, { side: 'left', sideOffset: 8 }],
  ])('opens beside the tile where there is room: %s', (_, left, expected) => {
    expect(popupPlacement(tileAt(left), { left: 0, right: 1200 })).toEqual(expected);
  });

  it('slides over the tile on the roomier side when neither side fits the full width', () => {
    // 384 px free on the left and 284 px on the right, for a 580 px popup.
    expect(popupPlacement(tileAt(400), { left: 0, right: 800 })).toEqual({ side: 'left', sideOffset: -196 });
  });

  it('is only as wide as the area when that is narrower than the popup', () => {
    expect(popupPlacement(tileAt(50), { left: 0, right: 400 })).toEqual({ side: 'right', sideOffset: -134 });
  });
});
