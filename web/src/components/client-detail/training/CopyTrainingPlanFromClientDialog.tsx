import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import CopyPlanFromClientDialog from '@/components/client-detail/plan-tab/CopyPlanFromClientDialog';
import { formatShortDate, parseCalendarDate } from '@/components/client-detail/nutrition/nutritionPlanView';
import { planEndDate } from '@/components/client-plan-editor/clientPlanDates';
import { getTrainingPlans } from '@/api/training-plans';
import type { TrainingPlanSummary } from '@/api/training-plan-types';
import { TRAINING_COPY_SOURCE_KEY, useCopyTrainingPlan } from '@/hooks/useCopyTrainingPlan';
import { getErrorStatus } from '@/lib/api-errors';

/** The largest page the server allows; a client has far fewer plans than this. */
const SOURCE_PLAN_PAGE_SIZE = 100;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The client the copy is made for (ClientProfile.PublicId). */
  clientId: string;
  /** Named by the outside-plan paywall. */
  clientFirstName: string;
}

/** 403 means no training access to that client, which reads the same as having no plans. */
async function loadSourcePlans(sourceClientId: string): Promise<TrainingPlanSummary[]> {
  try {
    const response = await getTrainingPlans({ clientId: sourceClientId, pageSize: SOURCE_PLAN_PAGE_SIZE });
    return response.plans;
  } catch (error) {
    if (getErrorStatus(error) === 403) {
      return [];
    }
    throw error;
  }
}

/** Copies another client's training plan to this client as a Draft and opens it in the editor. */
export default function CopyTrainingPlanFromClientDialog({ open, onOpenChange, clientId, clientFirstName }: Props) {
  const { t, i18n } = useTranslation();
  const [paywallOpen, setPaywallOpen] = useState(false);
  const copyMutation = useCopyTrainingPlan(clientId, { onOverPlanLimit: () => setPaywallOpen(true) });

  function dates(plan: TrainingPlanSummary): string {
    const startDay = plan.startDate?.slice(0, 10);
    const start = parseCalendarDate(startDay);
    const end = startDay && plan.weekCount > 0 ? parseCalendarDate(planEndDate(startDay, plan.weekCount)) : undefined;
    return start && end
      ? `${formatShortDate(start, i18n.language)} – ${formatShortDate(end, i18n.language)}`
      : t('clientDetail.training.copyDialog.noDates');
  }

  return (
    <>
      <CopyPlanFromClientDialog
        open={open}
        onOpenChange={onOpenChange}
        clientId={clientId}
        copyKey="clientDetail.training.copyDialog"
        plansQueryKey={(sourceId) => [...TRAINING_COPY_SOURCE_KEY, sourceId]}
        loadPlans={loadSourcePlans}
        selectPlans={(plans) => plans}
        planListClassName="divide-y divide-border border-t border-border"
        isCopying={copyMutation.isPending}
        renderPlan={(plan, close) => (
          <li key={plan.planId} className="flex items-center gap-3 py-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-training-soft">
              <CalendarRange className="size-4 text-training-ink" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-copy font-semibold text-ink">{plan.name}</span>
              <span className="truncate text-meta text-muted-foreground">
                {`${t('clientDetail.training.copyDialog.weeks', { count: plan.weekCount })} · ${dates(plan)}`}
              </span>
            </div>
            <Badge variant={plan.status === 'Active' ? 'success' : 'secondary'}>
              {t(`clientDetail.training.copyDialog.status.${plan.status}`, { defaultValue: plan.status })}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={copyMutation.isPending}
              onClick={() => copyMutation.mutate(plan.planId, { onSuccess: close })}
            >
              {t('clientDetail.training.copyDialog.copy')}
            </Button>
          </li>
        )}
      />
      <OutsidePlanPaywallDialog open={paywallOpen} onOpenChange={setPaywallOpen} firstName={clientFirstName} />
    </>
  );
}
