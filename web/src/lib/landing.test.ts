import { describe, expect, it } from 'vitest';
import { defaultLandingPath } from '@/lib/landing';

describe('defaultLandingPath', () => {
  it.each([
    [[]],
    [['Client']],
  ])('sends %j to /clients', (roles) => {
    expect(defaultLandingPath(roles)).toBe('/clients');
  });

  it('matches role names case-insensitively', () => {
    expect(defaultLandingPath(['TRAINER'])).toBe('/overview');
    expect(defaultLandingPath(['nutritionist'])).toBe('/overview');
    expect(defaultLandingPath(['ADMIN'])).toBe('/admin');
  });
});
