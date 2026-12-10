import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import type { PublicSessionResolution, WorkoutTemplateListItem } from '@/api/generated';
import type { SessionUsingRef } from '@/components/training/exercises/ExerciseDrawerModel';
import Pagination from '@/components/library/Pagination';
import NewWorkoutDrawer from '@/components/training/workouts/NewWorkoutDrawer';
import WorkoutCard from '@/components/training/workouts/WorkoutCard';
import WorkoutFilterBar from '@/components/training/workouts/WorkoutFilterBar';
import WorkoutSessionsDialog from '@/components/training/workouts/WorkoutSessionsDialog';
import { sessionsUsingWorkoutOf } from '@/components/training/workouts/workoutSessionsErrors';
import WorkoutsTable from '@/components/training/workouts/WorkoutsTable';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { MAX_TAG_FILTER } from '@/hooks/useExerciseListParams';
import { useTrainingTags } from '@/hooks/useTrainingTagsQueries';
import { useViewMode } from '@/hooks/useViewMode';
import { useWorkoutListParams } from '@/hooks/useWorkoutListParams';
import { useDeleteWorkout, useWorkoutTabCounts, useWorkouts } from '@/hooks/useWorkoutsQueries';
import { showApiError } from '@/lib/api-errors';

const WORKOUTS_VIEW_MODE_KEY = 'workouts-view-mode';
const SKELETON_COUNT = 8;

/**
 * The trainer-portal Workouts library: search, Body part / Format / Equipment / Tags filters, the All / My library /
 * Public tabs with counts, cards or a table, pagination, delete for the trainer's own workouts, and the New
 * workout drawer. Trainer only (the route is wrapped in a role guard).
 */
