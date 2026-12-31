import { useTranslation } from 'react-i18next';
import TrainingCard from '@/components/client-detail/training/TrainingCard';
import { buildProgress, type Progress } from '@/components/client-detail/training/progressModel';
import { planToday, type TrainingPlanState } from '@/components/client-detail/training/trainingPlanView';
import { formatSignedNumber } from '@/lib/client-metrics';
import { cn } from '@/lib/utils';

/** Beyond this many weeks the bars narrow. */
const WIDE_WEEKS = 5;
/** About this many week labels fit; the others are hidden. */
const MAX_LABELS = 8;

function ProgressChart({ progress }: { progress: Progress }) {
  const { t, i18n } = useTranslation();
  const format = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  const top = Math.max(...progress.weeks.flatMap((week) => [week.planned ?? 0, week.logged ?? 0]), 1);
  const value = (kg: number | undefined) =>
    kg === undefined
      ? t('clientDetail.training.progress.none')
      : t('clientDetail.training.progress.kg', { value: format.format(kg) });
  const narrow = progress.weeks.length > WIDE_WEEKS;
  const labelStep = Math.ceil(progress.weeks.length / MAX_LABELS);
  const bar = (kg: number | undefined, className: string) => (
    <span
      className={cn('rounded-sm', narrow ? 'max-w-3.5 min-w-0 flex-1' : 'w-3.5', className)}
      style={{ height: `${((kg ?? 0) / top) * 100}%` }}
    />
  );

  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-stat font-bold text-ink">
          {progress.delta === undefined
            ? t('clientDetail.training.progress.notEnough')
            : t('clientDetail.training.progress.delta', { value: formatSignedNumber(progress.delta) })}
        </span>
        <span
          className={cn(
            'text-body',
            progress.delta !== undefined && progress.delta > 0
              ? 'font-semibold text-success-ink'
              : 'text-muted-foreground',
          )}
        >
          {progress.scheme
            ? t('clientDetail.training.progress.exerciseScheme', { name: progress.name, ...progress.scheme })
            : t('clientDetail.training.progress.exercise', { name: progress.name })}
        </span>
      </p>

      <div aria-hidden="true" className={cn('flex items-end', narrow ? 'gap-1' : 'gap-3')}>
        {progress.weeks.map((week, index) => (
          <div key={week.weekNumber} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className={cn('flex h-36 items-end', narrow ? 'w-full justify-center gap-px' : 'gap-1')}>
              {bar(week.planned, 'bg-training-soft')}
              {bar(week.logged, 'bg-training')}
            </div>
            <span
              className={cn('text-caption whitespace-nowrap text-muted-foreground', index % labelStep !== 0 && 'invisible')}
            >
              {t('clientDetail.training.progress.week', { week: week.weekNumber })}
            </span>
          </div>
        ))}
      </div>
      <ul className="sr-only">
        {progress.weeks.map((week) => (
          <li key={week.weekNumber}>
            {t('clientDetail.training.progress.weekValues', {
              week: week.weekNumber,
              planned: value(week.planned),
              logged: value(week.logged),
            })}
          </li>
        ))}
      </ul>

      <div className="flex gap-4 text-caption text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-xs bg-training-soft" />
          {t('clientDetail.training.progress.planned')}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-xs bg-training" />
          {t('clientDetail.training.progress.logged')}
        </span>
      </div>
    </>
  );
}

interface Props {
  detail: TrainingPlanState;
  onRetry: () => void;
  /** Set for a finished plan: covers every week it ran, up to `end`. */
  ended?: { end?: Date };
}

/** "Is it working?": planned against logged top weight of one exercise, over this plan's last weeks or its whole run. */
export default function IsItWorkingCard({ detail, onRetry, ended }: Props) {
  const { t } = useTranslation();
  return (
    <TrainingCard
      title={t('clientDetail.training.progress.heading')}
      subtitle={() => t(`clientDetail.training.progress.${ended ? 'lastPlan' : 'subtitle'}`)}
      detail={detail}
      onRetry={onRetry}
    >
      {(plan) => {
        const progress = ended
          ? ended.end && buildProgress(plan, ended.end, Number.POSITIVE_INFINITY)
          : buildProgress(plan, planToday(plan));
        return progress ? (
          <ProgressChart progress={progress} />
        ) : (
          <p className="text-body text-muted-foreground">{t('clientDetail.training.progress.empty')}</p>
        );
      }}
    </TrainingCard>
  );
}
