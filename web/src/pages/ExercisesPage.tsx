import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import Pagination from '@/components/library/Pagination';
import ExerciseDrawerSlot from '@/components/training/exercises/ExerciseDrawerSlot';
import ExerciseFilterBar from '@/components/training/exercises/ExerciseFilterBar';
import ExercisesTable from '@/components/training/exercises/ExercisesTable';
import { sortExercises } from '@/components/training/exercises/exerciseSort';
import { Button } from '@/components/ui/button';
import { useActiveRoles } from '@/hooks/useActiveRoles';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { MAX_TAG_FILTER, useExerciseListParams } from '@/hooks/useExerciseListParams';
import { useExercises } from '@/hooks/useExercisesQueries';
import { useTrainingTags } from '@/hooks/useTrainingTagsQueries';

interface DrawerState {
  open: boolean;
  /** `null` is a new exercise. */
  exerciseId: string | null;
}

/**
 * The trainer-portal Exercises library: search, Body part / Equipment / Category / Owner / Tags filters, the
 * exercises table and pagination. Trainer only (the route is wrapped in a role guard). The drawer for viewing,
 * creating and editing an exercise plugs into `ExerciseDrawerSlot`.
 */
export default function ExercisesPage() {
  const { t, i18n } = useTranslation();
  const {
    filters,
    setSearch,
    setBodyPart,
    setEquipment,
    setCategory,
    setOwner,
    setTags,
    cycleSort,
    setPage,
    clearFilters,
  } = useExerciseListParams();
  const { hasRole } = useActiveRoles();
  const isTrainer = hasRole('Trainer');

  const [searchInput, setSearchInput] = useState(filters.search);
  const [drawer, setDrawer] = useState<DrawerState>({ open: false, exerciseId: null });

  // Re-sync the input when the URL's search value changes elsewhere (back/forward, clear filters).
  const [syncedSearch, setSyncedSearch] = useState(filters.search);
  if (filters.search !== syncedSearch) {
    setSyncedSearch(filters.search);
    setSearchInput(filters.search);
  }

  useDebouncedValue(searchInput, 300, () => {
    if (searchInput !== filters.search) {
      setSearch(searchInput);
    }
  });

  // The tag endpoint answers 403 to anyone but a Trainer, so only a Trainer requests it.
  const tagsQuery = useTrainingTags(isTrainer);
  // A tag filter left in the URL must not narrow (or fail) a caller who has no tags.
  const effectiveTags = isTrainer ? filters.tags : [];
  const exercisesQuery = useExercises({ ...filters, tags: effectiveTags });

  const loaded = exercisesQuery.data?.exercises;
  const rows = useMemo(
    () => sortExercises(loaded ?? [], filters.sortBy, filters.sortDir, t, i18n.language),
    [loaded, filters.sortBy, filters.sortDir, t, i18n.language],
  );
  const totalCount = exercisesQuery.data?.totalCount ?? 0;

  const hasActiveFilter =
    filters.search !== '' ||
    filters.bodyPart !== null ||
    filters.equipment !== null ||
    filters.category !== null ||
    filters.owner !== null ||
    effectiveTags.length > 0;
  const showEmptyFooter = !exercisesQuery.isPending && !exercisesQuery.isError && rows.length === 0;

  return (
    <div className="flex h-full flex-col gap-4">
      <h1 className="text-display font-semibold text-ink">{t('exercisesPage.title')}</h1>

      <ExerciseFilterBar
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        values={{
          bodyPart: filters.bodyPart,
          equipment: filters.equipment,
          category: filters.category,
          owner: filters.owner,
          tagIds: effectiveTags,
        }}
        onBodyPartChange={setBodyPart}
        onEquipmentChange={setEquipment}
        onCategoryChange={setCategory}
        onOwnerChange={setOwner}
        onTagIdsChange={setTags}
        showOwner
        showTags={isTrainer}
        tags={tagsQuery.data ?? []}
        tagsPending={tagsQuery.isPending}
        maxTags={MAX_TAG_FILTER}
        action={
          <Button
            type="button"
            size="lg"
            className="gap-1.75 px-3.5 font-semibold"
            onClick={() => setDrawer({ open: true, exerciseId: null })}
          >
            <Plus aria-hidden="true" />
            {t('exercisesPage.newExercise')}
          </Button>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-panel">
        {/* The real vertical scroller; see IngredientsPage for why the table container is made overflow-visible. */}
        <div className="flex-1 overflow-y-auto [&_[data-slot=table-container]]:overflow-visible">
          <ExercisesTable
            exercises={rows}
            isPending={exercisesQuery.isPending}
            isError={exercisesQuery.isError}
            onRetry={() => void exercisesQuery.refetch()}
            hasActiveFilter={hasActiveFilter}
            onClearFilters={clearFilters}
            onRowClick={(exercise) => setDrawer({ open: true, exerciseId: exercise.exerciseId ?? null })}
            sortBy={filters.sortBy}
            sortDir={filters.sortDir}
            onSortChange={cycleSort}
            showTagsColumn={isTrainer}
          />
        </div>
        <Pagination
          rowCount={rows.length}
          page={filters.page}
          pageSize={filters.pageSize}
          totalCount={totalCount}
          onPageChange={setPage}
        />
        {showEmptyFooter && (
          <div className="border-t border-line px-5 py-4 text-body text-muted-foreground">
            {t('library.pagination.viewing', { count: 0, total: totalCount })}
          </div>
        )}
      </div>

      <ExerciseDrawerSlot
        open={drawer.open}
        exerciseId={drawer.exerciseId}
        onClose={() => setDrawer((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}
