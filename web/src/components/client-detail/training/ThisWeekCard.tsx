import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { FORMAT_COLORS } from '@/constants/training';
import { cn } from '@/lib/utils';
import { formatShortDate } from '@/components/client-detail/plan-tab/planView';
import TrainingCard from '@/components/client-detail/training/TrainingCard';
import { buildThisWeek, type DayState, type ThisWeek } from '@/components/client-detail/training/thisWeekModel';
import { planToday, type TrainingPlanState } from '@/components/client-detail/training/trainingPlanView';

const TILE_CLASS: Record<DayState, string> = {
  done: 'bg-success/35',
  partly: 'bg-training-soft',
  missed: 'bg-error/15',
  today: 'border-2 border-dashed border-training',
  future: 'bg-muted',
  rest: 'border-2 border-dashed border-border',
};

type WeekWithDays = Extract<ThisWeek, { status: 'ok' }>;

function weekday(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(date);
}

function WeekContent({ week }: { week: WeekWithDays }) {
  const { t, i18n } = useTranslation();
  const formatsId = useId();

  return (
    <>
      {week.total === 0 ? (
        <p className="text-body text-muted-foreground">{t('clientDetail.training.thisWeek.nothingDue')}</p>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-stat font-bold text-ink">{week.done}</span>
          <span className="text-subhead font-semibold text-ink">
            {t('clientDetail.training.thisWeek.ofSessions', { count: week.total })}
          </span>
          <span className="text-body text-muted-foreground">
            {t('clientDetail.training.thisWeek.doneSoFar', { percent: Math.round((week.done / week.total) * 100) })}
          </span>
        </p>
      )}

      <ol className="grid grid-cols-7 gap-2" aria-label={t('clientDetail.training.thisWeek.daysLabel')}>
        {week.days.map((day) => {
          const name = weekday(day.date, i18n.language);
          const label =
            day.state === 'rest'
              ? t('clientDetail.training.thisWeek.rest')
              : day.state === 'today'
                ? t('clientDetail.training.thisWeek.today')
                : day.state === 'future'
                  ? '—'
                  : `${day.done}/${day.total}`;
          return (
            <li
              key={day.dayOfWeek}
              data-state={day.state}
              title={t('clientDetail.training.thisWeek.dayTile', {
                day: name,
                state: t(`clientDetail.training.thisWeek.state.${day.state}`),
              })}
              className="flex min-w-0 flex-col items-center gap-1.5"
            >
              <span aria-hidden="true" className={cn('h-14 w-full rounded-lg', TILE_CLASS[day.state])} />
              <span className="text-body font-semibold text-ink">{name}</span>
              <span className="text-caption text-muted-foreground">{label}</span>
              <span className="sr-only">{t(`clientDetail.training.thisWeek.state.${day.state}`)}</span>
            </li>
          );
        })}
      </ol>

      {week.formats.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <h3 id={formatsId} className="text-label font-bold tracking-label text-muted-foreground uppercase">
            {t('clientDetail.training.thisWeek.byFormat')}
          </h3>
          <ul aria-labelledby={formatsId} className="flex flex-col gap-2">
            {week.formats.map(({ format, done, planned }) => (
              <li key={format} className="grid grid-cols-[8rem_minmax(0,1fr)_2.5rem] items-center gap-3">
                <span>
                  <WorkoutFormatChip workout={{ format }} />
                </span>
                <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${(done / planned) * 100}%`, background: FORMAT_COLORS[format] }}
                  />
                </span>
                <span className="text-right text-body font-semibold text-ink">{`${done}/${planned}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

interface Props {
  detail: TrainingPlanState;
  onRetry: () => void;
}

/** "This week": the sessions of the current published week done so far, day by day and by workout format. */
export default function ThisWeekCard({ detail, onRetry }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const week = detail.plan ? buildThisWeek(detail.plan, planToday(detail.plan)) : undefined;

  function subtitle(): string {
    if (week?.status !== 'ok') {
      return '';
    }
    const { finished, weekNumber } = week;
    if (!finished) {
      return t('clientDetail.training.thisWeek.week', { week: weekNumber });
    }
    const first = weekday(finished.first, locale);
    const last = weekday(finished.last, locale);
    return t('clientDetail.training.thisWeek.weekDone', {
      week: weekNumber,
      days: first === last ? first : `${first} – ${last}`,
    });
  }

  return (
    <TrainingCard title={t('clientDetail.training.thisWeek.heading')} subtitle={subtitle} detail={detail} onRetry={onRetry}>
      {() =>
        week?.status === 'ok' ? (
          <WeekContent week={week} />
        ) : (
          week && (
            <p className="text-body text-muted-foreground">
              {week.status === 'notStarted'
                ? t('clientDetail.training.thisWeek.notStarted', { date: formatShortDate(week.startDate, locale) })
                : week.status === 'unpublished'
                  ? t('clientDetail.training.thisWeek.unpublished', { week: week.weekNumber })
                  : t(`clientDetail.training.thisWeek.${week.status}`)}
            </p>
          )
        )
      }
    </TrainingCard>
  );
}
