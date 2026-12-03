import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PendingRowKind } from '@/api/clients';
import { PANEL, CardError } from '@/components/coach-overview/CardState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePendingClients } from '@/hooks/useClientsQueries';
import { useClientOverviewCounts } from '@/hooks/useCoachOverviewQueries';
import { useSubscription } from '@/hooks/useSubscriptionQueries';

function StatCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 p-4.5 ${PANEL}`}>
      <span className="text-body font-semibold text-ink-2">{label}</span>
      {children}
    </div>
  );
}

function StatSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true" data-testid="overview-loading">
      <Skeleton className="h-9 w-16 rounded-lg" />
      <Skeleton className="h-4 w-3/4 rounded-lg" />
    </div>
  );
}

function Figure({ value, of }: { value: number; of?: number }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="font-display text-title font-semibold text-ink">{value}</span>
      {of !== undefined && <span className="font-display text-panel-title font-medium text-muted-foreground">/ {of}</span>}
    </span>
  );
}

/** Client slots used against the plan's allowance; unlimited plans show the count alone. */
function SlotsCard() {
  const { t } = useTranslation();
  const { query, activeClientCount, clientLimit, planName } = useSubscription();
  const label = t('coachOverview.glance.slots');

  let body: ReactNode;
  if (query.isPending) {
    body = <StatSkeleton />;
  } else if (query.isError) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-body text-muted-foreground">{t('coachOverview.glance.slotsError')}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          {t('coachOverview.retry')}
        </Button>
      </div>
    );
  } else if (clientLimit === null) {
    body = (
      <>
        <Figure value={activeClientCount} />
        <span className="text-body text-muted-foreground">{t('coachOverview.glance.slotsUnlimited', { plan: planName })}</span>
      </>
    );
  } else {
    const percent = clientLimit > 0 ? Math.min(100, Math.round((activeClientCount / clientLimit) * 100)) : 100;
    body = (
      <>
        <Figure value={activeClientCount} of={clientLimit} />
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={clientLimit}
          aria-valuenow={Math.min(activeClientCount, clientLimit)}
          className="h-1.5 overflow-hidden rounded-full bg-sunken"
        >
          <div className="h-full rounded-full bg-ink" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-body text-muted-foreground">
          {t('coachOverview.glance.slotsLeft', { count: Math.max(0, clientLimit - activeClientCount), plan: planName })}
        </span>
      </>
    );
  }
  return <StatCard label={label}>{body}</StatCard>;
}

/** Slots, clients in plan, clients outside it and pending requests and invites. */
export default function ClientsAtGlance() {
  const { t } = useTranslation();
  const countsQuery = useClientOverviewCounts();
  const pendingQuery = usePendingClients();
  const tabCounts = countsQuery.data?.tabCounts;

  const pendingRows = pendingQuery.data ?? [];
  const requests = pendingRows.filter((row) => row.kind === PendingRowKind.Request).length;
  const invites = pendingRows.filter((row) => row.kind === PendingRowKind.Invite).length;
  const pendingCount = tabCounts?.pending ?? 0;

  const sub = (text: string) => <span className="text-body text-muted-foreground">{text}</span>;

  return (
    <section aria-labelledby="overview-glance" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2.5">
        <h2 id="overview-glance" className="font-display text-panel-title font-semibold text-ink">
          {t('coachOverview.glance.title')}
        </h2>
        <Link to="/clients" className="text-body font-semibold text-ink underline underline-offset-2">
          {t('coachOverview.glance.allClients')}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SlotsCard />
        {countsQuery.isError ? (
          <div className={`sm:col-span-2 xl:col-span-3 ${PANEL}`}>
            <CardError
              bordered={false}
              message={t('coachOverview.glance.loadError')}
              onRetry={() => void countsQuery.refetch()}
            />
          </div>
        ) : (
          <>
            <StatCard label={t('coachOverview.glance.inPlan')}>
              {countsQuery.isPending ? (
                <StatSkeleton />
              ) : (
                <>
                  <Figure value={tabCounts?.inPlan ?? 0} />
                  {sub(t('coachOverview.glance.inPlanHint'))}
                </>
              )}
            </StatCard>
            <StatCard label={t('coachOverview.glance.outsidePlan')}>
              {countsQuery.isPending ? (
                <StatSkeleton />
              ) : (
                <>
                  <Figure value={tabCounts?.outsidePlan ?? 0} />
                  {sub(t('coachOverview.glance.outsidePlanHint'))}
                </>
              )}
            </StatCard>
            <StatCard label={t('coachOverview.glance.pending')}>
              {countsQuery.isPending ? (
                <StatSkeleton />
              ) : (
                <>
                  <Figure value={pendingCount} />
                  {sub(
                    pendingCount > 0 && pendingQuery.isSuccess
                      ? [
                          requests > 0 ? t('coachOverview.glance.pendingRequests', { count: requests }) : '',
                          invites > 0 ? t('coachOverview.glance.pendingInvites', { count: invites }) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : t('coachOverview.glance.pendingHint'),
                  )}
                </>
              )}
            </StatCard>
          </>
        )}
      </div>
    </section>
  );
}
