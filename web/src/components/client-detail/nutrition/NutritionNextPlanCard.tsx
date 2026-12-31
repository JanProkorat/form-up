import { useState } from 'react';
import { Utensils } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GetClientDashboardResponse } from '@/api/generated';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import CopyPlanFromClientDialog from '@/components/client-detail/nutrition/CopyPlanFromClientDialog';
import { useNutritionPlanStarts } from '@/components/client-detail/nutrition/useNutritionPlanStarts';
import NextPlanCard from '@/components/client-detail/plan-tab/NextPlanCard';
import type { TemplatePickerTone } from '@/components/client-detail/plan-tab/TemplatePicker';
import TemplatePickerDialog from '@/components/client-detail/plan-tab/TemplatePickerDialog';
import type { LastPlan } from '@/components/client-detail/plan-tab/lastPlan';
import PaywallDialog from '@/components/subscription/PaywallDialog';
import { useCopyNutritionPlan } from '@/hooks/useCopyNutritionPlan';
import { useSubscription } from '@/hooks/useSubscriptionQueries';

const TONE: TemplatePickerTone = {
  iconBox: 'bg-nutrition-soft',
  icon: 'text-nutrition-ink',
  near: 'text-error',
};

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
  lastPlan: LastPlan;
}

/** The nutrition plan's "Time for the next plan" card: its four ways and their dialogs. */
export default function NutritionNextPlanCard({ clientId, dashboard, lastPlan }: Props) {
  const { t } = useTranslation();
  const subscription = useSubscription();
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [overLimitOpen, setOverLimitOpen] = useState(false);
  const openOverLimit = () => setOverLimitOpen(true);
  const outsidePlan = dashboard.isOutsidePlan === true;
  const templatesEntitled = subscription.isEntitled('canUsePlanTemplates');
  // Templates answer 403 without the entitlement, so wait until the subscription says which it is.
  const starts = useNutritionPlanStarts(clientId, dashboard, {
    loadTemplates: !outsidePlan && !subscription.query.isLoading && templatesEntitled,
    onOverPlanLimit: openOverLimit,
  });
  const duplicate = useCopyNutritionPlan(clientId, { onOverPlanLimit: openOverLimit });
  const { firstName } = starts;
  const lastPlanId = lastPlan.plan?.planId;

  return (
    <NextPlanCard
      icon={Utensils}
      tone={TONE}
      copyKey="clientDetail.nutrition.next"
      firstName={firstName}
      lastPlan={{ name: lastPlan.plan?.name, end: lastPlan.end, isPending: lastPlan.status === 'pending' }}
      outsidePlan={outsidePlan}
      disabled={starts.instantiating || starts.startingBlank || duplicate.isPending}
      continueDisabled={!lastPlanId}
      onContinue={() => lastPlanId && duplicate.mutate(lastPlanId)}
      onTemplate={() => setTemplatesOpen(true)}
      onCopy={() => setCopyOpen(true)}
      onScratch={starts.startBlank}
    >
      <TemplatePickerDialog
        open={templatesOpen && templatesEntitled}
        onOpenChange={setTemplatesOpen}
        title={t('clientDetail.nutrition.next.template.dialogTitle')}
        icon={Utensils}
        tone={TONE}
        copyKey="clientDetail.nutrition.empty"
        matchedLine={starts.matchedLine}
        templates={starts.templates}
        isPending={starts.isPending}
        isError={starts.isError}
        onRetry={starts.retry}
        selected={starts.selected}
        onSelect={starts.select}
        onUse={() => {
          // The paywall and the error toast show on the page, not over the picker.
          setTemplatesOpen(false);
          starts.createFromTemplate();
        }}
        useDisabled={starts.instantiating}
        browseHref="/plan-templates"
      />
      <PaywallDialog
        open={templatesOpen && !templatesEntitled}
        onOpenChange={setTemplatesOpen}
        feature="planTemplates"
      />
      <CopyPlanFromClientDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        clientId={clientId}
        onOverPlanLimit={openOverLimit}
      />
      <OutsidePlanPaywallDialog open={overLimitOpen} onOpenChange={setOverLimitOpen} firstName={firstName} />
    </NextPlanCard>
  );
}
