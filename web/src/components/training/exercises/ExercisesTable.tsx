import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';
import { ExerciseVisibility, type ExerciseSummary } from '@/api/generated';
import { FoodSortDirection } from '@/api/food-types';
import SortableColumnHeader from '@/components/library/SortableColumnHeader';
import { sortAriaValue } from '@/components/library/sortAria';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import { equipmentText } from '@/components/training/exercises/exerciseSort';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ExerciseSortField } from '@/hooks/useExerciseListParams';

const SKELETON_ROW_COUNT = 5;
const HEAD_CLASS = 'px-4 py-3.5 text-meta font-semibold';
const CELL_CLASS = 'px-4 py-2.75';

const LIBRARY_BADGE = {
  [ExerciseVisibility.System]: { variant: 'library-system', labelKey: 'library.badge.system' },
  [ExerciseVisibility.Mine]: { variant: 'library-mine', labelKey: 'library.badge.mine' },
  [ExerciseVisibility.Shared]: { variant: 'library-shared', labelKey: 'library.badge.shared' },
} as const;

interface Props {
  exercises: ExerciseSummary[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  hasActiveFilter: boolean;
  onClearFilters: () => void;
  onRowClick: (exercise: ExerciseSummary) => void;
  sortBy: ExerciseSortField | null;
  sortDir: FoodSortDirection;
  onSortChange: (field: ExerciseSortField) => void;
  /** The coach's own tags column; hidden for callers who have no tags (the admin system-exercise page). */
  showTagsColumn?: boolean;
  /** The Library (System / Mine / Shared) column. */
  showLibraryColumn?: boolean;
}

/** The exercises table. Presentational: data, callbacks and which optional columns show all come in as props. */
export default function ExercisesTable({
  exercises,
  isPending,
  isError,
  onRetry,
  hasActiveFilter,
  onClearFilters,
  onRowClick,
  sortBy,
  sortDir,
  onSortChange,
  showTagsColumn = true,
  showLibraryColumn = true,
}: Props) {
  const { t } = useTranslation();
  const columnCount = 4 + (showTagsColumn ? 1 : 0) + (showLibraryColumn ? 1 : 0);

  function sortable(field: ExerciseSortField, label: string) {
    return {
      field,
      label,
      sortBy,
      sortDir,
      onSortChange,
      sortButtonLabel: t('library.sortButtonLabel', { column: label }),
    };
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, exercise: ExerciseSummary) {
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onRowClick(exercise);
    }
  }

