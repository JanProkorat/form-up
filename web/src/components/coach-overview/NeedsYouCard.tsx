import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  CircleAlert,
  CircleCheck,
  CircleMinus,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  FileText,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { PendingRowKind, type ClientSummary } from '@/api/clients';
import type { CoachOverviewClientRow, CoachOverviewPaymentRow } from '@/api/coachOverview';
import { PANEL, CardError, CardHeading, CardLoading } from '@/components/coach-overview/CardState';
import { Button } from '@/components/ui/button';
import { NAMES_SHOWN, useClientOverviewCounts, useCoachOverview, useNeedsYouNames } from '@/hooks/useCoachOverviewQueries';
import { usePendingClients } from '@/hooks/useClientsQueries';
import type { ClientDetailLocationState } from '@/lib/clientDetailNavigation';
import { COACH_LANDING_PATH } from '@/lib/landing';

/** Router state on every link here, so the client page's back arrow returns to the overview. */
const BACK_TO_OVERVIEW = { returnTo: COACH_LANDING_PATH } satisfies ClientDetailLocationState;

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

const TONE = {
  neutral: 'bg-sunken text-ink-2',
  error: 'bg-error-soft text-error',
  caution: 'bg-caution-soft text-caution-ink',
} as const;

interface NameEntry {
  key: string;
  /** Text shown for the client. */
  label: string;
  /** Where the name links to; plain text when absent. */
  to?: string;
  /** Text after the name, e.g. the payment behind it. */
  suffix?: string;
}

interface NeedsRow {
  key: string;
  Icon: IconComponent;
  toneClass: string;
  count: number;
  /** Sentence start before the names, e.g. "Answered:". */
  lead: string;
  names: NameEntry[];
  /** Clients behind the row; names beyond the listed ones show as "+N more". */
  clientTotal: number;
  linkTo: string;
}

function fullName(client: Pick<ClientSummary, 'firstName' | 'lastName'>): string {
  return `${client.firstName ?? ''} ${client.lastName ?? ''}`.trim();
}

function clientNames(clients: ClientSummary[] | undefined): NameEntry[] {
  return (clients ?? [])
    .filter((client) => client.publicId)
    .map((client) => ({ key: client.publicId ?? '', label: fullName(client), to: `/clients/${client.publicId}` }));
}

function overviewNames(row: CoachOverviewClientRow | undefined, pathFor: (clientId: string) => string): NameEntry[] {
  return (row?.items ?? [])
    .filter((item) => item.clientId)
    .map((item) => ({ key: item.clientId ?? '', label: item.name ?? '', to: pathFor(item.clientId ?? '') }));
}

function Names({ row }: { row: NeedsRow }) {
  const { t } = useTranslation();
  if (row.names.length === 0) {
    return null;
  }
  const more = Math.max(0, row.clientTotal - row.names.length);
  return (
    <span className="text-body leading-snug text-muted-foreground">
      {row.lead}{' '}
      {row.names.map((name, index) => (
        <span key={name.key}>
          {index > 0 && ', '}
          {name.to ? (
            <Link to={name.to} state={BACK_TO_OVERVIEW} className="font-medium text-ink-2 hover:underline">
              {name.label}
            </Link>
          ) : (
            <span className="font-medium text-ink-2">{name.label}</span>
          )}
          {name.suffix && ` (${name.suffix})`}
        </span>
      ))}
      {more > 0 && ` ${t('coachOverview.needs.more', { count: more })}`}
    </span>
  );
}

function Row({ row }: { row: NeedsRow }) {
  const { t } = useTranslation();
  const { Icon } = row;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 border-t border-line px-4.5 py-3.5 sm:flex sm:items-center">
      <span className={`flex size-9.5 shrink-0 items-center justify-center rounded-xl ${row.toneClass}`}>
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.75">
        <span className="text-copy font-semibold text-ink">{t(`coachOverview.needs.${row.key}.title`, { count: row.count })}</span>
        <Names row={row} />
      </span>
      <Button asChild variant="outline" className="col-start-2 shrink-0 justify-self-start font-semibold">
        <Link to={row.linkTo} state={BACK_TO_OVERVIEW}>
          {t(`coachOverview.needs.${row.key}.action`)}
          <ChevronRight aria-hidden="true" />
        </Link>
      </Button>
    </li>
  );
}

