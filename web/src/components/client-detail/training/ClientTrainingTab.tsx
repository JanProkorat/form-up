import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CalendarRange } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getClientPlans } from '@/api/client-plans';
import type { ClientPlanItem, GetClientDashboardResponse } from '@/api/generated';
import CurrentPlanCard, { type CurrentPlanTone } from '@/components/client-detail/plan-tab/CurrentPlanCard';
import PlanTimelineCard, { type TimelineBarTone } from '@/components/client-detail/plan-tab/PlanTimelineCard';
import {
  buildWeekStrip,
  formatShortDate,
  parseCalendarDate,
  plansOfType,
  selectOpenPlansOfType,
  selectPastPlansOfType,
  todayCalendarDate,
} from '@/components/client-detail/plan-tab/planView';
import EndedTrainingView from '@/components/client-detail/training/EndedTrainingView';
import IsItWorkingCard from '@/components/client-detail/training/IsItWorkingCard';
import SessionNotesCard from '@/components/client-detail/training/SessionNotesCard';
import ThisWeekCard from '@/components/client-detail/training/ThisWeekCard';
import TrainingEmptyState from '@/components/client-detail/training/TrainingEmptyState';
import TrainingPastPlansCard from '@/components/client-detail/training/TrainingPastPlansCard';
import TrainingProfileCard from '@/components/client-detail/training/TrainingProfileCard';
import {
  planToday,
  planWeeks,
  selectCurrentTrainingPlan,
  trainingPlanDetailQuery,
  type TrainingPlanState,
} from '@/components/client-detail/training/trainingPlanView';
import { useLastTrainingPlan } from '@/components/client-detail/training/useLastTrainingPlan';
import { weekAverageMinutes, weekDayCount } from '@/components/training/templates/editor/templateEditorModel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientTrainingRealtime } from '@/hooks/useClientTrainingRealtime';

const TONE: CurrentPlanTone = {
  iconBox: 'bg-training-soft',
  icon: 'text-training-ink',
  segment: { done: 'bg-success', current: 'bg-error', upcoming: 'bg-training-soft', draft: 'bg-muted' },
};

const BAR_TONE: TimelineBarTone = {
  Active: 'border-training bg-training-soft text-training-ink',
  Draft: 'border-dashed border-training bg-card text-ink',
  Completed: 'border-border bg-card text-ink',
  Archived: 'border-border bg-card text-muted-foreground',
};

