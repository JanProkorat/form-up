import { useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GetClientDashboardResponse } from '@/api/generated';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import NextPlanCard from '@/components/client-detail/plan-tab/NextPlanCard';
import TemplatePickerDialog from '@/components/client-detail/plan-tab/TemplatePickerDialog';
import type { LastPlan } from '@/components/client-detail/plan-tab/lastPlan';
import CopyTrainingPlanFromClientDialog from '@/components/client-detail/training/CopyTrainingPlanFromClientDialog';
import { TEMPLATE_TONE, useTrainingPlanStarts } from '@/components/client-detail/training/useTrainingPlanStarts';
import PaywallDialog from '@/components/subscription/PaywallDialog';
import { useCopyTrainingPlan } from '@/hooks/useCopyTrainingPlan';

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
  lastPlan: LastPlan;
}

/** The training plan's "Time for the next plan" card: its four ways and their dialogs. */
export default function TrainingNextPlanCard({ clientId, dashboard, lastPlan }: Props) {
  const { t } = useTranslation();
  const starts = useTrainingPlanStarts(clientId, dashboard);
  const duplicate = useCopyTrainingPlan(clientId, { onOverPlanLimit: () => starts.setOverLimitOpen(true) });
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const { firstName } = starts;
  const lastPlanId = lastPlan.plan?.planId;

  return (
    <NextPlanCard
      icon={CalendarRange}
      tone={TEMPLATE_TONE}
      copyKey="clientDetail.training.next"
      firstName={firstName}
      lastPlan={{ name: lastPlan.plan?.name, end: lastPlan.end, isPending: lastPlan.status === 'pending' }}
      outsidePlan={starts.outsidePlan}
      disabled={starts.busy || duplicate.isPending}
      continueDisabled={!lastPlanId}
      onContinue={() => lastPlanId && duplicate.mutate(lastPlanId)}
      onTemplate={() => setTemplatesOpen(true)}
      onCopy={() => setCopyOpen(true)}
      onScratch={starts.startBlank}
    >
      <TemplatePickerDialog
        open={templatesOpen}
        onOpenChange={setTemplatesOpen}
        title={t('clientDetail.training.next.template.dialogTitle')}
        icon={CalendarRange}
        tone={TEMPLATE_TONE}
        copyKey="clientDetail.training.empty"
        matchedLine={starts.matchedLine}
        templates={starts.templates}
        isPending={starts.isPending}
        isError={starts.isError}
        onRetry={starts.retry}
        selected={starts.selected}
        onSelect={starts.select}
        onUse={() => {
          // The paywalls and the error toast show on the page, not over the picker.
          setTemplatesOpen(false);
          starts.createFromTemplate();
        }}
        useDisabled={starts.busy}
        browseHref="/training-templates"
      />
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
    </NextPlanCard>
  );
}
