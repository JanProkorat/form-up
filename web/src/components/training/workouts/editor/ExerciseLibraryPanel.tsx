import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '@dnd-kit/react';
import { GripVertical, Plus, Search } from 'lucide-react';
import { FoodSortDirection } from '@/api/food-types';
import { ExerciseCategory, ExerciseVisibility, type ExerciseSummary } from '@/api/generated';
import { ExerciseThumb } from '@/components/training/workouts/editor/ExerciseCell';
import { LIBRARY_DRAG, LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useExercises } from '@/hooks/useExercisesQueries';
import type { ExerciseListFilters } from '@/hooks/useExerciseListParams';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 20;
/** The quick filters: everything, the caller's own, and the categories the board lists. */
const CHIPS = ['all', 'mine', ExerciseCategory.Strength, ExerciseCategory.Cardio, ExerciseCategory.Mobility] as const;
type Chip = (typeof CHIPS)[number];

function filtersFor(chip: Chip, search: string, page: number): ExerciseListFilters {
  return {
    search,
    bodyPart: null,
    equipment: null,
    category: chip === 'all' || chip === 'mine' ? null : chip,
    owner: chip === 'mine' ? ExerciseVisibility.Mine : null,
    tags: [],
    sortBy: 'name',
    sortDir: FoodSortDirection.Ascending,
    page,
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

/** One library exercise: the row drags onto the list, "+" adds it at the end. */
function LibraryRow({ exercise, disabled, addDisabled, onAdd }: RowProps) {
  const { t } = useTranslation();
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
    <li
      ref={ref}
      data-testid="library-exercise"
      className={cn(
        'flex items-center gap-2 rounded-xl border border-line bg-card p-2 shadow-panel',
        isDragging && 'opacity-50',
      )}
    >
      {/* The drag handle holds no control, so the add button beside it is the row's only nested control. */}
      <div
        ref={handleRef}
        aria-label={disabled ? undefined : t('workoutsPage.editor.library.drag', { name })}
        className={cn('flex min-w-0 flex-1 items-center gap-2', !disabled && 'cursor-grab active:cursor-grabbing')}
      >
        {!disabled && <GripVertical className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <ExerciseThumb imageUrl={exercise.thumbnailUrl} className="size-8.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-copy font-semibold text-ink">{name}</span>
          {subline && <span className="truncate text-meta text-muted-foreground">{subline}</span>}
        </span>
      </div>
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
          onClick={() => onAdd({ exerciseId: id, name })}
        >
          <Plus aria-hidden="true" />
        </Button>
      )}
    </li>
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

/** The "Exercises" tab: the Exercises library with a search and quick filters, draggable onto the workout. */
export default function ExerciseLibraryPanel({ readOnly, onAdd, hint, addDisabledHint }: Props) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const [chip, setChip] = useState<Chip>('all');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput, 300);
  const query = useExercises(filtersFor(chip, search, page));
  const exercises = query.data?.exercises ?? [];
  const totalPages = Math.max(1, Math.ceil((query.data?.totalCount ?? 0) / PAGE_SIZE));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pt-3 pb-4.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={searchInput}
          placeholder={t('workoutsPage.editor.library.search')}
          aria-label={t('workoutsPage.editor.library.search')}
          className="h-9 pl-9"
          onChange={(event) => {
            setSearchInput(event.target.value);
            setPage(1);
          }}
        />
      </div>
      <div role="group" aria-label={t('workoutsPage.editor.library.filters')} className="flex flex-wrap gap-1.5">
        {CHIPS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={chip === option}
            onClick={() => {
              setChip(option);
              setPage(1);
            }}
            className={cn(
              'inline-flex h-7 cursor-pointer items-center rounded-full border px-3 text-body font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              chip === option ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
            )}
          >
            {t(`workoutsPage.editor.library.chip.${option}`)}
          </button>
        ))}
      </div>
      {!readOnly && <p className="text-meta text-muted-foreground">{addDisabledHint ?? hint ?? t('workoutsPage.editor.library.hint')}</p>}

      <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
        {query.isPending && (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        )}
        {query.isError && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-body text-muted-foreground">{t('workoutsPage.editor.library.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('workoutsPage.retry')}
            </Button>
          </div>
        )}
        {query.isSuccess && (
          <ul className="flex flex-col gap-2">
            {exercises.map((exercise) => (
              <LibraryRow key={exercise.exerciseId} exercise={exercise} disabled={readOnly} addDisabled={addDisabledHint !== undefined} onAdd={onAdd} />
            ))}
            {exercises.length === 0 && <li className="text-body text-muted-foreground">{t('workoutsPage.editor.library.empty')}</li>}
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
  );
}
