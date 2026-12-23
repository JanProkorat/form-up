import { TrainingTemplateGoal, type OnboardingDataDto, type TrainingPlanTemplateSummaryDto } from '@/api/generated';

/** The onboarding's desired frequency codes as sessions a week. */
const DAYS_BY_FREQUENCY: Record<string, number> = { TwoPerWeek: 2, ThreePerWeek: 3, FourPerWeek: 4, FivePerWeek: 5 };

export interface TrainingCriteria {
  goal: TrainingTemplateGoal | undefined;
  daysPerWeek: number | undefined;
}

export interface MatchedTemplate {
  template: TrainingPlanTemplateSummaryDto;
  goalMatch: boolean;
  daysMatch: boolean;
}

export function trainingCriteria(onboarding: OnboardingDataDto | undefined): TrainingCriteria {
  return {
    // Template goals are a superset of the client's, matched by name.
    goal: Object.values(TrainingTemplateGoal).find((goal) => goal === onboarding?.primaryGoal),
    daysPerWeek: DAYS_BY_FREQUENCY[onboarding?.desiredTrainingFrequency ?? ''],
  };
}

/** Templates of the client's goal and the rest, each closest to the wanted days a week first, then by name. */
export function matchTrainingTemplates(
  templates: readonly TrainingPlanTemplateSummaryDto[],
  criteria: TrainingCriteria,
): { matched: MatchedTemplate[]; others: MatchedTemplate[] } {
  const wanted = criteria.daysPerWeek;
  const distance = (item: MatchedTemplate) => (wanted === undefined ? 0 : Math.abs((item.template.daysPerWeek ?? 0) - wanted));
  const ranked = templates
    .map((template) => ({
      template,
      goalMatch: criteria.goal !== undefined && template.goal === criteria.goal,
      daysMatch: wanted !== undefined && template.daysPerWeek === wanted,
    }))
    .sort((a, b) => distance(a) - distance(b) || (a.template.name ?? '').localeCompare(b.template.name ?? ''));
  return { matched: ranked.filter((item) => item.goalMatch), others: ranked.filter((item) => !item.goalMatch) };
}
