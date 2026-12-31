import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Utensils } from 'lucide-react';
import CopyPlanFromClientDialog from '@/components/client-detail/nutrition/CopyPlanFromClientDialog';
import PlanEmptyState, { type EmptyStateTone } from '@/components/client-detail/plan-tab/PlanEmptyState';
import { useNutritionPlanStarts } from '@/components/client-detail/nutrition/useNutritionPlanStarts';
import type { GetClientDashboardResponse } from '@/api/generated';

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

/**
 * Nutrition tab for a client with neither an Active plan nor a Draft: a hero
 * card with a scrolling row of templates (those fitting the client's goal first,
 * marked Recommended, then the rest), and the ways to start. "Use <template>" and "Start blank" create a Draft that
 * starts next Monday; "Copy from another client" opens a picker.
 */
export default function NutritionEmptyState({ clientId, dashboard }: Props) {
  const { t } = useTranslation();
  const [copyOpen, setCopyOpen] = useState(false);
  // A client outside the coach's plan cannot get a new plan: show a paywall instead of the templates.
  const outsidePlan = dashboard.isOutsidePlan === true;
  const starts = useNutritionPlanStarts(clientId, dashboard, { loadTemplates: !outsidePlan });

  return (
    <PlanEmptyState
      firstName={starts.firstName}
      icon={Utensils}
      tone={TONE}
      copyKey="clientDetail.nutrition.empty"
      label={t('clientDetail.nutrition.empty.label')}
      outsidePlan={outsidePlan}
      matchedLine={starts.matchedLine}
      templates={starts.templates}
      isPending={starts.isPending}
      isError={starts.isError}
      onRetry={starts.retry}
      selected={starts.selected}
      onSelect={starts.select}
      onUse={starts.createFromTemplate}
      useDisabled={starts.instantiating}
      onCopy={() => setCopyOpen(true)}
      copyDisabled={starts.startingBlank}
      onBlank={starts.startBlank}
      blankDisabled={starts.startingBlank || starts.instantiating}
      browseHref="/plan-templates"
    >
      <CopyPlanFromClientDialog open={copyOpen} onOpenChange={setCopyOpen} clientId={clientId} />
    </PlanEmptyState>
  );
}
