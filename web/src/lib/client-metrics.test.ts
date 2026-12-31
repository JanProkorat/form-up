import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { formatSignedNumber } from '@/lib/client-metrics';

describe('formatSignedNumber', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it.each([
    ['cs', '-1,1', '+2,5'],
    ['de', '-1,1', '+2,5'],
    ['en', '-1.1', '+2.5'],
  ])('uses the decimal separator of %s', async (language, loss, gain) => {
    await i18n.changeLanguage(language);

    expect(formatSignedNumber(-1.1)).toBe(loss);
    expect(formatSignedNumber(2.5)).toBe(gain);
    expect(formatSignedNumber(0)).toBe('0');
    expect(formatSignedNumber(-0)).toBe('0');
  });
});
