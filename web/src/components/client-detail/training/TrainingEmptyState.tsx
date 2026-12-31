import { useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GetClientDashboardResponse } from '@/api/generated';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import PlanEmptyState from '@/components/client-detail/plan-tab/PlanEmptyState';
import CopyTrainingPlanFromClientDialog from '@/components/client-detail/training/CopyTrainingPlanFromClientDialog';
import { TEMPLATE_TONE, useTrainingPlanStarts } from '@/components/client-detail/training/useTrainingPlanStarts';
import PaywallDialog from '@/components/subscription/PaywallDialog';

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
}

/**
 * Training tab of a client who never had a plan. "Use <template>" and "Start blank" create a Draft that starts next
 * Monday; "Copy from another client" opens a picker.
 */
export default function TrainingEmptyState({ clientId, dashboard }: Props) {
  const { t } = useTranslation();
  const starts = useTrainingPlanStarts(clientId, dashboard);
  const [copyOpen, setCopyOpen] = useState(false);
  const { firstName } = starts;

  return (
    <PlanEmptyState
      firstName={firstName}
      icon={CalendarRange}
      tone={TEMPLATE_TONE}
      copyKey="clientDetail.training.empty"
      label={t('clientDetail.training.empty.label')}
      outsidePlan={starts.outsidePlan}
      matchedLine={starts.matchedLine}
      templates={starts.templates}
      isPending={starts.isPending}
      isError={starts.isError}
      onRetry={starts.retry}
      selected={starts.selected}
      onSelect={starts.select}
      onUse={starts.createFromTemplate}
      useDisabled={starts.busy}
      onCopy={() => setCopyOpen(true)}
      copyDisabled={starts.busy}
      onBlank={starts.startBlank}
      blankDisabled={starts.busy}
      browseHref="/training-templates"
    >
      <CopyTrainingPlanFromClientDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        clientId={clientId}
        clientFirstName={firstName}
      />
      <PaywallDialog
        open={starts.templatePaywallOpen}
        onOpenChange={starts.setTemplatePaywallOpen}
        feature="planTemplates"
      />
      <OutsidePlanPaywallDialog
        open={starts.overLimitOpen}
        onOpenChange={starts.setOverLimitOpen}
        firstName={firstName}
      />
    </PlanEmptyState>
  );
}
