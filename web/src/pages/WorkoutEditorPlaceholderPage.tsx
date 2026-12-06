import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkout } from '@/hooks/useWorkoutsQueries';

/**
 * Stand-in for the workout editor: shows the workout's name and a way back to the library. The editor page replaces
 * this component on the same `/workouts/:templateId` route.
 */
export default function WorkoutEditorPlaceholderPage() {
  const { t } = useTranslation();
  const { templateId } = useParams();
  const workoutQuery = useWorkout(templateId);

  return (
    <div className="flex flex-col items-start gap-4">
      <Link
        to="/workouts"
        className="inline-flex items-center gap-1.5 text-body font-semibold text-ink outline-none hover:underline focus-visible:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('workoutsPage.editor.back')}
      </Link>

      {workoutQuery.isPending && <Skeleton className="h-10 w-72" />}
      {workoutQuery.isError && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-body text-destructive">{t('workoutsPage.editor.loadError')}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void workoutQuery.refetch()}>
            {t('workoutsPage.retry')}
          </Button>
        </div>
      )}
      {workoutQuery.data && (
        <>
          <h1 className="text-display font-semibold text-ink">{workoutQuery.data.name}</h1>
          <p className="text-body text-muted-foreground">{t('workoutsPage.editor.comingSoon')}</p>
        </>
      )}
    </div>
  );
}
