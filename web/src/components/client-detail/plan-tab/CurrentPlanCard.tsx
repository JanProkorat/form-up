import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Pencil, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { WeekSegmentState, WeekStripModel } from '@/components/client-detail/plan-tab/planView';

const LEGEND: WeekSegmentState[] = ['done', 'current', 'upcoming', 'draft'];

export interface CurrentPlanTone {
  iconBox: string;
  icon: string;
  segment: Record<WeekSegmentState, string>;
  /** Shows the card label above the plan name; without it the label only names the section. */
  eyebrow?: { dot: string; text: string };
}

interface Props {
  name: string | undefined;
  label: string;
  summary: string;
  editorHref?: string;
  icon: LucideIcon;
  tone: CurrentPlanTone;
  /** Translation key of the card's copy block. */
  copyKey: string;
  strip?: WeekStripModel;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
}

/** A tab's current plan: name, summary line, a segment per week with its legend, and the publishing warning. */
export default function CurrentPlanCard({
  name,
  label,
  summary,
  editorHref,
  icon: Icon,
  tone,
  copyKey,
  strip,
  isPending,
  isError,
  onRetry,
}: Props) {
  const { t } = useTranslation();
  const headingId = useId();
  const eyebrow = tone.eyebrow;

  return (
    <section
      aria-labelledby={eyebrow ? headingId : undefined}
      aria-label={eyebrow ? undefined : label}
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-4">
          <div className={cn('flex size-14 shrink-0 items-center justify-center rounded-xl', tone.iconBox)}>
            <Icon className={cn('size-6', tone.icon)} aria-hidden="true" />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            {eyebrow && (
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', eyebrow.dot)} />
                <span className={cn('text-caption font-semibold uppercase tracking-wider', eyebrow.text)}>{label}</span>
              </div>
            )}
            <h2 id={headingId} className="truncate text-title font-bold text-ink">
              {name}
            </h2>
            <p className="text-body text-muted-foreground">
              {isError ? t('common.loadError') : isPending ? t('common.loading') : summary}
            </p>
          </div>
        </div>
        {editorHref && (
          <Button asChild size="lg" className="gap-2">
            <Link to={editorHref}>
              <Pencil className="size-4" aria-hidden="true" />
              {t(`${copyKey}.openEditor`)}
            </Link>
          </Button>
        )}
      </div>

      {isPending && <Skeleton className="h-3 w-full" />}

      {isError && (
        <div className="flex items-center gap-3">
          <p className="text-caption text-muted-foreground">{t(`${copyKey}.detailError`)}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t('clients.retry')}
          </Button>
        </div>
      )}

      {strip && (
        <div className="flex flex-col gap-3">
          <ol className="flex gap-1.5" aria-label={t(`${copyKey}.stripLabel`, { total: strip.weekCount })}>
            {strip.segments.map((segment) => (
              <li
                key={segment.weekNumber}
                data-state={segment.state}
                className={cn('h-2 min-w-0 flex-1 rounded-full', tone.segment[segment.state])}
                title={t(`${copyKey}.segment.${segment.state}`, { week: segment.weekNumber })}
              >
                <span className="sr-only">
                  {t(`${copyKey}.segment.${segment.state}`, { week: segment.weekNumber })}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {LEGEND.map((state) => (
                <li key={state} className="flex items-center gap-2 text-caption text-muted-foreground">
                  <span aria-hidden="true" className={cn('h-2 w-3.5 rounded-full', tone.segment[state])} />
                  {t(`${copyKey}.legend.${state}`)}
                </li>
              ))}
            </ul>
            {strip.needsPublishingWeek !== undefined && (
              <p className="text-caption font-semibold text-ink">
                {t(`${copyKey}.needsPublishing`, { week: strip.needsPublishingWeek })}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
