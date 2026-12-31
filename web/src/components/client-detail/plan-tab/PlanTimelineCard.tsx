import { useId, useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ClientPlanItem } from '@/api/generated';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  buildTimelineBars,
  buildTimelineModel,
  diffDays,
  formatDateRange,
  formatDayMonth,
  formatMonth,
  formatTimelineRange,
  formatShortDate,
  spanPercent,
  todayCalendarDate,
  type PlanDetailState,
  type TimelineBar,
  type TimelineModel,
} from '@/components/client-detail/plan-tab/planView';

export type TimelineBarTone = Record<'Active' | 'Draft' | 'Completed' | 'Archived', string>;

interface Props {
  /** This tab's plans only. */
  plans: ClientPlanItem[];
  details: Record<string, PlanDetailState<{ weeks?: readonly unknown[] }>>;
  barTone: TimelineBarTone;
  editorHref: (planId: string) => string;
  /** Translation key of the card's copy block. */
  copyKey: string;
  /** The last plan's last day: adds a "No plan · since <date>" gap from there up to today. */
  openGapAfter?: Date;
}

/** Months the arrows move the visible range by. */
const TIMELINE_STEP_MONTHS = 3;
/** Axis needed after the open gap before its label may stand there; paging back can leave less. */
const MIN_DAYS_AFTER_FOR_OUTSIDE_LABEL = 28;

type Translate = (key: string, options?: Record<string, unknown>) => string;

function barSubtitle(bar: TimelineBar, locale: string, t: Translate, copyKey: string): string {
  if (bar.endUnknown) {
    return t('common.loadError');
  }
  if (bar.status === 'Draft') {
    return t(`${copyKey}.starts`, { date: formatShortDate(bar.start, locale) });
  }
  const lastDay = new Date(bar.end.getTime() - 1);
  const range = `${formatMonth(bar.start, locale)} – ${formatMonth(lastDay, locale)}`;
  if (bar.status === 'Active' && bar.currentWeek !== undefined && bar.weekCount !== undefined) {
    return t(`${copyKey}.activeRange`, { range, week: bar.currentWeek, total: bar.weekCount });
  }
  return t(`${copyKey}.range`, { range, count: bar.weeks });
}

/** Hover text with the plan's full first and last day, even when the bar is clipped at the range edge. */
function barTooltip(bar: TimelineBar, locale: string, t: Translate, copyKey: string): string {
  if (bar.endUnknown) {
    return `${bar.name} · ${barSubtitle(bar, locale, t, copyKey)}`;
  }
  const lastDay = new Date(bar.end.getTime() - 1);
  return `${bar.name} · ${formatDateRange(bar.start, lastDay, locale)}`;
}

function TimelineRow({
  model,
  locale,
  barTone,
  editorHref,
  copyKey,
}: { model: TimelineModel; locale: string } & Pick<Props, 'barTone' | 'editorHref' | 'copyKey'>) {
  const { t } = useTranslation();

  return (
    <div className="relative h-14" data-testid="plan-timeline-row">
      {model.items.map((item) => {
        const { leftPct, widthPct } = spanPercent(model, item.start, item.end);
        const style = { left: `${leftPct}%`, width: `${widthPct}%` };
        if (item.kind === 'gap') {
          const label = t(`${copyKey}.noPlan`);
          const range = item.open
            ? t(`${copyKey}.since`, { date: formatDayMonth(item.start, locale) })
            : `${formatShortDate(item.start, locale)} – ${formatShortDate(new Date(item.end.getTime() - 1), locale)}`;
          const lines = (className: string) => (
            <>
              <span className={cn('truncate text-body font-semibold text-muted-foreground', className)}>{label}</span>
              <span className={cn('truncate text-caption text-muted-foreground', className)}>{range}</span>
            </>
          );
          // A short open gap is narrower than its label, which then stands to the right of it and the today line.
          if (item.open && widthPct > 0 && diffDays(model.rangeEnd, item.end) >= MIN_DAYS_AFTER_FOR_OUTSIDE_LABEL) {
            // The axis left after the gap, in % of the gap, which is what the outside label may take before wrapping.
            const room = ((100 - leftPct - widthPct) / widthPct) * 100;
            return (
              <div
                key={`gap-${item.start.getTime()}`}
                style={{ ...style, '--gap-room': `${room}%` } as CSSProperties}
                title={`${label} · ${range}`}
                className="@container absolute top-0 box-border h-full px-0.5"
              >
                <div className="h-full rounded-lg border border-dashed border-border">
                  <div className="flex h-full min-w-0 flex-col justify-center px-2.5 @max-[8rem]:absolute @max-[8rem]:top-0 @max-[8rem]:left-full @max-[8rem]:w-max @max-[8rem]:max-w-(--gap-room) @max-[8rem]:pr-0 @max-[8rem]:pl-1.5">
                    {lines('@max-[8rem]:overflow-visible @max-[8rem]:leading-[1.1] @max-[8rem]:whitespace-normal')}
                  </div>
                </div>
              </div>
            );
          }
          return (
            <div
              key={`gap-${item.start.getTime()}`}
              style={style}
              title={`${label} · ${range}`}
              className="absolute top-0 box-border h-full overflow-hidden px-0.5"
            >
              <div className="flex h-full flex-col justify-center rounded-lg border border-dashed border-border px-2.5">
                {lines('')}
              </div>
            </div>
          );
        }
        return (
          <div key={item.planId} style={style} className="absolute top-0 box-border h-full px-0.5">
            <Link
              to={editorHref(item.planId)}
              aria-label={`${item.name} · ${barSubtitle(item, locale, t, copyKey)}`}
              title={barTooltip(item, locale, t, copyKey)}
              className={cn(
                'flex h-full w-full flex-col justify-center overflow-hidden rounded-lg border px-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                barTone[item.status],
              )}
            >
              <span className="truncate text-body font-semibold">{item.name}</span>
              <span className="truncate text-caption text-muted-foreground">
                {barSubtitle(item, locale, t, copyKey)}
              </span>
            </Link>
          </div>
        );
      })}
    </div>
  );
}

