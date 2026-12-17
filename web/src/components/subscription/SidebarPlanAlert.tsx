import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, CircleAlert, TriangleAlert } from 'lucide-react';
import { SubscriptionStatus } from '@/api/generated';
import { KEEP_CLIENTS_PATH, PLAN_BILLING_PATH } from '@/components/subscription/planLinks';

/** Share of the client limit from which the sidebar warns. */
const NEAR_LIMIT_SHARE = 0.8;

interface Props {
  planName: string;
  status: SubscriptionStatus | undefined;
  used: number;
  /** Null means unlimited. */
  limit: number | null;
  onNavigate?: () => void;
  /** A lapsed coach, or one on Free over the client cap: links to the keep-clients screen. */
  lapsed?: boolean;
}

type Alert = 'pastDue' | 'lapsed' | 'nearLimit';

function sidebarPlanAlert({ status, used, limit, lapsed }: Pick<Props, 'status' | 'used' | 'limit' | 'lapsed'>): Alert | null {
  if (status === SubscriptionStatus.PastDue) return 'pastDue';
  if (lapsed) return 'lapsed';
  if (limit !== null && limit > 0 && used >= Math.ceil(limit * NEAR_LIMIT_SHARE)) return 'nearLimit';
  return null;
}

/** Sidebar row shown above the account card only when the plan needs action; renders nothing otherwise. */
export default function SidebarPlanAlert({ planName, status, used, limit, onNavigate, lapsed = false }: Props) {
  const { t } = useTranslation();
  const alert = sidebarPlanAlert({ status, used, limit, lapsed });
  if (!alert) return null;

  const usage = t('subscription.sidebar.usage', { used, limit });
  const isError = alert === 'pastDue';
  const text =
    alert === 'pastDue'
      ? t('subscription.status.PastDue')
      : alert === 'lapsed'
        ? t('accountMenu.keepClients')
        : usage;
  const action =
    alert === 'pastDue'
      ? t('subscription.sidebar.resolve')
      : alert === 'nearLimit'
        ? t('subscription.sidebar.upgrade')
        : null;
  // Plain templates, not cn(): twMerge would drop the text size next to a text colour class.
  const tone = isError ? 'text-sidebar-error' : 'text-sidebar-warning';
  const Icon = isError ? CircleAlert : TriangleAlert;

  return (
    <Link
      to={alert === 'lapsed' ? KEEP_CLIENTS_PATH : PLAN_BILLING_PATH}
      onClick={onNavigate}
      aria-label={t(alert === 'lapsed' ? 'subscription.sidebar.ariaLapsed' : 'subscription.sidebar.aria', {
        plan: planName,
        detail: alert === 'pastDue' ? text : usage,
      })}
      className="flex min-w-0 items-center gap-2 rounded-md bg-sidebar-active px-2.5 py-1.75 text-label text-sidebar-text outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-sidebar-text/60"
    >
      <Icon className={`size-3.5 shrink-0 ${tone}`} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{text}</span>
      {action && <span className={`shrink-0 font-semibold ${tone}`}>{action}</span>}
      <ChevronRight className={`size-3.5 shrink-0 ${action ? tone : 'text-sidebar-muted'}`} aria-hidden="true" />
    </Link>
  );
}