/** Money and due date of one overdue payment, in the viewer's language. */
function useFormatPayment() {
  const { t, i18n } = useTranslation();
  return (amount: number | undefined, currency: string | undefined, dueDate: string | undefined): string => {
    const money = new Intl.NumberFormat(i18n.language, {
      style: 'currency',
      currency: currency ?? 'CZK',
      maximumFractionDigits: 0,
    }).format(amount ?? 0);
    const due = dueDate
      ? new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' }).format(new Date(dueDate))
      : '';
    return due ? t('coachOverview.needs.overduePayments.meta', { amount: money, date: due }) : money;
  };
}

/** What needs the coach now: pending requests, check-ins, payments, plans, conflicts and answers. Fails and retries on its own. */
export default function NeedsYouCard() {
  const { t } = useTranslation();
  const formatPayment = useFormatPayment();
  const overviewQuery = useCoachOverview();
  const countsQuery = useClientOverviewCounts();
  const pendingQuery = usePendingClients();

  const filterCounts = countsQuery.data?.filterCounts;
  const tabCounts = countsQuery.data?.tabCounts;
  const reviewCount = filterCounts?.newCheckIns ?? 0;
  const missingCount = filterCounts?.missingCheckIns ?? 0;
  const endingCount = filterCounts?.endingSoon ?? 0;
  const outsideCount = tabCounts?.outsidePlan ?? 0;

  const reviewNames = useNeedsYouNames('newCheckIns', reviewCount > 0);
  const missingNames = useNeedsYouNames('missingCheckIns', missingCount > 0);
  const endingNames = useNeedsYouNames('endingSoon', endingCount > 0);
  const outsideNames = useNeedsYouNames('outsidePlan', outsideCount > 0);

  const queries = [overviewQuery, countsQuery, pendingQuery];
  const isError = queries.some((query) => query.isError);
  const isPending = !isError && queries.some((query) => query.isPending);
  const retry = () => {
    for (const query of queries) {
      if (query.isError) {
        void query.refetch();
      }
    }
  };

  const rows: NeedsRow[] = [];
  if (!isError && !isPending) {
    const overview = overviewQuery.data;
    const requestRows = (pendingQuery.data ?? []).filter((row) => row.kind === PendingRowKind.Request);
    const overdue: CoachOverviewPaymentRow | undefined = overview?.overduePayments;
    const answers = overview?.unseenFormAnswers;
    const conflicts = overview?.offlineSyncConflicts;

    if (requestRows.length > 0) {
      rows.push({
        key: 'requests',
        Icon: UserPlus,
        toneClass: TONE.neutral,
        count: requestRows.length,
        lead: t('coachOverview.needs.requests.lead'),
        names: requestRows.slice(0, NAMES_SHOWN).map((row, index) => ({
          key: row.publicId ?? String(index),
          label: fullName(row),
        })),
        clientTotal: requestRows.length,
        linkTo: '/clients?tab=Pending',
      });
    }
    if (reviewCount > 0) {
      rows.push({
        key: 'reviewCheckIns',
        Icon: ClipboardCheck,
        toneClass: TONE.neutral,
        count: reviewCount,
        lead: t('coachOverview.needs.reviewCheckIns.lead'),
        names: clientNames(reviewNames.data),
        clientTotal: reviewCount,
        linkTo: '/check-ins?status=notReviewed',
      });
    }
    // A null row means the plan has no payments: hidden, never shown as zero.
    if (overdue && (overdue.count ?? 0) > 0) {
      const first = overdue.items?.[0]?.clientId;
      rows.push({
        key: 'overduePayments',
        Icon: CreditCard,
        toneClass: TONE.error,
        count: overdue.count ?? 0,
        lead: '',
        names: (overdue.items ?? [])
          .filter((item) => item.clientId)
          .map((item) => ({
            key: item.clientId ?? '',
            label: item.name ?? '',
            to: `/clients/${item.clientId}/payment`,
            suffix: formatPayment(item.amount, item.currency, item.dueDate),
          })),
        clientTotal: overdue.clientCount ?? 0,
        linkTo: first ? `/clients/${first}/payment` : '/clients',
      });
    }
    if (missingCount > 0) {
      rows.push({
        key: 'missingCheckIns',
        Icon: CircleAlert,
        toneClass: TONE.caution,
        count: missingCount,
        lead: t('coachOverview.needs.missingCheckIns.lead'),
        names: clientNames(missingNames.data),
        clientTotal: missingCount,
        linkTo: '/check-ins?status=missed',
      });
    }
    if (endingCount > 0) {
      rows.push({
        key: 'endingSoon',
        Icon: Clock,
        toneClass: TONE.caution,
        count: endingCount,
        lead: t('coachOverview.needs.endingSoon.lead'),
        names: clientNames(endingNames.data),
        clientTotal: endingCount,
        linkTo: '/clients?plan=EndingSoon',
      });
    }
    if (conflicts && (conflicts.count ?? 0) > 0) {
      const first = conflicts.items?.[0]?.clientId;
      rows.push({
        key: 'offlineConflicts',
        Icon: RefreshCw,
        toneClass: TONE.caution,
        count: conflicts.count ?? 0,
        lead: t('coachOverview.needs.offlineConflicts.lead'),
        names: overviewNames(conflicts, (id) => `/clients/${id}`),
        clientTotal: conflicts.clientCount ?? 0,
        linkTo: first ? `/clients/${first}` : '/clients',
      });
    }
    if (answers && (answers.count ?? 0) > 0) {
      const first = answers.items?.[0]?.clientId;
      rows.push({
        key: 'formAnswers',
        Icon: FileText,
        toneClass: TONE.neutral,
        count: answers.count ?? 0,
        lead: t('coachOverview.needs.formAnswers.lead'),
        names: overviewNames(answers, (id) => `/clients/${id}/forms`),
        clientTotal: answers.clientCount ?? 0,
        linkTo: first ? `/clients/${first}/forms` : '/clients',
      });
    }
    if (outsideCount > 0) {
      rows.push({
        key: 'outsidePlan',
        Icon: CircleMinus,
        toneClass: TONE.neutral,
        count: outsideCount,
        lead: t('coachOverview.needs.outsidePlan.lead'),
        names: clientNames(outsideNames.data),
        clientTotal: outsideCount,
        linkTo: '/clients?tab=OutsidePlan',
      });
    }
  }

  const loaded = !isError && !isPending;
  let body: ReactNode = null;
  if (isPending) {
    body = <CardLoading />;
  } else if (isError) {
    body = <CardError message={t('coachOverview.needs.loadError')} onRetry={retry} />;
  } else if (rows.length === 0) {
    body = (
      <div className="flex items-center gap-3.5 border-t border-line px-4.5 py-5">
        <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-ink">
          <CircleCheck className="size-4.5" aria-hidden="true" />
        </span>
        <span className="flex flex-col gap-0.75">
          <span className="text-copy font-semibold text-ink">{t('coachOverview.needs.allClear')}</span>
          <span className="text-body text-muted-foreground">{t('coachOverview.needs.allClearDetail')}</span>
        </span>
      </div>
    );
  } else {
    body = (
      <ul className="m-0 list-none p-0">
        {rows.map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </ul>
    );
  }

  return (
    <section aria-labelledby="overview-needs-you" className={`overflow-hidden ${PANEL}`}>
      <div className="px-4.5 py-4">
        <CardHeading id="overview-needs-you" title={t('coachOverview.needs.title')}>
          {loaded && rows.length > 0 && (
            <span className="text-body text-muted-foreground">{t('coachOverview.needs.items', { count: rows.length })}</span>
          )}
        </CardHeading>
      </div>
      {body}
    </section>
  );
}
