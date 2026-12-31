import type { ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { ClientPlanItem, GetClientDashboardResponse } from '@/api/generated';
import LastPlanResultsCard from '@/components/client-detail/plan-tab/LastPlanResultsCard';
import PlanTimelineCard, { type TimelineBarTone } from '@/components/client-detail/plan-tab/PlanTimelineCard';
import type { LastPlan } from '@/components/client-detail/plan-tab/lastPlan';
import { parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import IsItWorkingCard from '@/components/client-detail/training/IsItWorkingCard';
import SessionNotesCard from '@/components/client-detail/training/SessionNotesCard';
import TrainingNextPlanCard from '@/components/client-detail/training/TrainingNextPlanCard';
import { pastPlanEnd, planResults } from '@/components/client-detail/training/pastPlanModel';
import { trainingPlanDetailQuery, type TrainingPlanState } from '@/components/client-detail/training/trainingPlanView';

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
  /** This client's training plans. */
  plans: ClientPlanItem[];
  lastPlan: LastPlan;
  detail: TrainingPlanState;
  onRetry: () => void;
  barTone: TimelineBarTone;
  pastCard: ReactNode;
  profileCard: ReactNode;
}

const NO_DETAILS = {};

/**
 * The plans with the end date of each Archived one filled in from a detail already in the cache (the list has none), so
 * it gets a timeline bar. Nothing is requested here.
 */
function useResolvedEnds(plans: ClientPlanItem[]): ClientPlanItem[] {
  const archived = plans.filter((plan) => plan.status === 'Archived' && !plan.periodEnd);
  const queries = useQueries({
    queries: archived.map((plan) => ({ ...trainingPlanDetailQuery(plan.planId ?? ''), enabled: false })),
  });
  return plans.map((plan) => {
    const detail = queries[archived.indexOf(plan)]?.data;
    const end = detail && pastPlanEnd(detail, plan.status);
    return end ? { ...plan, periodEnd: end.toISOString() } : plan;
  });
}

/** The Training tab once the last plan has ended and no other is open. */
export default function EndedTrainingView({
  clientId,
  dashboard,
  plans,
  lastPlan,
  detail,
  onRetry,
  barTone,
  pastCard,
  profileCard,
}: Props) {
  const firstName = dashboard.firstName ?? '';
  const timelinePlans = useResolvedEnds(plans);
  const planId = lastPlan.plan?.planId;
  const results = detail.plan ? planResults(detail.plan, lastPlan.plan?.status) : undefined;

  return (
    <div className="flex flex-col gap-3.5">
      <TrainingNextPlanCard clientId={clientId} dashboard={dashboard} lastPlan={lastPlan} />
      <PlanTimelineCard
        plans={timelinePlans}
        details={NO_DETAILS}
        barTone={barTone}
        editorHref={(id) => `/clients/${clientId}/training/${id}`}
        copyKey="clientDetail.training.timeline"
        openGapAfter={lastPlan.end}
      />
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <LastPlanResultsCard
            copyKey="clientDetail.training.results"
            start={parseCalendarDate(detail.plan?.startDate ?? lastPlan.plan?.periodStart)}
            end={lastPlan.end}
            results={results}
            isPending={!detail.plan && detail.isPending}
            isError={!detail.plan && detail.isError}
            onRetry={onRetry}
            openHref={planId ? `/clients/${clientId}/training/${planId}` : undefined}
          />
        </div>
        <div className="xl:col-span-2">
          <IsItWorkingCard detail={detail} onRetry={onRetry} ended={{ end: lastPlan.end }} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-5">
        <div className="xl:col-span-3">{pastCard}</div>
        <div className="xl:col-span-2">{profileCard}</div>
      </div>
      <SessionNotesCard firstName={firstName} detail={detail} onRetry={onRetry} />
    </div>
  );
}
