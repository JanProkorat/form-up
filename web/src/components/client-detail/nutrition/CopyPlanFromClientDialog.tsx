import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import PlanCopyFromClientDialog from '@/components/client-detail/plan-tab/CopyPlanFromClientDialog';
import { getClientPlans } from '@/api/client-plans';
import { useCopyNutritionPlan } from '@/hooks/useCopyNutritionPlan';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';
import {
  formatShortDate,
  parseCalendarDate,
} from '@/components/client-detail/nutrition/nutritionPlanView';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The client the copy is made for (ClientProfile.PublicId). */
  clientId: string;
  /** 403 CLIENT_OVER_PLAN_LIMIT: closes the dialog and calls this instead of showing a toast. */
  onOverPlanLimit?: () => void;
}

/** Copies another client's meal plan to this client as a Draft. */
export default function CopyPlanFromClientDialog({ open, onOpenChange, clientId, onOverPlanLimit }: Props) {
  const { t, i18n } = useTranslation();
  // Only a caller with a paywall also refetches the plans after a refusal.
  const copyMutation = useCopyNutritionPlan(clientId, { onOverPlanLimit, refreshOnError: Boolean(onOverPlanLimit) });

  return (
    <PlanCopyFromClientDialog
      open={open}
      onOpenChange={onOpenChange}
      clientId={clientId}
      copyKey="clientDetail.nutrition.copyDialog"
      plansQueryKey={(sourceId) => ['client-plans', sourceId]}
      loadPlans={getClientPlans}
      selectPlans={(data) => (data.plans ?? []).filter((p) => p.planType === 'Nutrition' && p.planId)}
      planListClassName="flex flex-col gap-2"
      isCopying={copyMutation.isPending}
      renderPlan={(plan, close) => {
        const start = parseCalendarDate(plan.periodStart);
        const meta = [
          t(`clientDetail.nutrition.copyDialog.status.${plan.status}`, { defaultValue: plan.status ?? '' }),
          plan.weekCount ? t('clientDetail.nutrition.past.weeks', { count: plan.weekCount }) : undefined,
          start ? formatShortDate(start, i18n.language) : undefined,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <li key={plan.planId} className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-copy font-semibold text-ink">{plan.name}</span>
              <span className="truncate text-meta text-muted-foreground">{meta}</span>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={copyMutation.isPending}
              onClick={() =>
                plan.planId &&
                copyMutation.mutate(plan.planId, {
                  onSuccess: close,
                  onError: (error) => onOverPlanLimit && isClientOverPlanLimit(error) && close(),
                })
              }
            >
              {t('clientDetail.nutrition.copyDialog.copy')}
            </Button>
          </li>
        );
      }}
    />
  );
}
