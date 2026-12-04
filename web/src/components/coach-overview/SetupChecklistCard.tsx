import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Landmark, Lock, Package, User, UserPlus, X } from 'lucide-react';
import type { CoachOverviewChecklist } from '@/api/coachOverview';
import { PANEL, CardError, CardLoading } from '@/components/coach-overview/CardState';
import { Button } from '@/components/ui/button';
import { useCoachOverview } from '@/hooks/useCoachOverviewQueries';
import { useSubscription, type SubscriptionFeature } from '@/hooks/useSubscriptionQueries';
import { useAuthStore } from '@/stores/auth';

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

interface Step {
  key: 'profile' | 'bank' | 'package' | 'client';
  Icon: IconComponent;
  done: boolean;
  /** Route of the step's action; the client step opens the invite drawer instead. */
  to?: string;
  /** Plan feature the step needs; when the plan lacks it the step shows locked and is left out of the count. */
  feature?: SubscriptionFeature;
}

const STORAGE_PREFIX = 'coachOverview.setupHidden.';

function storageKey(userId: string | undefined): string {
  return `${STORAGE_PREFIX}${userId ?? 'anonymous'}`;
}

/** Storage can be unavailable (private mode, quota): a failed read means "not hidden", a failed write is ignored. */
function readHidden(userId: string | undefined): boolean {
  try {
    return window.localStorage.getItem(storageKey(userId)) === '1';
  } catch {
    return false;
  }
}

function writeHidden(userId: string | undefined) {
  try {
    window.localStorage.setItem(storageKey(userId), '1');
  } catch {
    // Hiding still works for this visit.
  }
}

function stepsOf(checklist: CoachOverviewChecklist | undefined): Step[] {
  return [
    { key: 'profile', Icon: User, done: checklist?.profileComplete === true, to: '/profile' },
    { key: 'bank', Icon: Landmark, done: checklist?.bankAccountSet === true, to: '/settings', feature: 'canUsePayments' },
    { key: 'package', Icon: Package, done: checklist?.hasPackage === true, to: '/packages', feature: 'canUsePackages' },
    { key: 'client', Icon: UserPlus, done: checklist?.hasAnyClient === true },
  ];
}

interface Props {
  /** Opens the invite drawer for the "Invite your first client" step. */
  onInvite: () => void;
}

/** Optional first steps for a new coach: hideable, and gone once every step is done. */
export default function SetupChecklistCard({ onInvite }: Props) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.publicId);
  const [hidden, setHidden] = useState(() => readHidden(userId));
  const query = useCoachOverview();
  const { isEntitled } = useSubscription();

  if (hidden) {
    return null;
  }

  // isEntitled stays true while the subscription loads or fails, so no lock flashes in.
  const steps = stepsOf(query.data?.checklist).map((step) => ({
    ...step,
    locked: step.feature !== undefined && !isEntitled(step.feature),
  }));
  const counted = steps.filter((step) => !step.locked);
  const doneCount = counted.filter((step) => step.done).length;
  if (query.isSuccess && doneCount === counted.length) {
    return null;
  }

  const hide = () => {
    writeHidden(userId);
    setHidden(true);
  };

  return (
    <section aria-labelledby="overview-setup" className={`overflow-hidden ${PANEL}`}>
      {/* Below sm the progress drops to its own line under the title; the hide button stays top right. */}
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4.5 py-4 sm:flex-nowrap">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="overview-setup" className="font-display text-card-title font-semibold text-ink">
            {t('coachOverview.setup.title')}
          </h2>
          <p className="text-body text-muted-foreground">{t('coachOverview.setup.subtitle')}</p>
        </div>
        <div className="contents sm:flex sm:shrink-0 sm:items-center sm:gap-3">
          {query.isSuccess && (
            <div className="order-last flex basis-full flex-col items-start gap-1.5 sm:order-none sm:basis-auto sm:items-end">
              <span className="text-body font-semibold text-ink">
                {t('coachOverview.setup.progress', { done: doneCount, total: counted.length })}
              </span>
              <div
                role="progressbar"
                aria-label={t('coachOverview.setup.title')}
                aria-valuemin={0}
                aria-valuemax={counted.length}
                aria-valuenow={doneCount}
                className="h-1.5 w-40 overflow-hidden rounded-full bg-sunken sm:w-56"
              >
                <div className="h-full rounded-full bg-success" style={{ width: `${(doneCount / counted.length) * 100}%` }} />
              </div>
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('coachOverview.setup.hide')}
            title={t('coachOverview.setup.hide')}
            onClick={hide}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>

      {query.isPending && <CardLoading rows={3} />}
      {query.isError && <CardError message={t('coachOverview.setup.loadError')} onRetry={() => void query.refetch()} />}
      {query.isSuccess && (
        <ul className="m-0 list-none p-0">
          {steps.map(({ key, Icon, done, to, locked }) => (
            <li key={key} className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-line px-4.5 py-3.5 sm:flex-nowrap">
              <span
                className={`flex size-9.5 shrink-0 items-center justify-center rounded-full ${
                  done && !locked ? 'bg-success-soft text-success-ink' : 'border border-line bg-card text-ink-2'
                }`}
              >
                {locked ? (
                  <Lock className="size-4.5" aria-hidden="true" />
                ) : done ? (
                  <Check className="size-4.5" aria-hidden="true" />
                ) : (
                  <Icon className="size-4.5" aria-hidden="true" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.75">
                <span className={`text-copy font-semibold ${locked ? 'text-muted-foreground' : done ? 'text-muted-foreground line-through' : 'text-ink'}`}>
                  {t(`coachOverview.setup.${key}.title`)}
                </span>
                <span className="text-body text-muted-foreground">{t(`coachOverview.setup.${key}.detail`)}</span>
              </span>
              {/* Below sm the action wraps under the text, indented past the icon (38px + 14px gap). */}
              <div className="flex basis-full pl-13 sm:basis-auto sm:shrink-0 sm:pl-0">
                {locked ? (
                  <span className="shrink-0 text-body text-muted-foreground">{t('sidebar.lockedInPlan')}</span>
                ) : done ? (
                  <span className="shrink-0 text-body font-semibold text-success-ink">{t('coachOverview.setup.done')}</span>
                ) : to ? (
                  <Button asChild variant="outline" className="shrink-0 font-semibold">
                    <Link to={to}>
                      {t(`coachOverview.setup.${key}.action`)}
                      <ChevronRight aria-hidden="true" />
                    </Link>
                  </Button>
                ) : (
                  <Button type="button" variant="outline" className="shrink-0 font-semibold" onClick={onInvite}>
                    {t(`coachOverview.setup.${key}.action`)}
                    <ChevronRight aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