/**
 * "Plan timeline" card: a tab's plans laid on a month axis, with "No plan" gaps and a today marker. Active and Draft
 * plans take their length from the plan detail; Completed and Archived ones from the list's period end.
 */
export default function PlanTimelineCard({ plans, details, barTone, editorHref, copyKey, openGapAfter }: Props) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const locale = i18n.language;
  const [offset, setOffset] = useState(0);

  const model = useMemo(() => {
    const today = todayCalendarDate();
    const bars = buildTimelineBars(
      plans.filter((p) => p.periodStart),
      details,
      today,
    );
    return buildTimelineModel(bars, today, offset, openGapAfter);
  }, [plans, details, offset, openGapAfter]);

  const detailsPending = plans.some(
    (p) => (p.status === 'Active' || p.status === 'Draft') && p.planId && details[p.planId]?.isPending,
  );

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id={headingId} className="font-sans text-subhead font-semibold text-ink">
          {t(`${copyKey}.heading`)}
        </h2>
        {model && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t(`${copyKey}.earlier`)}
                title={t(`${copyKey}.earlier`)}
                disabled={!model.hasEarlier}
                onClick={() => setOffset((o) => o - TIMELINE_STEP_MONTHS)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t(`${copyKey}.later`)}
                title={t(`${copyKey}.later`)}
                disabled={!model.hasLater}
                onClick={() => setOffset((o) => o + TIMELINE_STEP_MONTHS)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </span>
            <Button type="button" variant="outline" className="px-3 font-semibold" onClick={() => setOffset(0)}>
              {t(`${copyKey}.todayAction`)}
            </Button>
            <span className="text-body font-semibold text-ink" data-testid="plan-timeline-range">
              {formatTimelineRange(model, locale)}
            </span>
          </>
        )}
        <span className="ml-auto text-meta text-muted-foreground">{t(`${copyKey}.hint`)}</span>
      </div>

      {!model && (
        <p className="text-caption text-muted-foreground">
          {detailsPending ? t('common.loading') : t(`${copyKey}.empty`)}
        </p>
      )}

      {model && (
        <div className="overflow-x-auto">
          <div className="relative min-w-160 pt-6 pb-1">
            {model.todayPct !== undefined && (
              <div
                aria-hidden="true"
                data-testid="plan-timeline-today-marker"
                className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${model.todayPct}%` }}
              >
                <span className="text-label font-bold uppercase tracking-wider text-error">
                  {t(`${copyKey}.today`)}
                </span>
                <span className="h-2 w-0.5 bg-error" />
              </div>
            )}
            <TimelineRow
              model={model}
              locale={locale}
              barTone={barTone}
              editorHref={editorHref}
              copyKey={copyKey}
            />
            <div className="relative mt-2 h-5 border-t border-border">
              {model.todayPct !== undefined && (
                <span
                  aria-hidden="true"
                  className="absolute -top-2.5 h-2 w-0.5 -translate-x-1/2 bg-error"
                  style={{ left: `${model.todayPct}%` }}
                />
              )}
              {model.months.map((month) => (
                <span
                  key={month.start.getTime()}
                  className="absolute top-1 border-l border-border pl-1.5 text-body text-muted-foreground"
                  style={{ left: `${month.leftPct}%` }}
                >
                  {formatMonth(month.start, locale)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