  return (
    <Table className="min-w-240">
      <TableHeader className="sticky top-0 z-10 bg-card">
        <TableRow className="border-line hover:bg-transparent">
          <TableHead className={HEAD_CLASS} aria-sort={sortAriaValue(sortBy, sortDir, 'name')}>
            <SortableColumnHeader {...sortable('name', t('exercisesPage.table.name'))} />
          </TableHead>
          <TableHead className={HEAD_CLASS}>{t('exercisesPage.table.bodyParts')}</TableHead>
          <TableHead className={`w-44 ${HEAD_CLASS}`} aria-sort={sortAriaValue(sortBy, sortDir, 'equipment')}>
            <SortableColumnHeader {...sortable('equipment', t('exercisesPage.table.equipment'))} />
          </TableHead>
          <TableHead className={`w-36 ${HEAD_CLASS}`} aria-sort={sortAriaValue(sortBy, sortDir, 'category')}>
            <SortableColumnHeader {...sortable('category', t('exercisesPage.table.category'))} />
          </TableHead>
          {showTagsColumn && <TableHead className={`w-40 ${HEAD_CLASS}`}>{t('exercisesPage.table.tags')}</TableHead>}
          {showLibraryColumn && (
            <TableHead className={`w-28 ${HEAD_CLASS}`} aria-sort={sortAriaValue(sortBy, sortDir, 'library')}>
              <SortableColumnHeader {...sortable('library', t('exercisesPage.table.library'))} />
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {isPending &&
          Array.from({ length: SKELETON_ROW_COUNT }).map((_, index) => (
            <TableRow key={index}>
              <TableCell colSpan={columnCount}>
                <Skeleton className="h-10 w-full" />
              </TableCell>
            </TableRow>
          ))}

        {!isPending && isError && (
          <TableRow>
            <TableCell colSpan={columnCount} className="py-10 text-center">
              <div className="flex flex-col items-center gap-3">
                <p className="text-body text-muted-foreground">{t('exercisesPage.loadError')}</p>
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                  {t('exercisesPage.retry')}
                </Button>
              </div>
            </TableCell>
          </TableRow>
        )}

        {!isPending && !isError && exercises.length === 0 && (
          <TableRow>
            <TableCell colSpan={columnCount} className="py-10 text-center">
              <div className="flex flex-col items-center gap-2">
                <p className="text-body text-muted-foreground">
                  {hasActiveFilter ? t('exercisesPage.emptyFiltered') : t('exercisesPage.empty')}
                </p>
                {hasActiveFilter && (
                  <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
                    {t('exercisesPage.clearFilters')}
                  </Button>
                )}
              </div>
            </TableCell>
          </TableRow>
        )}

        {!isPending &&
          !isError &&
          exercises.map((exercise) => {
            const mainMuscles = exercise.mainMuscles ?? [];
            const alsoWorked = (exercise.alsoWorkedMuscles ?? []).filter((muscle) => !mainMuscles.includes(muscle));
            const badge = LIBRARY_BADGE[exercise.visibility ?? ExerciseVisibility.System];
            // The list DTO has no video field; a thumbnail only exists when the exercise has a video.
            const hasVideo = Boolean(exercise.thumbnailUrl);
            return (
              <TableRow
                key={exercise.exerciseId}
                tabIndex={0}
                className="cursor-pointer border-line outline-none focus-visible:bg-muted"
                onClick={() => onRowClick(exercise)}
                onKeyDown={(event) => onRowKeyDown(event, exercise)}
              >
                <TableCell className={CELL_CLASS}>
                  <div className="flex items-center gap-3">
                    <div className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {exercise.thumbnailUrl && (
                        <img src={exercise.thumbnailUrl} alt="" className="size-full object-cover" />
                      )}
                      {hasVideo && (
                        <span
                          className="absolute right-1 bottom-1 flex size-4.5 items-center justify-center rounded-full bg-ink text-primary-foreground"
                          aria-hidden="true"
                        >
                          <Play className="size-2.5 fill-current" />
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-copy font-semibold text-ink">{exercise.name}</span>
                      {hasVideo && <span className="text-meta text-muted-foreground">{t('exercisesPage.table.video')}</span>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className={CELL_CLASS}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {mainMuscles.map((muscle) => (
                      <MuscleChip key={muscle} muscle={muscle} main />
                    ))}
                    {alsoWorked.map((muscle) => (
                      <MuscleChip key={muscle} muscle={muscle} main={false} />
                    ))}
                  </div>
                </TableCell>
                <TableCell className={`${CELL_CLASS} text-copy text-ink`}>{equipmentText(exercise, t)}</TableCell>
                <TableCell className={`${CELL_CLASS} text-copy text-ink`}>
                  {exercise.category && t(`enums.category.${exercise.category}`)}
                </TableCell>
                {showTagsColumn && (
                  <TableCell className={CELL_CLASS}>
                    <div className="flex flex-wrap items-center gap-1">
                      {(exercise.tags ?? []).map((tag) => (
                        <span
                          key={tag.id}
                          className="inline-flex items-center rounded-md bg-muted px-2 py-1 text-meta font-semibold text-ink-2"
                        >
                          {tag.name}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                )}
                {showLibraryColumn && (
                  <TableCell className={CELL_CLASS}>
                    <Badge variant={badge.variant}>{t(badge.labelKey)}</Badge>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
      </TableBody>
    </Table>
  );
}
