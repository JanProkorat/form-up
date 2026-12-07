import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import WorkoutEditor from '@/components/training/workouts/editor/WorkoutEditor';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkout } from '@/hooks/useWorkoutsQueries';
import { getErrorCode, getErrorStatus } from '@/lib/api-errors';

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/workouts"
      className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-ink outline-none hover:underline focus-visible:underline"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('workoutsPage.editor.back')}
    </Link>
  );
}

/** The workout editor page: loads one workout and hosts the editor on it. */
export default function WorkoutEditorPage() {
  const { t } = useTranslation();
  const { templateId } = useParams();
  const workoutQuery = useWorkout(templateId);
  const [reloadCount, setReloadCount] = useState(0);

  if (workoutQuery.isPending) {
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-full w-full rounded-2xl" />
      </div>
    );
  }

  // A failed background refetch keeps the cached data: keep the editor mounted so unsaved edits survive.
  if (workoutQuery.isError && workoutQuery.data === undefined) {
    const notFound = getErrorStatus(workoutQuery.error) === 404 || getErrorCode(workoutQuery.error) === 'WORKOUT_TEMPLATE_NOT_FOUND';
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <BackLink />
        {notFound ? (
          <div className="flex flex-col items-start gap-1">
            <p className="text-copy font-bold text-ink">{t('workoutsPage.editor.notFound.title')}</p>
            <p className="text-body text-muted-foreground">{t('workoutsPage.editor.notFound.body')}</p>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-body text-destructive">{t('workoutsPage.editor.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void workoutQuery.refetch()}>
              {t('workoutsPage.retry')}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <WorkoutEditor
      key={`${templateId}:${reloadCount}`}
      workout={workoutQuery.data}
      onReload={() => {
        void workoutQuery.refetch().then(() => setReloadCount((count) => count + 1));
      }}
    />
  );
}
