import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GetTrainingPlanResponse } from '@/api/generated';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { TrainingPlanState } from '@/components/client-detail/training/trainingPlanView';

interface Props {
  title: string;
  subtitle?: (plan: GetTrainingPlanResponse) => string;
  detail: TrainingPlanState;
  onRetry: () => void;
  children: (plan: GetTrainingPlanResponse) => ReactNode;
}

/** A card about the current plan: its heading, and its content once the plan has loaded. */
export default function TrainingCard({ title, subtitle, detail, onRetry, children }: Props) {
  const { t } = useTranslation();
  const headingId = useId();
  const plan = detail.plan;

  return (
    <section
      aria-labelledby={headingId}
      className="flex h-full flex-col gap-3.5 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1">
        <h2 id={headingId} className="font-sans text-subhead font-semibold text-ink">
          {title}
        </h2>
        {plan && subtitle && <span className="text-body text-muted-foreground">{subtitle(plan)}</span>}
      </div>
      {plan ? (
        children(plan)
      ) : detail.isError ? (
        <div className="flex items-center gap-3">
          <p className="text-caption text-muted-foreground">{t('common.loadError')}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t('clients.retry')}
          </Button>
        </div>
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </section>
  );
}
