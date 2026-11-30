import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { renderWithProviders } from '@/test/render';
import HomeNutritionists from '@/components/home/HomeNutritionists';

describe('HomeNutritionists shopping list mockup', () => {
  // `lang` is pinned to en for the suite; renderWithProviders resets it per render, this covers the last test.
  afterEach(() => i18n.changeLanguage('en'));

  it.each([
    ['cs', '1,2 kg'],
    ['en', '1.2 kg'],
  ] as const)('formats the weight for %s as %s', (language, expected) => {
    renderWithProviders(<HomeNutritionists />, { language });

    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});
