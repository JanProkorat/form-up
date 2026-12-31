import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { GetClientDashboardResponse } from '@/api/generated';
import { instantiatePlanTemplate } from '@/api/nutrition-plan-templates';
import { createPlan } from '@/api/plans';
import { nextMondayIso } from '@/components/client-detail/nutrition/nutritionPlanView';
import type { TemplateCard, TemplateMatchLine } from '@/components/client-detail/plan-tab/TemplatePicker';
import {
  criteriaFromOnboarding,
  rankTemplates,
  type KcalMatch,
  type RankedTemplate,
} from '@/components/client-plan-editor/templateMatching';
import { useClientMatchedTemplates } from '@/hooks/usePlanTemplatesQueries';
import { getErrorStatus, showApiError, showSuccess } from '@/lib/api-errors';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';

/** A ranked template, flagged when it fits the client's goal (the first group in the row). */
interface RowTemplate extends RankedTemplate {
  recommended: boolean;
}

function kcalLevel(kcal: KcalMatch | null): TemplateMatchLine['level'] | undefined {
  if (kcal === null) {
    return undefined;
  }
  return kcal.kind === 'close' ? 'match' : 'near';
}

interface Options {
  /** False sends no template request. */
  loadTemplates: boolean;
  /** 403 CLIENT_OVER_PLAN_LIMIT: called instead of the error toast, to open the paywall. */
  onOverPlanLimit?: () => void;
}

/**
 * The matched templates and the two ways that create a plan here (from a template, from scratch), both a Draft starting
 * next Monday.
 */
export function useNutritionPlanStarts(
  clientId: string,
  dashboard: GetClientDashboardResponse,
  { loadTemplates, onOverPlanLimit }: Options,
) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pickedId, setPickedId] = useState<string | undefined>();
  const locale = i18n.language;
  const firstName = dashboard.firstName ?? '';
  const onboarding = dashboard.onboarding;
  const clientKcal = onboarding?.adjustedKcal;

  const criteria = useMemo(() => criteriaFromOnboarding(onboarding, clientKcal), [onboarding, clientKcal]);
  const { goalQuery, allQuery } = useClientMatchedTemplates(criteria.goal, loadTemplates);
  const hasGoal = criteria.goal !== undefined;

  const items = useMemo<RowTemplate[]>(() => {
    const { matched, others } = rankTemplates(goalQuery.data?.templates ?? [], allQuery.data?.templates ?? [], criteria);
    return [
      ...matched.map((item) => ({ ...item, recommended: true })),
      ...others.map((item) => ({ ...item, recommended: false })),
    ];
  }, [goalQuery.data, allQuery.data, criteria]);

  function card(item: RowTemplate): TemplateCard {
    const kcal = item.template.avgKcalPerDay;
    const dietKey = item.template.dietaryStyle;
    const matches: TemplateMatchLine[] = [];
    if (item.goalMatch && onboarding?.primaryGoal) {
      matches.push({ level: 'match', text: t(`nutritionGoals.goal_${onboarding.primaryGoal}`) });
    }
    const level = kcalLevel(item.kcal);
    if (level && kcal) {
      matches.push({ level, text: t('clientDetail.nutrition.empty.kcalMatch', { kcal: kcal.toLocaleString(locale) }) });
    }
    if (item.dietMatch && dietKey) {
      matches.push({ level: 'match', text: t(`clientDetail.nutrition.diet.${dietKey}`) });
    }
    return {
      id: item.template.templateId ?? '',
      name: item.template.name,
      description: item.template.description,
      facts: [
        t('clientDetail.nutrition.empty.weeks', { count: item.template.weekCount ?? 0 }),
        kcal ? t('clientDetail.nutrition.current.kcalPerDay', { kcal: kcal.toLocaleString(locale) }) : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
      recommended: item.recommended,
      matches,
    };
  }

  const cards = items.map(card);
  const selected = cards.find((c) => c.id === pickedId) ?? cards[0];

  const refreshPlans = () => queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
  /** Opens the paywall when the client is over the limit; false leaves the error to the caller. */
  const handledOverLimit = (error: unknown): boolean => {
    if (onOverPlanLimit && isClientOverPlanLimit(error)) {
      onOverPlanLimit();
      return true;
    }
    return false;
  };

  const instantiate = useMutation({
    mutationFn: (template: TemplateCard) =>
      instantiatePlanTemplate(template.id, {
        clientId: dashboard.clientPublicId ?? clientId,
        name: template.name ?? '',
        startDate: nextMondayIso(),
      }),
    onSuccess: () => {
      void refreshPlans();
      void queryClient.invalidateQueries({ queryKey: ['nutrition-plan-detail'] });
      showSuccess('clientDetail.nutrition.empty.useSuccess');
    },
    onError: (error) => {
      if (handledOverLimit(error)) {
        return;
      }
      showApiError(error, 'clientDetail.nutrition.empty.useError');
      void refreshPlans();
    },
  });

  const startBlank = useMutation({
    mutationFn: () =>
      createPlan({
        clientId,
        name: t('clientDetail.nutrition.empty.blankPlanName'),
        weekCount: 1,
        startDate: nextMondayIso(),
      }),
    onSuccess: async (plan) => {
      await Promise.all([
        refreshPlans(),
        queryClient.invalidateQueries({ queryKey: ['client-dashboard', clientId] }),
      ]);
      if (plan.planId) {
        navigate(`/clients/${clientId}/nutrition/plans/${plan.planId}`);
      }
    },
    onError: (error) => {
      if (handledOverLimit(error)) {
        return;
      }
      showApiError(error, 'clientDetail.nutrition.empty.blankError');
      if (getErrorStatus(error) === 409) {
        void refreshPlans();
      }
    },
  });

  const matchedParts = [
    onboarding?.primaryGoal
      ? t('clientDetail.nutrition.empty.matchGoal', { goal: t(`nutritionGoals.goal_${onboarding.primaryGoal}`) })
      : undefined,
    clientKcal ? t('clientDetail.nutrition.empty.matchKcal', { kcal: clientKcal.toLocaleString(locale) }) : undefined,
  ].filter((part): part is string => Boolean(part));

  return {
    firstName,
    matchedLine: [t('clientDetail.nutrition.empty.matchedTo', { name: firstName }), ...matchedParts].join(' · '),
    templates: cards,
    selected,
    select: setPickedId,
    isPending: allQuery.isPending || (hasGoal && goalQuery.isPending),
    isError: allQuery.isError || (hasGoal && goalQuery.isError),
    retry: () => {
      void allQuery.refetch();
      if (hasGoal) {
        void goalQuery.refetch();
      }
    },
    createFromTemplate: () => {
      if (selected) {
        instantiate.mutate(selected);
      }
    },
    instantiating: instantiate.isPending,
    startBlank: () => startBlank.mutate(),
    startingBlank: startBlank.isPending,
  };
}
