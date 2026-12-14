import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '@dnd-kit/react';
import { GripVertical, Plus, Search } from 'lucide-react';
import { FoodSortDirection } from '@/api/food-types';
import { ExerciseCategory, ExerciseVisibility, type ExerciseSummary } from '@/api/generated';
import LibraryLoadMoreSentinel from '@/components/library/LibraryLoadMoreSentinel';
import { ChipGroup, FiltersShell, LibraryFiltersTrigger } from '@/components/library/LibraryFilterPopover';
import { ExerciseThumb } from '@/components/training/workouts/editor/ExerciseCell';
import ExerciseInfoPopover from '@/components/training/workouts/editor/ExerciseInfoPopover';
import { LIBRARY_DRAG, LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useInfiniteExercises } from '@/hooks/useExercisesQueries';
import { firstPageTotal, useScrollTopOnChange } from '@/hooks/useInfiniteLibrary';
import type { ExerciseListFilters } from '@/hooks/useExerciseListParams';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 20;
/** The categories the board lists. */
const CATEGORIES = [ExerciseCategory.Strength, ExerciseCategory.Cardio, ExerciseCategory.Mobility] as const;

interface PanelFilters {
  categories: ExerciseCategory[];
  mine: ExerciseVisibility[];
}

const NO_FILTERS: PanelFilters = { categories: [], mine: [] };

function filtersFor(filters: PanelFilters, search: string): Omit<ExerciseListFilters, 'page'> {
  return {
    search,
    bodyPart: [],
    equipment: [],
    category: filters.categories,
    owner: filters.mine,
    tags: [],
    sortBy: 'name',
    sortDir: FoodSortDirection.Ascending,
    pageSize: PAGE_SIZE,
  };
}

interface RowProps {
  exercise: ExerciseSummary;
  disabled: boolean;
  /** "+" is off but the row still drags. */
  addDisabled: boolean;
  onAdd: (ref: ExerciseRef) => void;
}

/** One library exercise: the row drags onto the list, a click opens its info popover, "+" adds it at the end. */
function LibraryRow({ exercise, disabled, addDisabled, onAdd }: RowProps) {
  const { t } = useTranslation();
  const [infoOpen, setInfoOpen] = useState(false);
  const infoButtonRef = useRef<HTMLButtonElement>(null);
  const name = exercise.name ?? exercise.rawName ?? '';
  const id = exercise.exerciseId ?? '';
  const { ref, handleRef, isDragging } = useDraggable({
    id: `library:${id}`,
    type: LIBRARY_DRAG,
    data: { kind: 'library', exerciseId: id, name },
    disabled,
    sensors: LIBRARY_SENSORS,
  });
  const subline = [
    ...(exercise.mainMuscles ?? []).slice(0, 2).map((muscle) => t(`enums.muscleGroup.${muscle}`)),
    ...(exercise.equipment ?? []).slice(0, 1).map((item) => t(`enums.equipment.${item}`)),
  ].join(' · ');

  return (
    <Popover open={infoOpen} onOpenChange={setInfoOpen} modal={false}>
      <PopoverAnchor asChild>
        <li
          ref={ref}
          data-testid="library-exercise"
          aria-label={disabled ? undefined : t('workoutsPage.editor.library.drag', { name })}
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
            aria-label={t('workoutsPage.editor.library.info.open', { name })}
            aria-expanded={infoOpen}
            onClick={() => setInfoOpen((open) => !open)}
            className={cn(
              'flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              disabled ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
            )}
          >
            {!disabled && <GripVertical className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <ExerciseThumb imageUrl={exercise.thumbnailUrl} className="size-8.5" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-copy font-semibold text-ink">{name}</span>
              {subline && <span className="truncate text-meta text-muted-foreground">{subline}</span>}
            </span>
          </button>
          {!disabled && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              data-no-drag
              disabled={addDisabled}
              className="shrink-0 rounded-full"
              aria-label={t('workoutsPage.editor.library.add', { name })}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onAdd({ exerciseId: id, name });
              }}
            >
              <Plus aria-hidden="true" />
            </Button>
          )}
        </li>
      </PopoverAnchor>
      {infoOpen && (
        <ExerciseInfoPopover
          exercise={exercise}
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
  readOnly: boolean;
  onAdd: (ref: ExerciseRef) => void;
  /** Replaces the hint under the filters, for editors that do not build a workout. */
  hint?: string;
  /** When set, "+" is disabled and this text replaces the hint; rows still drag. */
  addDisabledHint?: string;
}

/** The "Exercises" tab: the Exercises library with a search and a filter popup, draggable onto the workout. */
export default function ExerciseLibraryPanel({ readOnly, onAdd, hint, addDisabledHint }: Props) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState<PanelFilters>(NO_FILTERS);
  const scrollRef = useRef<HTMLDivElement>(null);
  const search = useDebouncedValue(searchInput, 300);
  const query = useInfiniteExercises(filtersFor(filters, search));
  const exercises = query.data?.pages.flatMap((page) => page.exercises) ?? [];
  const total = firstPageTotal(query.data);
  useScrollTopOnChange(scrollRef, JSON.stringify([search, filters]));
  const filterCount = filters.categories.length + filters.mine.length;
  const changeFilters = (next: PanelFilters) => {
    setFilters(next);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pt-3 pb-4.5">
      <Popover>
        <PopoverAnchor asChild>
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={searchInput}
                placeholder={t('workoutsPage.editor.library.search')}
                aria-label={t('workoutsPage.editor.library.search')}
                className="h-9 pl-9"
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <LibraryFiltersTrigger count={filterCount} tone="training" />
          </div>
        </PopoverAnchor>
        <FiltersShell
          tone="training"
          count={filterCount}
          matchCount={total}
          matchKey="workoutsPage.editor.library.match"
          onClear={() => changeFilters(NO_FILTERS)}
        >
          <ChipGroup
            label={t('exercisesPage.filters.category')}
            options={CATEGORIES.map((value) => ({ value, label: t(`workoutsPage.editor.library.chip.${value}`) }))}
            selected={filters.categories}
            onChange={(categories) => changeFilters({ ...filters, categories })}
          />
          <ChipGroup
            label={t('library.filters.owner')}
            options={[{ value: ExerciseVisibility.Mine, label: t('workoutsPage.editor.library.chip.mine') }]}
            selected={filters.mine}
            onChange={(mine) => changeFilters({ ...filters, mine })}
          />
        </FiltersShell>
      </Popover>
      {!readOnly && <p className="text-meta text-muted-foreground">{addDisabledHint ?? hint ?? t('workoutsPage.editor.library.hint')}</p>}

      <div ref={scrollRef} className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
        {query.isPending && (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        )}
        {query.isError && !query.isFetchNextPageError && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-body text-muted-foreground">{t('workoutsPage.editor.library.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('workoutsPage.retry')}
            </Button>
          </div>
        )}
        {query.data && (
          <ul className="flex flex-col gap-2">
            {exercises.map((exercise) => (
              <LibraryRow key={exercise.exerciseId} exercise={exercise} disabled={readOnly} addDisabled={addDisabledHint !== undefined} onAdd={onAdd} />
            ))}
            {exercises.length === 0 && <li className="text-body text-muted-foreground">{t('workoutsPage.editor.library.empty')}</li>}
          </ul>
        )}
        {query.data && (
          <LibraryLoadMoreSentinel
            hasNextPage={query.hasNextPage}
            isFetchingNextPage={query.isFetchingNextPage}
            failed={query.isFetchNextPageError}
            onLoadMore={() => void query.fetchNextPage()}
            scrollRef={scrollRef}
          />
        )}
      </div>
    </div>
  );
}
