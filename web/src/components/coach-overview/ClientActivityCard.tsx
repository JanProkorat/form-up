import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ClientDashboardItem } from '@/api/dashboard';
import { PANEL, CardError, CardHeading, CardLoading } from '@/components/coach-overview/CardState';
import { QUIET_AFTER_DAYS, summarizeClientActivity } from '@/components/coach-overview/clientActivity';
import { useDashboardSummary } from '@/hooks/useCoachOverviewQueries';

function initials(client: ClientDashboardItem): string {
  return `${client.firstName.charAt(0)}${client.lastName.charAt(0)}`.toUpperCase();
}

function ClientRow({ client, sub, value }: { client: ClientDashboardItem; sub: string; value: string }) {
  return (
    <li className="flex items-center gap-3 border-t border-line py-2.5">
      <span
        aria-hidden="true"
        className="flex size-8.5 shrink-0 items-center justify-center rounded-full bg-sunken text-caption font-semibold text-ink-2"
      >
        {initials(client)}
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <Link to={`/clients/${client.publicId}`} className="truncate text-copy font-semibold text-ink hover:underline">
          {`${client.firstName} ${client.lastName}`.trim()}
        </Link>
        <span className="text-body text-muted-foreground">{sub}</span>
      </span>
      <span className="shrink-0 text-copy font-semibold text-ink">{value}</span>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-label font-semibold tracking-label text-muted-foreground uppercase">{title}</h3>
      <ul className="m-0 list-none p-0">{children}</ul>
    </div>
  );
}

/** Compliance, workouts, quiet clients and streaks. Has its own query, so a slow or failing load touches no other block. */
export default function ClientActivityCard() {
  const { t } = useTranslation();
  const query = useDashboardSummary();
  const summary = query.data ? summarizeClientActivity(query.data.clients, new Date()) : null;

  let body: ReactNode;
  if (query.isPending) {
    body = <CardLoading rows={3} />;
  } else if (query.isError) {
    body = <CardError bordered={false} message={t('coachOverview.activity.loadError')} onRetry={() => void query.refetch()} />;
  } else if (!summary) {
    body = <p className="text-body text-muted-foreground">{t('coachOverview.activity.empty')}</p>;
  } else {
    body = (
      <>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="font-display text-title font-semibold text-ink">{summary.averageCompliance} %</span>
            <span className="text-body text-muted-foreground">{t('coachOverview.activity.compliance')}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-display text-title font-semibold text-ink">
              {summary.workoutsPlanned === null ? '—' : `${summary.workoutsCompleted} / ${summary.workoutsPlanned}`}
            </span>
            <span className="text-body text-muted-foreground">{t('coachOverview.activity.workouts')}</span>
          </div>
        </div>

        {summary.quiet.length > 0 && (
          <Group title={t('coachOverview.activity.quiet', { days: QUIET_AFTER_DAYS })}>
            {summary.quiet.map(({ client, daysSince }) => (
              <ClientRow
                key={client.publicId}
                client={client}
                sub={
                  daysSince === null
                    ? t('coachOverview.activity.neverLogged')
                    : t('coachOverview.activity.lastLog', { count: daysSince })
                }
                value={`${Math.round(client.compliancePercent)} %`}
              />
            ))}
          </Group>
        )}

        {summary.streaks.length > 0 && (
          <Group title={t('coachOverview.activity.streaks')}>
            {summary.streaks.map((client) => (
              <ClientRow
                key={client.publicId}
                client={client}
                sub={t('coachOverview.activity.streakSub')}
                value={t('coachOverview.activity.streakDays', { count: client.currentStreak })}
              />
            ))}
          </Group>
        )}
      </>
    );
  }

  return (
    <section aria-labelledby="overview-activity" className={`flex flex-col gap-4 p-4.5 ${PANEL}`}>
      <CardHeading id="overview-activity" title={t('coachOverview.activity.title')} />
      {body}
    </section>
  );
}