export default function WorkoutsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { filters, setSearch, setOwner, setBodyPart, setFormat, setEquipment, setTags, setPage, clearFilters } =
    useWorkoutListParams();
  const { viewMode, setViewMode } = useViewMode(WORKOUTS_VIEW_MODE_KEY, 'grid');

  const [searchInput, setSearchInput] = useState(filters.search);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<WorkoutTemplateListItem | null>(null);
  // The own sessions that link the workout being deleted; set means the choice prompt is open.
  const [sessionsPrompt, setSessionsPrompt] = useState<{ target: WorkoutTemplateListItem; sessions: SessionUsingRef[] } | null>(null);
  const [resolving, setResolving] = useState<PublicSessionResolution | null>(null);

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

  const tagsQuery = useTrainingTags();
  const workoutsQuery = useWorkouts(filters);
  const deleteMutation = useDeleteWorkout();

  const rows = useMemo(() => workoutsQuery.data?.items ?? [], [workoutsQuery.data]);
  const totalCount = workoutsQuery.data?.totalCount ?? 0;
  const counts = useWorkoutTabCounts(filters, workoutsQuery.data?.totalCount);

  const hasActiveFilter =
    filters.search !== '' ||
    filters.bodyPart.length > 0 ||
    filters.format.length > 0 ||
    filters.equipment.length > 0 ||
    filters.tags.length > 0;
  const isPending = workoutsQuery.isPending;
  const isError = workoutsQuery.isError;
  const isEmpty = !isPending && !isError && rows.length === 0;

  /** Deletes `target`; `resolution` answers the sessions prompt, so a resend never asks again. */
  async function deleteWorkout(target: WorkoutTemplateListItem | null, resolution?: PublicSessionResolution) {
    if (!target?.templateId) {
      return;
    }
    try {
      await deleteMutation.mutateAsync({ templateId: target.templateId, version: target.version ?? 0, resolution });
      setSessionsPrompt(null);
    } catch (error) {
      const sessions = resolution === undefined ? sessionsUsingWorkoutOf(error) : null;
      if (sessions) {
        setSessionsPrompt({ target, sessions });
        return;
      }
      setSessionsPrompt(null);
      // A stale version or a workout that is no longer ours: say so, and show the list as the server has it now.
      showApiError(error, 'workoutsPage.delete.failed');
      void queryClient.invalidateQueries({ queryKey: ['workouts'] });
    } finally {
      setPendingDelete(null);
    }
  }

  async function resolveSessions(resolution: PublicSessionResolution) {
    setResolving(resolution);
    try {
      await deleteWorkout(sessionsPrompt?.target ?? null, resolution);
    } finally {
      setResolving(null);
    }
  }

  const emptyState = (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-body text-muted-foreground">
        {hasActiveFilter ? t('workoutsPage.emptyFiltered') : t('workoutsPage.empty')}
      </p>
      {hasActiveFilter && (
        <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
          {t('workoutsPage.clearFilters')}
        </Button>
      )}
    </div>
  );

  const errorState = (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-body text-muted-foreground">{t('workoutsPage.loadError')}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => void workoutsQuery.refetch()}>
        {t('workoutsPage.retry')}
      </Button>
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <h1 className="text-display font-semibold text-ink">{t('workoutsPage.title')}</h1>

      <WorkoutFilterBar
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        values={{
          owner: filters.owner,
          bodyPart: filters.bodyPart,
          format: filters.format,
          equipment: filters.equipment,
          tagIds: filters.tags,
        }}
        counts={counts}
        onOwnerChange={setOwner}
        onBodyPartChange={setBodyPart}
        onFormatChange={setFormat}
        onEquipmentChange={setEquipment}
        onTagIdsChange={setTags}
        tags={tagsQuery.data ?? []}
        tagsPending={tagsQuery.isPending}
        maxTags={MAX_TAG_FILTER}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        action={
          <Button type="button" size="lg" className="gap-1.75 px-3.5 font-semibold" onClick={() => setDrawerOpen(true)}>
            <Plus aria-hidden="true" />
            {t('workoutsPage.newWorkout')}
          </Button>
        }
      />

      {viewMode === 'grid' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          {isPending && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
                <Skeleton key={index} className="h-72 rounded-2xl" />
              ))}
            </div>
          )}
          {!isPending && isError && errorState}
          {isEmpty && emptyState}
          {!isPending && !isError && rows.length > 0 && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {rows.map((workout) => (
                <WorkoutCard key={workout.templateId} workout={workout} onDelete={setPendingDelete} />
              ))}
            </div>
          )}
          <Pagination
            bare
            rowCount={rows.length}
            page={filters.page}
            pageSize={filters.pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
          />
          {isEmpty && (
            <div className="px-1 py-2 text-body text-muted-foreground">
              {t('library.pagination.viewing', { count: 0, total: totalCount })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-panel">
          {/* The real scroller in both directions: the table keeps its minimum width and this panel scrolls sideways. */}
          <div className="flex-1 overflow-auto [&_[data-slot=table-container]]:overflow-visible">
            {isPending && <Skeleton className="m-4 h-60 rounded-xl" />}
            {!isPending && isError && errorState}
            {isEmpty && emptyState}
            {!isPending && !isError && rows.length > 0 && <WorkoutsTable workouts={rows} onDelete={setPendingDelete} />}
          </div>
          <Pagination
            rowCount={rows.length}
            page={filters.page}
            pageSize={filters.pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
          />
          {isEmpty && (
            <div className="border-t border-line px-5 py-4 text-body text-muted-foreground">
              {t('library.pagination.viewing', { count: 0, total: totalCount })}
            </div>
          )}
        </div>
      )}

      <NewWorkoutDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(templateId) => navigate(`/workouts/${templateId}`)}
      />

      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent className="md:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('workoutsPage.delete.title')}</DialogTitle>
            <DialogDescription>{t('workoutsPage.delete.description', { name: pendingDelete?.name ?? '' })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => void deleteWorkout(pendingDelete)}
            >
              {t('workoutsPage.delete.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <WorkoutSessionsDialog
        open={sessionsPrompt !== null}
        mode="deleted"
        workoutName={sessionsPrompt?.target.name ?? ''}
        sessions={sessionsPrompt?.sessions ?? []}
        resolving={resolving}
        onResolve={(resolution) => void resolveSessions(resolution)}
        onCancel={() => setSessionsPrompt(null)}
      />
    </div>
  );
}
