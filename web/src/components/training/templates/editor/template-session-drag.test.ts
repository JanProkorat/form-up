import { afterEach, describe, expect, it } from 'vitest';
import { releasedOverPopover } from '@/components/training/templates/editor/template-session-drag';

function mountPopover(box: { left: number; top: number; right: number; bottom: number }) {
  const element = document.createElement('div');
  element.setAttribute('data-session-popover', '');
  element.getBoundingClientRect = () => ({ ...box, x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top, toJSON: () => box });
  document.body.appendChild(element);
}

describe('releasedOverPopover', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is true for a release inside the open popover and false outside it', () => {
    mountPopover({ left: 400, top: 170, right: 980, bottom: 740 });

    expect(releasedOverPopover({ x: 600, y: 400 })).toBe(true);
    expect(releasedOverPopover({ x: 1000, y: 400 })).toBe(false);
    expect(releasedOverPopover({ x: 600, y: 120 })).toBe(false);
  });

  it('is false with no popover open or no pointer position', () => {
    expect(releasedOverPopover({ x: 600, y: 400 })).toBe(false);
    mountPopover({ left: 400, top: 170, right: 980, bottom: 740 });
    expect(releasedOverPopover(null)).toBe(false);
  });
});
