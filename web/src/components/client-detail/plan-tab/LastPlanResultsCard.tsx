import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatDayRange } from '@/components/client-detail/plan-tab/planView';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export interface PlanResults {
  done: number;
  planned: number;
  percent: number;
  weeks: { weekNumber: number; done: number; planned: number }[];
}

interface Props {
  /** Translation key of the card's copy block. */
  copyKey: string;
  /** First and last day the plan ran; the range is left out without both. */
  start?: Date;
  end?: Date;
  /** Undefined once loaded: the plan has nothing to count. */
  results?: PlanResults;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  openHref?: string;
}

/** "How the last plan went": done of planned, the date range and one bar per week in two columns. */
export default function LastPlanResultsCard({
  copyKey,
  start,
  end,
  results,
  isPending,
  isError,
  onRetry,
  openHref,
}: Props) {
  const { t, i18n } = useTranslation();
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex h-full flex-col gap-3.5 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
        <h2 id={headingId} className="font-sans text-subhead font-semibold text-ink">
          {t(`${copyKey}.heading`)}
        </h2>
        {openHref && (
          <Button asChild variant="outline" size="sm" className="font-semibold">
            <Link to={openHref}>{t(`${copyKey}.open`)}</Link>
          </Button>
        )}
      </div>

      {isError ? (
        <div className="flex items-center gap-3">
          <p className="text-caption text-muted-foreground">{t('common.loadError')}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t('clients.retry')}
          </Button>
        </div>
      ) : isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : !results ? (
        <p className="text-body text-muted-foreground">{t(`${copyKey}.empty`)}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-stat font-bold text-ink">{results.done}</span>
            <span className="text-subhead font-semibold text-ink">
              {t(`${copyKey}.ofPlanned`, { count: results.planned })}
            </span>
            <span className="ml-auto text-body text-muted-foreground">
              {[start && end ? formatDayRange(start, end, i18n.language) : undefined, t(`${copyKey}.percent`, { value: results.percent })]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
          <ul
            className="grid grid-flow-col grid-cols-2 gap-x-7 gap-y-3.5"
            // The row count makes the two columns fill top to bottom.
            style={{ gridTemplateRows: `repeat(${Math.ceil(results.weeks.length / 2)}, auto)` }}
          >
            {results.weeks.map(({ weekNumber, done, planned }) => (
              <li key={weekNumber}>
                <span className="sr-only">
                  {planned > 0
                    ? t(`${copyKey}.weekValues`, { week: weekNumber, done, planned })
                    : t(`${copyKey}.weekEmpty`, { week: weekNumber })}
                </span>
                <span
                  aria-hidden="true"
                  className="grid grid-cols-[4rem_minmax(0,1fr)_3rem] items-center gap-2.5 text-body"
                >
                  <span className="truncate text-ink">{t(`${copyKey}.week`, { week: weekNumber })}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-muted">
                    {planned > 0 && (
                      <span
                        className="block h-full rounded-full bg-success"
                        style={{ width: `${(done / planned) * 100}%` }}
                      />
                    )}
                  </span>
                  <span className="text-right text-muted-foreground">{planned > 0 ? `${done}/${planned}` : '—'}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
