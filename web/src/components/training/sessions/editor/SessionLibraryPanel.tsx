import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '@dnd-kit/react';
import { Dumbbell, GripVertical, Layers, Loader2, Plus, Search } from 'lucide-react';
import { FoodSortDirection } from '@/api/food-types';
import { WorkoutOwnerTab, type WorkoutTemplateListItem } from '@/api/generated';
import LibraryLoadMoreSentinel from '@/components/library/LibraryLoadMoreSentinel';
import { WORKOUT_DRAG } from '@/components/training/sessions/editor/session-editor-drag';
import WorkoutInfoPopover from '@/components/training/sessions/editor/WorkoutInfoPopover';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { formatSummary } from '@/components/training/workouts/workoutFormatModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useExercises } from '@/hooks/useExercisesQueries';
import { firstPageTotal, useScrollTopOnChange } from '@/hooks/useInfiniteLibrary';
import { useInfiniteWorkouts } from '@/hooks/useWorkoutsQueries';
import { cn } from '@/lib/utils';

export type LibraryTab = 'workouts' | 'exercises';

const PAGE_SIZE = 20;

interface RowProps {
  workout: WorkoutTemplateListItem;
  adding: boolean;
  /** "+" is off; the row still drags and opens its details. */
  addDisabled?: boolean;
  onAdd: (workoutId: string) => void;
}

/** One library workout: the row drags into the block list, a click opens its info popover, "+" adds it at the end. */
export function WorkoutRow({ workout, adding, addDisabled = false, onAdd }: RowProps) {
  const { t } = useTranslation();
  const [infoOpen, setInfoOpen] = useState(false);
  const infoButtonRef = useRef<HTMLButtonElement>(null);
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
    <Popover open={infoOpen} onOpenChange={setInfoOpen} modal={false}>
      <PopoverAnchor asChild>
        <li
          ref={ref}
          data-testid="library-workout"
          aria-label={t('sessionsPage.editor.library.drag', { name })}
          className={cn(
            'flex items-center gap-2 rounded-xl border border-line bg-card p-2 shadow-panel',
            isDragging && 'opacity-50',
            infoOpen && 'border-ink',
          )}
        >
          {/* The info button is also the drag handle: a click opens the popover, a press-and-move drags. "+" stays outside it. */}
          <button
            ref={(element) => {
              infoButtonRef.current = element;
              handleRef(element);
            }}
            type="button"
            aria-label={t('sessionsPage.editor.library.info.open', { name })}
            aria-expanded={infoOpen}
            onClick={() => setInfoOpen((open) => !open)}
            className="flex min-w-0 flex-1 cursor-grab items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
          >
            <GripVertical className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-copy font-semibold text-ink">{name}</span>
              <span className="truncate text-meta text-muted-foreground">{subline}</span>
            </span>
          </button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-no-drag
            disabled={adding || addDisabled}
            className="shrink-0 rounded-full"
            aria-label={t('sessionsPage.editor.library.add', { name })}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onAdd(id);
            }}
          >
            {adding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
          </Button>
        </li>
      </PopoverAnchor>
      {infoOpen && (
        <WorkoutInfoPopover
          workout={workout}
          onClose={() => setInfoOpen(false)}
          onInteractOutside={(event) => {
            // A press on this row's own button is handled by its click (it toggles); don't dismiss first and reopen.
            if (event.target instanceof Node && infoButtonRef.current?.contains(event.target)) {
              event.preventDefault();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            infoButtonRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </Popover>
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const search = useDebouncedValue(searchInput, 300);
  const workouts = useInfiniteWorkouts({
    search,
    owner: WorkoutOwnerTab.All,
    bodyPart: [],
    format: [],
    equipment: [],
    tags: [],
    pageSize: PAGE_SIZE,
  });
  // The exercise count of the unfiltered library: a one-row request of its own, since the exercises tab's list is
  // a growing one under its own search and filters.
  const exerciseCount = useExercises({
    search: '',
    bodyPart: [],
    equipment: [],
    category: [],
    owner: [],
    tags: [],
    sortBy: 'name',
    sortDir: FoodSortDirection.Ascending,
    page: 1,
    pageSize: 1,
  });
  const items = workouts.data?.pages.flatMap((page) => page.items) ?? [];
  useScrollTopOnChange(scrollRef, search);

  const tabs: { id: LibraryTab; label: string; count: number | undefined; icon: typeof Layers }[] = [
    { id: 'workouts', label: t('sessionsPage.editor.library.workouts'), count: firstPageTotal(workouts.data), icon: Layers },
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
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <p className="text-meta text-muted-foreground">{t('sessionsPage.editor.library.workoutsHint')}</p>
          <div ref={scrollRef} className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
            {workouts.isPending && (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 5 }, (_, index) => (
                  <Skeleton key={index} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            )}
            {workouts.isError && !workouts.isFetchNextPageError && (
              <div className="flex flex-col items-start gap-2">
                <p className="text-body text-muted-foreground">{t('sessionsPage.editor.library.loadError')}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void workouts.refetch()}>
                  {t('sessionsPage.retry')}
                </Button>
              </div>
            )}
            {workouts.data && (
              <ul className="flex flex-col gap-2">
                {items.map((workout) => (
                  <WorkoutRow key={workout.templateId} workout={workout} adding={addingWorkoutId === workout.templateId} onAdd={onAddWorkout} />
                ))}
                {items.length === 0 && <li className="text-body text-muted-foreground">{t('sessionsPage.editor.library.emptyWorkouts')}</li>}
              </ul>
            )}
            {workouts.data && (
              <LibraryLoadMoreSentinel
                hasNextPage={workouts.hasNextPage}
                isFetchingNextPage={workouts.isFetchingNextPage}
                failed={workouts.isFetchNextPageError}
                onLoadMore={() => void workouts.fetchNextPage()}
                scrollRef={scrollRef}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
