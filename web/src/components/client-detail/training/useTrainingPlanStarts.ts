import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { GetClientDashboardResponse } from '@/api/generated';
import { instantiateTrainingTemplate, listTrainingTemplates } from '@/api/training-plan-templates';
import { createTrainingPlan } from '@/api/training-plans';
import type {
  TemplateCard,
  TemplateMatchLine,
  TemplatePickerTone,
} from '@/components/client-detail/plan-tab/TemplatePicker';
import { nextMondayIso } from '@/components/client-detail/plan-tab/planView';
import {
  matchTrainingTemplates,
  trainingCriteria,
  type MatchedTemplate,
} from '@/components/training/plan-editor/trainingTemplateMatching';
import { useSubscription } from '@/hooks/useSubscriptionQueries';
import { showApiError, showSuccess } from '@/lib/api-errors';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';

/** One page holds every template a coach realistically has; matching needs them all. */
const TEMPLATE_PARAMS = { page: 1, pageSize: 100 };

export const TEMPLATE_TONE: TemplatePickerTone = {
  iconBox: 'bg-training-soft',
  icon: 'text-training-ink',
  near: 'text-training-ink',
};

interface RowTemplate extends MatchedTemplate {
  recommended: boolean;
}

/**
 * The matched templates and the two ways that create a plan here (from a template, from scratch), both a Draft starting
 * next Monday, with the paywalls they can run into.
 */
export function useTrainingPlanStarts(clientId: string, dashboard: GetClientDashboardResponse) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const subscription = useSubscription();
  const [pickedId, setPickedId] = useState<string | undefined>();
  const [templatePaywallOpen, setTemplatePaywallOpen] = useState(false);
  const [overLimitOpen, setOverLimitOpen] = useState(false);
  const firstName = dashboard.firstName ?? '';
  const onboarding = dashboard.onboarding;
  const criteria = useMemo(() => trainingCriteria(onboarding), [onboarding]);
  const outsidePlan = dashboard.isOutsidePlan === true;

  const templatesQuery = useQuery({
    queryKey: ['training-templates', 'list', TEMPLATE_PARAMS],
    queryFn: () => listTrainingTemplates(TEMPLATE_PARAMS),
    enabled: !outsidePlan,
  });

  const items = useMemo<RowTemplate[]>(() => {
    const { matched, others } = matchTrainingTemplates(templatesQuery.data?.items ?? [], criteria);
    return [
      ...matched.map((item) => ({ ...item, recommended: true })),
      ...others.map((item) => ({ ...item, recommended: false })),
    ];
  }, [templatesQuery.data, criteria]);

  function card({ template, goalMatch, daysMatch, recommended }: RowTemplate): TemplateCard {
    const days = template.daysPerWeek ?? 0;
    const matches: TemplateMatchLine[] = [];
    if (criteria.goal && template.goal) {
      matches.push({
        level: goalMatch ? 'match' : 'near',
        text: t(`trainingTemplates.goals.goal_${template.goal}`),
      });
    }
    if (criteria.daysPerWeek && days > 0) {
      matches.push(
        daysMatch
          ? { level: 'match', text: t('clientDetail.training.empty.days', { count: days }) }
          : { level: 'near', text: t('clientDetail.training.empty.nearDays', { days, wanted: criteria.daysPerWeek }) },
      );
    }
    return {
      id: template.templateId ?? '',
      name: template.name,
      description: template.description,
      facts: [
        t('clientDetail.training.empty.weeks', { count: template.weekCount ?? 0 }),
        days > 0 ? t('clientDetail.training.empty.days', { count: days }) : undefined,
        template.avgSessionMinutes
          ? t('clientDetail.training.empty.minutes', { minutes: template.avgSessionMinutes })
          : undefined,
        template.difficulty ? t(`enums.difficulty.${template.difficulty}`) : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
      recommended,
      matches,
    };
  }

  const cards = items.map(card);
  const selected = cards.find((c) => c.id === pickedId) ?? cards[0];

  const refreshPlans = () => queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
  const planCreated = () =>
    Promise.all([refreshPlans(), queryClient.invalidateQueries({ queryKey: ['client-dashboard', clientId] })]);
  const planFailed = (error: unknown, fallbackKey: string) => {
    if (isClientOverPlanLimit(error)) {
      setOverLimitOpen(true);
      return;
    }
    showApiError(error, fallbackKey);
    // Another plan may have taken the weeks, or the template may be gone.
    void refreshPlans();
    void queryClient.invalidateQueries({ queryKey: ['training-templates'] });
  };

  const instantiate = useMutation({
    mutationFn: (template: TemplateCard) =>
      instantiateTrainingTemplate(template.id, {
        clientId,
        name: template.name ?? '',
        startDate: nextMondayIso(),
      }),
    onSuccess: async () => {
      showSuccess('clientDetail.training.empty.useSuccess');
      await planCreated();
    },
    onError: (error) => planFailed(error, 'clientDetail.training.empty.useError'),
  });

  const startBlank = useMutation({
    mutationFn: () =>
      createTrainingPlan({
        clientId,
        name: t('clientDetail.training.empty.blankPlanName'),
        weekCount: 1,
        startDate: nextMondayIso(),
      }),
    onSuccess: async (plan) => {
      await planCreated();
      if (plan.planId) {
        navigate(`/clients/${clientId}/training/${plan.planId}`);
      }
    },
    onError: (error) => planFailed(error, 'clientDetail.training.empty.blankError'),
  });

  const goal = onboarding?.primaryGoal;
  const matchedLine = [
    t('clientDetail.training.empty.matchedTo', { name: firstName }),
    goal ? t('clientDetail.training.empty.matchGoal', { goal: t(`clients.values.${goal}`, { defaultValue: goal }) }) : undefined,
    criteria.daysPerWeek ? t('clientDetail.training.empty.days', { count: criteria.daysPerWeek }) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  /** Creates a plan from the selected template, or opens the paywall when templates are not on the plan. */
  function createFromTemplate() {
    if (!subscription.isEntitled('canUsePlanTemplates')) {
      setTemplatePaywallOpen(true);
    } else if (selected) {
      instantiate.mutate(selected);
    }
  }

  return {
    firstName,
    outsidePlan,
    matchedLine,
    templates: cards,
    selected,
    select: setPickedId,
    isPending: templatesQuery.isPending,
    isError: templatesQuery.isError,
    retry: () => void templatesQuery.refetch(),
    createFromTemplate,
    startBlank: () => startBlank.mutate(),
    busy: instantiate.isPending || startBlank.isPending,
    templatePaywallOpen,
    setTemplatePaywallOpen,
    overLimitOpen,
    setOverLimitOpen,
  };
}
