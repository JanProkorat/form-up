import { useTranslation } from 'react-i18next';
import { PlayCircle, X } from 'lucide-react';
import type { ExerciseSummary } from '@/api/generated';
import { ExerciseThumb } from '@/components/training/workouts/editor/ExerciseCell';
import { Button } from '@/components/ui/button';
import { PopoverContent } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useExercise } from '@/hooks/useExercisesQueries';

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

/** Description and steps, which only the exercise detail carries; loaded when the popover opens. */
function ExerciseHowTo({ exerciseId }: { exerciseId: string }) {
  const { t } = useTranslation();
  const query = useExercise(exerciseId);

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-2" role="status" aria-label={t('workoutsPage.editor.library.info.loading')}>
        <Skeleton className="h-6 w-full rounded-md" />
        <Skeleton className="h-6 w-2/3 rounded-md" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-start gap-2 border-t border-line pt-2">
        <p className="text-body text-muted-foreground">{t('workoutsPage.editor.library.info.loadError')}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          {t('workoutsPage.editor.library.info.retry')}
        </Button>
      </div>
    );
  }

  const description = query.data.description?.trim();
  const steps = (query.data.instructionSteps ?? []).filter((step) => step.trim() !== '');
  if (!description && steps.length === 0) return null;
  return (
    <>
      {description && <p className="text-body whitespace-pre-line text-ink [overflow-wrap:anywhere]">{description}</p>}
      {steps.length > 0 && (
        <div className="flex flex-col">
          <span className={HEADING_CLASS}>{t('workoutsPage.editor.library.info.steps')}</span>
          <ol>
            {steps.map((step, index) => (
              <li
                key={`${index}:${step}`}
                data-testid="exercise-info-step"
                className="flex items-start gap-2.5 border-t border-line py-1.5"
              >
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-meta font-semibold text-ink-2">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 text-body text-ink [overflow-wrap:anywhere]">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}

interface Props {
  exercise: ExerciseSummary;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  /** Lets the row keep a press on its own button from also counting as an outside click. */
  onInteractOutside: (event: Event) => void;
}

/** A library exercise at a glance, styled like the nutrition library's info popover. */
export default function ExerciseInfoPopover({ exercise, onClose, onCloseAutoFocus, onInteractOutside }: Props) {
  const { t } = useTranslation();
  const name = exercise.name ?? exercise.rawName ?? '';
  const meta = [
    exercise.category ? t(`enums.category.${exercise.category}`) : null,
    exercise.difficulty ? t(`enums.difficulty.${exercise.difficulty}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const tags = exercise.tags ?? [];

  return (
    <PopoverContent
      side="right"
      align="start"
      sideOffset={12}
      collisionPadding={16}
      aria-label={name}
      data-testid="exercise-info"
      onCloseAutoFocus={onCloseAutoFocus}
      onInteractOutside={onInteractOutside}
      className="flex max-h-(--radix-popover-content-available-height) w-90 flex-col gap-3 overflow-y-auto rounded-2xl border-line bg-card p-4"
    >
      <div className="flex items-start gap-3">
        <ExerciseThumb imageUrl={exercise.thumbnailUrl} className="size-14 rounded-xl [&_svg]:size-7" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-display text-panel-title font-semibold text-ink [overflow-wrap:anywhere]">{name}</span>
          {meta && <span className="text-body text-muted-foreground">{meta}</span>}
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

      {exercise.videoUrl && (
        <a
          href={exercise.videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 self-start text-body font-semibold text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <PlayCircle className="size-4" aria-hidden="true" />
          {t('workoutsPage.editor.library.info.video')}
        </a>
      )}

      <ChipList
        heading={t('workoutsPage.editor.library.info.mainMuscles')}
        items={(exercise.mainMuscles ?? []).map((muscle) => t(`enums.muscleGroup.${muscle}`))}
      />
      <ChipList
        heading={t('workoutsPage.editor.library.info.alsoWorked')}
        items={(exercise.alsoWorkedMuscles ?? []).map((muscle) => t(`enums.muscleGroup.${muscle}`))}
      />
      <ChipList
        heading={t('workoutsPage.editor.library.info.equipment')}
        items={(exercise.equipment ?? []).map((item) => t(`enums.equipment.${item}`))}
      />

      <ExerciseHowTo exerciseId={exercise.exerciseId ?? ''} />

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