function TrainingCurrentPlanCard({
  clientId,
  plan,
  detail,
  onRetry,
}: {
  clientId: string;
  plan: ClientPlanItem;
  detail: TrainingPlanState;
  onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const view = detail.plan;
  const weeks = view ? planWeeks(view) : [];
  const strip = view
    ? buildWeekStrip(
        { startDate: view.startDate, status: view.status, weeks },
        planToday(view),
      )
    : undefined;
  const startDate = parseCalendarDate(view?.startDate ?? plan.periodStart);

  const summary: string[] = [];
  if (view && strip) {
    if (!strip.isScheduled) {
      summary.push(t('clientDetail.training.current.notScheduled'));
    } else if (strip.currentWeek !== undefined) {
      summary.push(t('clientDetail.training.current.weekOf', { week: strip.currentWeek, total: strip.weekCount }));
    } else if (startDate) {
      summary.push(t('clientDetail.training.current.starts', { date: formatShortDate(startDate, locale) }));
    }
    const week = weeks.find((w) => w.weekNumber === (strip.currentWeek ?? 1));
    const days = week ? weekDayCount(week) : 0;
    if (week && days > 0) {
      const minutes = weekAverageMinutes(week);
      summary.push(
        [
          t('clientDetail.training.current.days', { count: days }),
          minutes ? t('clientDetail.training.current.minutes', { minutes }) : undefined,
        ]
          .filter(Boolean)
          .join(', '),
      );
    }
    if (view.sourceTemplateId) {
      summary.push(t('clientDetail.training.current.madeFromTemplate'));
    }
    if (strip.currentWeek !== undefined && startDate) {
      summary.push(t('clientDetail.training.current.started', { date: formatShortDate(startDate, locale) }));
    }
  }

  return (
    <CurrentPlanCard
      name={plan.name}
      label={t('clientDetail.training.current.label')}
      summary={summary.join(' · ')}
      editorHref={plan.planId ? `/clients/${clientId}/training/${plan.planId}` : undefined}
      icon={CalendarRange}
      tone={TONE}
      copyKey="clientDetail.training.current"
      strip={strip}
      isPending={detail.isPending}
      isError={detail.isError}
      onRetry={onRetry}
    />
  );
}

interface Props {
  clientId: string;
  dashboard: GetClientDashboardResponse;
}

/**
 * Training tab of the client detail page: the current plan, the timeline, this week, progress, past plans, the
 * training profile and the client's notes. With neither an Active plan nor a Draft it shows what to do after the last
 * plan, or the empty state for a client who never had one.
 */
export default function ClientTrainingTab({ clientId, dashboard }: Props) {
  const { t } = useTranslation();
  const firstName = dashboard.firstName ?? '';

  const plansQuery = useQuery({
    queryKey: ['client-plans', clientId],
    queryFn: () => getClientPlans(clientId),
    enabled: Boolean(clientId),
  });

  const plans = plansQuery.data?.plans;
  const ownPlans = useMemo(() => plansOfType(plans, 'Training'), [plans]);
  const openPlans = useMemo(() => selectOpenPlansOfType(plans, 'Training'), [plans]);
  const openPlanIds = useMemo(() => openPlans.flatMap((p) => (p.planId ? [p.planId] : [])), [openPlans]);
  const pastPlans = useMemo(() => selectPastPlansOfType(plans, 'Training'), [plans]);
  const currentPlan = selectCurrentTrainingPlan(plans, todayCalendarDate());

  const lastPlan = useLastTrainingPlan(clientId, plans);
  const lastPlanId = lastPlan.plan?.planId;
  const liveIds = useMemo(
    () => (openPlanIds.length === 0 && lastPlanId ? [lastPlanId] : openPlanIds),
    [openPlanIds, lastPlanId],
  );

  useClientTrainingRealtime(clientId, dashboard.clientUserId, liveIds);

  // An Archived last plan's detail comes from `lastPlan` itself.
  const detailIds = lastPlan.detail ? openPlanIds : liveIds;
  const detailQueries = useQueries({ queries: detailIds.map(trainingPlanDetailQuery) });
  const details: Record<string, TrainingPlanState> = {};
  detailIds.forEach((planId, index) => {
    const query = detailQueries[index];
    if (query) {
      details[planId] = { plan: query.data, isPending: query.isPending, isError: query.isError };
    }
  });

  if (plansQuery.isPending) {
    return (
      <div className="flex flex-col gap-3.5">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (plansQuery.isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-16">
        <p className="text-body text-muted-foreground">{t('common.loadError')}</p>
        <Button type="button" variant="outline" onClick={() => void plansQuery.refetch()}>
          {t('clients.retry')}
        </Button>
      </div>
    );
  }

  const pastCard = <TrainingPastPlansCard clientId={clientId} clientFirstName={firstName} plans={pastPlans} />;
  const profileCard = <TrainingProfileCard clientFirstName={firstName} onboarding={dashboard.onboarding} />;

  if (!currentPlan && pastPlans.length > 0) {
    return (
      <EndedTrainingView
        clientId={clientId}
        dashboard={dashboard}
        plans={ownPlans}
        lastPlan={lastPlan}
        detail={lastPlan.detail ?? details[lastPlanId ?? ''] ?? { isPending: true, isError: false }}
        onRetry={() => (lastPlan.detail ? lastPlan.retry() : void detailQueries[0]?.refetch())}
        barTone={BAR_TONE}
        pastCard={pastCard}
        profileCard={profileCard}
      />
    );
  }

  if (!currentPlan) {
    return (
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
        <TrainingEmptyState clientId={clientId} dashboard={dashboard} />
        <div className="flex flex-col gap-3.5">
          {profileCard}
          {pastCard}
        </div>
      </div>
    );
  }

  const currentIndex = openPlanIds.indexOf(currentPlan.planId ?? '');
  const currentDetail: TrainingPlanState = details[currentPlan.planId ?? ''] ?? { isPending: true, isError: false };
  const retryCurrent = () => void detailQueries[currentIndex]?.refetch();

  return (
    <div className="flex flex-col gap-3.5">
      <TrainingCurrentPlanCard clientId={clientId} plan={currentPlan} detail={currentDetail} onRetry={retryCurrent} />
      <PlanTimelineCard
        plans={ownPlans}
        details={details}
        barTone={BAR_TONE}
        editorHref={(planId) => `/clients/${clientId}/training/${planId}`}
        copyKey="clientDetail.training.timeline"
      />
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <ThisWeekCard detail={currentDetail} onRetry={retryCurrent} />
        </div>
        <div className="xl:col-span-2">
          <IsItWorkingCard detail={currentDetail} onRetry={retryCurrent} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-5">
        <div className="xl:col-span-3">{pastCard}</div>
        <div className="xl:col-span-2">{profileCard}</div>
      </div>
      <SessionNotesCard firstName={firstName} detail={currentDetail} onRetry={retryCurrent} />
    </div>
  );
}
