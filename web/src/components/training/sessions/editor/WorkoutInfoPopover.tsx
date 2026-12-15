import { useTranslation } from 'react-i18next';
import { Layers, X } from 'lucide-react';
import { WorkoutFormat, type WorkoutTemplateListItem } from '@/api/generated';
import { formatSummary, workoutMeta } from '@/components/training/workouts/workoutFormatModel';
import { Button } from '@/components/ui/button';
import { PopoverContent } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkout } from '@/hooks/useWorkoutsQueries';

const HEADING_CLASS = 'pb-1 text-label font-semibold tracking-label text-muted-foreground uppercase';
const CHIP_CLASS = 'inline-flex h-6 items-center rounded-full border border-line px-2 text-meta font-semibold text-ink-2';

function ChipList({ heading, items }: { heading: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col">
      <span className={HEADING_CLASS}>{heading}</span>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item} className={CHIP_CLASS}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Notes and the exercise list, which only the workout detail carries; loaded when the popover opens. */
function WorkoutContents({ templateId, showSets }: { templateId: string; showSets: boolean }) {
  const { t } = useTranslation();
  const query = useWorkout(templateId);

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-2" role="status" aria-label={t('sessionsPage.editor.library.info.loading')}>
        <Skeleton className="h-6 w-full rounded-md" />
        <Skeleton className="h-6 w-full rounded-md" />
        <Skeleton className="h-6 w-2/3 rounded-md" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-start gap-2 border-t border-line pt-2">
        <p className="text-body text-muted-foreground">{t('sessionsPage.editor.library.info.loadError')}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          {t('sessionsPage.editor.library.info.retry')}
        </Button>
      </div>
    );
  }

  const notes = query.data.notes?.trim();
  const exercises = [...(query.data.defaultExercises ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return (
    <>
      {notes && (
        <div className="flex flex-col">
          <span className={HEADING_CLASS}>{t('sessionsPage.editor.library.info.notes')}</span>
          <p className="text-body whitespace-pre-line text-ink [overflow-wrap:anywhere]">{notes}</p>
        </div>
      )}
      {exercises.length > 0 && (
        <div className="flex flex-col">
          <span className={HEADING_CLASS}>{t('sessionsPage.editor.library.info.exercises')}</span>
          <ol>
            {exercises.map((exercise, index) => {
              const sets = exercise.sets?.length ?? 0;
              return (
                <li
                  key={exercise.exerciseId ?? `${index}:${exercise.exerciseExternalId}`}
                  data-testid="workout-info-exercise"
                  className="flex items-start gap-2.5 border-t border-line py-1.5"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-meta font-semibold text-ink-2">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-body text-ink [overflow-wrap:anywhere]">{exercise.exerciseName}</span>
                  {showSets && sets > 0 && (
                    <span className="shrink-0 text-meta text-muted-foreground">{t('workoutsPage.meta.sets', { count: sets })}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </>
  );
}

interface Props {
  workout: WorkoutTemplateListItem;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  /** Lets the row keep a press on its own button from also counting as an outside click. */
  onInteractOutside: (event: Event) => void;
}

/** A library workout at a glance, styled like the exercise info popover. */
export default function WorkoutInfoPopover({ workout, onClose, onCloseAutoFocus, onInteractOutside }: Props) {
  const { t } = useTranslation();
  const name = workout.name ?? '';
  const meta = [formatSummary(workout, t), workoutMeta(workout, t)].join(' · ');
  const tags = workout.tags ?? [];
  // Sets are a per-exercise number only in Sets & reps; the round formats plan one target per step.
  const showSets = (workout.format ?? WorkoutFormat.Standard) === WorkoutFormat.Standard;

  return (
    <PopoverContent
      side="right"
      align="start"
      sideOffset={12}
      collisionPadding={16}
      aria-label={name}
      data-testid="workout-info"
      onCloseAutoFocus={onCloseAutoFocus}
      onInteractOutside={onInteractOutside}
      className="flex max-h-(--radix-popover-content-available-height) w-90 flex-col gap-3 overflow-y-auto rounded-2xl border-line bg-card p-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
        >
          <Layers className="size-7" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-display text-panel-title font-semibold text-ink [overflow-wrap:anywhere]">{name}</span>
          <span className="text-body text-muted-foreground">{meta}</span>
          {workout.ownerName && (
            <span className="text-meta text-muted-foreground">{t('sessionsPage.editor.library.info.owner', { name: workout.ownerName })}</span>
          )}
        </span>
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={onClose}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <ChipList
        heading={t('sessionsPage.editor.library.info.bodyParts')}
        items={(workout.bodyParts ?? []).map((muscle) => t(`enums.muscleGroup.${muscle}`))}
      />
      <ChipList
        heading={t('sessionsPage.editor.library.info.equipment')}
        items={(workout.equipment ?? []).map((item) => t(`enums.equipment.${item}`))}
      />

      <WorkoutContents templateId={workout.templateId ?? ''} showSets={showSets} />

      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag.tagId ?? tag.name} className={CHIP_CLASS}>
              {tag.name}
            </li>
          ))}
        </ul>
      )}
    </PopoverContent>
  );
}
