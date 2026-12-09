import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '@dnd-kit/react';
import { Dumbbell, GripVertical, Layers, Loader2, Plus, Search } from 'lucide-react';
import { FoodSortDirection } from '@/api/food-types';
import { WorkoutOwnerTab, type WorkoutTemplateListItem } from '@/api/generated';
import { WORKOUT_DRAG } from '@/components/training/sessions/editor/session-editor-drag';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { formatSummary } from '@/components/training/workouts/workoutFormatModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useExercises } from '@/hooks/useExercisesQueries';
import { useWorkouts } from '@/hooks/useWorkoutsQueries';
import { cn } from '@/lib/utils';

export type LibraryTab = 'workouts' | 'exercises';

const PAGE_SIZE = 20;

interface RowProps {
  workout: WorkoutTemplateListItem;
  adding: boolean;
  onAdd: (workoutId: string) => void;
}

/** One library workout: the row drags into the block list, "+" adds it at the end. */
export function WorkoutRow({ workout, adding, onAdd }: RowProps) {
  const { t } = useTranslation();
  const name = workout.name ?? '';
  const id = workout.templateId ?? '';
  const { ref, handleRef, isDragging } = useDraggable({
    id: `library-workout:${id}`,
    type: WORKOUT_DRAG,
    data: { kind: 'workout', workoutId: id, name },
    sensors: LIBRARY_SENSORS,
  });
  const subline = [formatSummary(workout, t), t('sessionsPage.editor.library.exercisesShort', { count: workout.exerciseCount ?? 0 })].join(' · ');

  return (
    <li
      ref={ref}
      data-testid="library-workout"
      className={cn('flex items-center gap-2 rounded-xl border border-line bg-card p-2 shadow-panel', isDragging && 'opacity-50')}
    >
      <div
        ref={handleRef}
        aria-label={t('sessionsPage.editor.library.drag', { name })}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-2 active:cursor-grabbing"
      >
        <GripVertical className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-copy font-semibold text-ink">{name}</span>
          <span className="truncate text-meta text-muted-foreground">{subline}</span>
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        data-no-drag
        disabled={adding}
        className="shrink-0 rounded-full"
        aria-label={t('sessionsPage.editor.library.add', { name })}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => onAdd(id)}
      >
        {adding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
      </Button>
    </li>
  );
}

interface Props {
  tab: LibraryTab;
  onTabChange: (tab: LibraryTab) => void;
  /** The library workout being fetched for a block, if any. */
  addingWorkoutId: string | null;
  onAddWorkout: (workoutId: string) => void;
  onAddExercise: (ref: ExerciseRef) => void;
}

/** The "Library" tab: Workouts and Exercises sub-tabs with counts, each draggable into the session or added with "+". */
export default function SessionLibraryPanel({ tab, onTabChange, addingWorkoutId, onAddWorkout, onAddExercise }: Props) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput, 300);
  const workouts = useWorkouts({
    search,
    owner: WorkoutOwnerTab.All,
    bodyPart: null,
    format: null,
    equipment: null,
    tags: [],
    page,
    pageSize: PAGE_SIZE,
  });
  // The exercise count of the unfiltered library; it shares its cache entry with the panel's own first page.
  const exerciseCount = useExercises({
    search: '',
    bodyPart: null,
    equipment: null,
    category: null,
    owner: null,
    tags: [],
    sortBy: 'name',
    sortDir: FoodSortDirection.Ascending,
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const items = workouts.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((workouts.data?.totalCount ?? 0) / PAGE_SIZE));

  const tabs: { id: LibraryTab; label: string; count: number | undefined; icon: typeof Layers }[] = [
    { id: 'workouts', label: t('sessionsPage.editor.library.workouts'), count: workouts.data?.totalCount, icon: Layers },
    { id: 'exercises', label: t('sessionsPage.editor.library.exercises'), count: exerciseCount.data?.totalCount, icon: Dumbbell },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pt-3">
      <div role="tablist" aria-label={t('sessionsPage.editor.library.tabs')} className="flex gap-1.5 px-4">
        {tabs.map(({ id, label, count }) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onTabChange(id)}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-copy font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                selected ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
              )}
            >
              {label}
              {count !== undefined && <span className={cn('font-medium', selected ? 'opacity-80' : 'text-muted-foreground')}>{count}</span>}
            </button>
          );
        })}
      </div>

      {tab === 'exercises' ? (
        <ExerciseLibraryPanel readOnly={false} onAdd={onAddExercise} hint={t('sessionsPage.editor.library.exercisesHint')} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pb-4.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={searchInput}
              placeholder={t('sessionsPage.editor.library.search')}
              aria-label={t('sessionsPage.editor.library.search')}
              className="h-9 pl-9"
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <p className="text-meta text-muted-foreground">{t('sessionsPage.editor.library.workoutsHint')}</p>
          <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
            {workouts.isPending && (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 5 }, (_, index) => (
                  <Skeleton key={index} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            )}
            {workouts.isError && (
              <div className="flex flex-col items-start gap-2">
                <p className="text-body text-muted-foreground">{t('sessionsPage.editor.library.loadError')}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void workouts.refetch()}>
                  {t('sessionsPage.retry')}
                </Button>
              </div>
            )}
            {workouts.isSuccess && (
              <ul className="flex flex-col gap-2">
                {items.map((workout) => (
                  <WorkoutRow key={workout.templateId} workout={workout} adding={addingWorkoutId === workout.templateId} onAdd={onAddWorkout} />
                ))}
                {items.length === 0 && <li className="text-body text-muted-foreground">{t('sessionsPage.editor.library.emptyWorkouts')}</li>}
              </ul>
            )}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 text-body text-muted-foreground">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                {t('workoutsPage.editor.library.previous')}
              </Button>
              <span>{t('workoutsPage.editor.library.page', { page, total: totalPages })}</span>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>
                {t('workoutsPage.editor.library.next')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
