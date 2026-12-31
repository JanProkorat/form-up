import type { ReactNode } from 'react';
import type { GetClientDashboardResponse } from '@/api/generated';
import IsItWorkingCard from '@/components/client-detail/nutrition/IsItWorkingCard';
import NutritionNextPlanCard from '@/components/client-detail/nutrition/NutritionNextPlanCard';
import PlanTimelineCard from '@/components/client-detail/nutrition/PlanTimelineCard';
import { lastPlanResults } from '@/components/client-detail/nutrition/nutritionPlanResults';
import { parseCalendarDate, type PlanDetailState } from '@/components/client-detail/nutrition/nutritionPlanView';
import type { useLastNutritionPlan } from '@/components/client-detail/nutrition/useLastNutritionPlan';
import LastPlanResultsCard from '@/components/client-detail/plan-tab/LastPlanResultsCard';

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
  lastPlan: ReturnType<typeof useLastNutritionPlan>;
  detail: PlanDetailState;
  onRetry: () => void;
  /** Past plans, meal photos and the nutrition profile, as with an open plan. */
  bottomRow: ReactNode;
}

const NO_DETAILS = {};

/** The Nutrition tab once the last plan has ended and no other is open. */
export default function EndedNutritionView({ clientId, dashboard, lastPlan, detail, onRetry, bottomRow }: Props) {
  const planId = lastPlan.plan?.planId;
  const start = parseCalendarDate(lastPlan.plan?.periodStart ?? detail.plan?.startDate);

  return (
    <div className="flex flex-col gap-3.5">
      <NutritionNextPlanCard clientId={clientId} dashboard={dashboard} lastPlan={lastPlan} />
      <PlanTimelineCard
        clientId={clientId}
        plans={lastPlan.timelinePlans}
        details={NO_DETAILS}
        openGapAfter={lastPlan.end}
      />
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <LastPlanResultsCard
            copyKey="clientDetail.nutrition.results"
            start={start}
            end={lastPlan.end}
            results={detail.plan && lastPlanResults(detail.plan, start, lastPlan.end)}
            isPending={!detail.plan && detail.isPending}
            isError={!detail.plan && detail.isError}
            onRetry={onRetry}
            openHref={planId ? `/clients/${clientId}/nutrition/plans/${planId}` : undefined}
          />
        </div>
        <div className="xl:col-span-2">
          <IsItWorkingCard
            clientId={clientId}
            plans={undefined}
            targetWeightKg={undefined}
            ended={{
              plan: lastPlan.plan,
              start,
              end: lastPlan.end,
              isPending: lastPlan.status === 'pending',
              isError: lastPlan.status === 'error',
              onRetry: lastPlan.retry,
            }}
          />
        </div>
      </div>
      {bottomRow}
    </div>
  );
}
