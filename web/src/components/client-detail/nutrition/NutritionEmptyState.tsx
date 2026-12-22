import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Utensils } from 'lucide-react';
import { instantiatePlanTemplate } from '@/api/nutrition-plan-templates';
import { createPlan } from '@/api/plans';
import CopyPlanFromClientDialog from '@/components/client-detail/nutrition/CopyPlanFromClientDialog';
import PlanEmptyState, {
  type EmptyStateTone,
  type TemplateCard,
  type TemplateMatchLine,
} from '@/components/client-detail/plan-tab/PlanEmptyState';
import { getErrorStatus, showApiError, showSuccess } from '@/lib/api-errors';
import type { GetClientDashboardResponse } from '@/api/generated';
import { nextMondayIso } from '@/components/client-detail/nutrition/nutritionPlanView';
import {
  criteriaFromOnboarding,
  rankTemplates,
  type KcalMatch,
  type RankedTemplate,
} from '@/components/client-plan-editor/templateMatching';
import { useClientMatchedTemplates } from '@/hooks/usePlanTemplatesQueries';

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
}

const TONE: EmptyStateTone = {
  iconBox: 'bg-nutrition-soft',
  icon: 'text-nutrition-ink',
  near: 'text-error',
  eyebrow: { dot: 'bg-nutrition', text: 'text-nutrition-ink' },
};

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

/**
 * Nutrition tab for a client with neither an Active plan nor a Draft: a hero
 * card with a scrolling row of templates (those fitting the client's goal first,
 * marked Recommended, then the rest), and the ways to start. "Use <template>" and "Start blank" create a Draft that
 * starts next Monday; "Copy from another client" opens a picker.
 */
export default function NutritionEmptyState({ clientId, dashboard }: Props) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pickedId, setPickedId] = useState<string | undefined>();
  const [copyOpen, setCopyOpen] = useState(false);
  const locale = i18n.language;
  const firstName = dashboard.firstName ?? '';
  const onboarding = dashboard.onboarding;
  const clientKcal = onboarding?.adjustedKcal;

  const criteria = useMemo(
    () => criteriaFromOnboarding(onboarding, clientKcal),
    [onboarding, clientKcal],
  );
  // A client outside the coach's plan cannot get a new plan: show a paywall instead of the templates.
  const outsidePlan = dashboard.isOutsidePlan === true;
  const { goalQuery, allQuery } = useClientMatchedTemplates(criteria.goal, !outsidePlan);
  const hasGoal = criteria.goal !== undefined;
  const isPending = allQuery.isPending || (hasGoal && goalQuery.isPending);
  const isError = allQuery.isError || (hasGoal && goalQuery.isError);

  const items = useMemo<RowTemplate[]>(() => {
    const { matched, others } = rankTemplates(goalQuery.data?.templates ?? [], allQuery.data?.templates ?? [], criteria);
    return [
      ...matched.map((item) => ({ ...item, recommended: true })),
      ...others.map((item) => ({ ...item, recommended: false })),
    ];
  }, [goalQuery.data, allQuery.data, criteria]);

  const selected: RowTemplate | undefined = items.find((r) => r.template.templateId === pickedId) ?? items[0];

  const instantiateMutation = useMutation({
    mutationFn: (template: RankedTemplate) =>
      instantiatePlanTemplate(template.template.templateId ?? '', {
        clientId: dashboard.clientPublicId ?? clientId,
        name: template.template.name ?? '',
        startDate: nextMondayIso(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
      void queryClient.invalidateQueries({ queryKey: ['nutrition-plan-detail'] });
      showSuccess('clientDetail.nutrition.empty.useSuccess');
    },
    onError: (error) => {
      showApiError(error, 'clientDetail.nutrition.empty.useError');
      void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
    },
  });

  const blankMutation = useMutation({
    mutationFn: () =>
      createPlan({
        clientId,
        name: t('clientDetail.nutrition.empty.blankPlanName'),
        weekCount: 1,
        startDate: nextMondayIso(),
      }),
    onSuccess: async (plan) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] }),
        queryClient.invalidateQueries({ queryKey: ['client-dashboard', clientId] }),
      ]);
      if (plan.planId) {
        navigate(`/clients/${clientId}/nutrition/plans/${plan.planId}`);
      }
    },
    onError: (error) => {
      showApiError(error, 'clientDetail.nutrition.empty.blankError');
      if (getErrorStatus(error) === 409) {
        void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
      }
    },
  });

  const matchedParts = [
    onboarding?.primaryGoal ? t('clientDetail.nutrition.empty.matchGoal', { goal: t(`nutritionGoals.goal_${onboarding.primaryGoal}`) }) : undefined,
    clientKcal ? t('clientDetail.nutrition.empty.matchKcal', { kcal: clientKcal.toLocaleString(locale) }) : undefined,
  ].filter((part): part is string => Boolean(part));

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

  return (
    <PlanEmptyState
      firstName={firstName}
      icon={Utensils}
      tone={TONE}
      copyKey="clientDetail.nutrition.empty"
      label={t('clientDetail.nutrition.empty.label')}
      outsidePlan={outsidePlan}
      matchedLine={[t('clientDetail.nutrition.empty.matchedTo', { name: firstName }), ...matchedParts].join(' · ')}
      templates={cards}
      isPending={isPending}
      isError={isError}
      onRetry={() => {
        void allQuery.refetch();
        if (hasGoal) {
          void goalQuery.refetch();
        }
      }}
      selected={cards.find((c) => c.id === selected?.template.templateId)}
      onSelect={setPickedId}
      onUse={() => selected && instantiateMutation.mutate(selected)}
      useDisabled={instantiateMutation.isPending}
      onCopy={() => setCopyOpen(true)}
      copyDisabled={blankMutation.isPending}
      onBlank={() => blankMutation.mutate()}
      blankDisabled={blankMutation.isPending || instantiateMutation.isPending}
      browseHref="/plan-templates"
    >
      <CopyPlanFromClientDialog open={copyOpen} onOpenChange={setCopyOpen} clientId={clientId} />
    </PlanEmptyState>
  );
}
