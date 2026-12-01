import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, CircleAlert } from 'lucide-react';
import { SubscriptionStatus } from '@/api/generated';
import UsageBar from '@/components/subscription/UsageBar';
import { KEEP_CLIENTS_PATH, PLAN_BILLING_PATH } from '@/components/subscription/planLinks';

interface Props {
  planName: string;
  status: SubscriptionStatus | undefined;
  used: number;
  /** Null means unlimited. */
  limit: number | null;
  onNavigate?: () => void;
  /** A lapsed coach, or one on Free over the client cap: the row links to the keep-clients screen instead of Plan and billing. */
  lapsed?: boolean;
}

/** Plan row of the sidebar account card: plan, clients used of the cap, and a link to Plan and billing. */
export default function SidebarPlanRow({ planName, status, used, limit, onNavigate, lapsed = false }: Props) {
  const { t } = useTranslation();
  const pastDue = status === SubscriptionStatus.PastDue;
  const usage =
    limit === null ? t('subscription.sidebar.clientCount', { count: used }) : t('subscription.sidebar.usage', { used, limit });

  return (
    <Link
      to={lapsed ? KEEP_CLIENTS_PATH : PLAN_BILLING_PATH}
      onClick={onNavigate}
      aria-label={t(lapsed ? 'subscription.sidebar.ariaLapsed' : 'subscription.sidebar.aria', {
        plan: planName,
        detail: pastDue ? t('subscription.status.PastDue') : usage,
      })}
      className="flex flex-col gap-2 rounded-b-field border-t border-sidebar-line px-2.5 pt-2.25 pb-2.5 text-sidebar-text outline-none focus-visible:ring-2 focus-visible:ring-sidebar-text/60"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 text-label font-medium text-sidebar-muted">{t('subscription.sidebar.planLabel')}</span>
        <span className="min-w-0 truncate text-meta font-semibold text-sidebar-text">{planName}</span>
        {/* Plain templates, not cn(): twMerge would drop the text size next to a text colour class. */}
        {pastDue ? (
          <span className="ml-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-label font-semibold text-sidebar-error">
            <CircleAlert className="size-3 shrink-0" aria-hidden="true" />
            {t('subscription.status.PastDue')}
          </span>
        ) : (
          <span className="ml-auto shrink-0 whitespace-nowrap text-label text-sidebar-muted">{usage}</span>
        )}
        <ChevronRight className="size-3.5 shrink-0 text-sidebar-muted" aria-hidden="true" />
      </span>
      {limit !== null && (
        <UsageBar
          used={used}
          limit={limit}
          trackClassName="bg-sidebar"
          sizeClassName="h-1 rounded-full"
          fillClassName="bg-sidebar-text"
          dangerFillClassName="bg-sidebar-error"
          danger={pastDue}
        />
      )}
    </Link>
  );
}
