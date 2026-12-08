import { afterEach, describe, expect, it, vi } from 'vitest';
import { sidePanelStartsOpen } from '@/hooks/useSidePanelStartsOpen';

function stubMatchMedia(matches: boolean) {
  const matchMedia = vi.fn((query: string) => ({ matches, media: query }) as MediaQueryList);
  vi.stubGlobal('matchMedia', matchMedia);
  return matchMedia;
}

describe('sidePanelStartsOpen', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts closed below the md breakpoint', () => {
    const matchMedia = stubMatchMedia(false);
    expect(sidePanelStartsOpen()).toBe(false);
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 768px)');
  });

  it('starts open from the md breakpoint up', () => {
    stubMatchMedia(true);
    expect(sidePanelStartsOpen()).toBe(true);
  });
});
