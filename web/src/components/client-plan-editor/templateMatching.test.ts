import { describe, expect, it } from 'vitest';
import { DietaryPreference, DietaryStyle, type NutritionPlanTemplateSummaryDto } from '@/api/generated';
import { criteriaFromOnboarding, dietMatches, rankTemplates } from './templateMatching';

function template(id: string, dietaryStyle: DietaryStyle): NutritionPlanTemplateSummaryDto {
  return { templateId: id, name: id, dietaryStyle } as NutritionPlanTemplateSummaryDto;
}

describe('dietMatches', () => {
  it('matches a template whose diet the client picked', () => {
    expect(dietMatches(DietaryStyle.Vegan, [DietaryPreference.Keto, DietaryPreference.Vegan])).toBe(true);
    expect(dietMatches(DietaryStyle.Vegetarian, [DietaryPreference.Vegan])).toBe(false);
  });

  it('matches Standard when the client picked none of Vegan, Vegetarian or GlutenFree', () => {
    expect(dietMatches(DietaryStyle.Standard, [DietaryPreference.Keto, DietaryPreference.LowCarb])).toBe(true);
  });

  it('does not match Standard for a client who picked a strict diet', () => {
    expect(dietMatches(DietaryStyle.Standard, [DietaryPreference.Vegan])).toBe(false);
    expect(dietMatches(DietaryStyle.Standard, [DietaryPreference.GlutenFree, DietaryPreference.Keto])).toBe(false);
  });

  it('matches Standard and nothing else for an empty list', () => {
    expect(dietMatches(DietaryStyle.Standard, [])).toBe(true);
    expect(dietMatches(DietaryStyle.Vegan, [])).toBe(false);
  });
});

describe('rankTemplates', () => {
  it('puts diet matches first and flags them', () => {
    const criteria = criteriaFromOnboarding({ dietaryPreferences: [DietaryPreference.Vegan] }, undefined);
    const { others } = rankTemplates([], [template('a-standard', DietaryStyle.Standard), template('b-vegan', DietaryStyle.Vegan)], criteria);
    expect(others.map((item) => [item.template.templateId, item.dietMatch])).toEqual([
      ['b-vegan', true],
      ['a-standard', false],
    ]);
  });
});
