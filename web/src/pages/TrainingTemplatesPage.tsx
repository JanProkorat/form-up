import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import type { TrainingPlanTemplateSummaryDto } from '@/api/generated';
import Pagination from '@/components/library/Pagination';
import NewTrainingTemplateDrawer from '@/components/training/templates/NewTrainingTemplateDrawer';
import TrainingTemplateFilterBar from '@/components/training/templates/TrainingTemplateFilterBar';
import TrainingTemplatesTable from '@/components/training/templates/TrainingTemplatesTable';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTrainingTemplateListParams } from '@/hooks/useTrainingTemplateListParams';
import {
  useCopyTrainingTemplate,
  useDeleteTrainingTemplate,
  useTrainingTemplates,
} from '@/hooks/useTrainingTemplatesQueries';
import { showApiError, showSuccess } from '@/lib/api-errors';
import { PageEyebrow } from '@/components/library/PageHeader';

/**
 * The trainer-portal Training templates library: search, Goal / Length / Days per week / In use filters, a table,
 * pagination, copy, delete for the trainer's own templates, and the New template drawer. Trainer only (the route is
 * wrapped in a role guard).
 */
export default function TrainingTemplatesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { filters, setSearch, setGoal, setLength, setDaysPerWeek, setInUse, setPage, clearFilters } =
    useTrainingTemplateListParams();

  const [searchInput, setSearchInput] = useState(filters.search);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TrainingPlanTemplateSummaryDto | null>(null);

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

  const templatesQuery = useTrainingTemplates(filters);
  const deleteMutation = useDeleteTrainingTemplate();
  const copyMutation = useCopyTrainingTemplate();

  const rows = useMemo(() => templatesQuery.data?.items ?? [], [templatesQuery.data]);
  const totalCount = templatesQuery.data?.totalCount ?? 0;

  const hasActiveFilter =
    filters.search !== '' ||
    filters.goal.length > 0 ||
    filters.length.length > 0 ||
    filters.daysPerWeek.length > 0 ||
    filters.inUse.length > 0;
  const isPending = templatesQuery.isPending;
  const isError = templatesQuery.isError;
  const isEmpty = !isPending && !isError && rows.length === 0;

  async function confirmDelete() {
    const target = pendingDelete;
    if (!target?.templateId) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(target.templateId);
    } catch (error) {
      // A template that is gone or no longer ours: say so, and show the list as the server has it now.
      showApiError(error, 'trainingTemplates.delete.failed');
      void queryClient.invalidateQueries({ queryKey: ['training-templates'] });
    } finally {
      setPendingDelete(null);
    }
  }

  async function copy(template: TrainingPlanTemplateSummaryDto) {
    if (!template.templateId) {
      return;
    }
    try {
      await copyMutation.mutateAsync(template.templateId);
      showSuccess('trainingTemplates.copy.done', { name: template.name ?? '' });
    } catch (error) {
      showApiError(error, 'trainingTemplates.copy.failed');
      void queryClient.invalidateQueries({ queryKey: ['training-templates'] });
    }
  }

  const emptyState = (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-body text-muted-foreground">
        {hasActiveFilter ? t('trainingTemplates.emptyFiltered') : t('trainingTemplates.empty')}
      </p>
      {hasActiveFilter && (
        <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
          {t('trainingTemplates.clearFilters')}
        </Button>
      )}
    </div>
  );

  const errorState = (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-body text-muted-foreground">{t('trainingTemplates.loadError')}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => void templatesQuery.refetch()}>
        {t('trainingTemplates.retry')}
      </Button>
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-col gap-1.5">
            <PageEyebrow label={t('sidebar.trainingSection')} tone="training" />
            <h1 className="text-display font-semibold text-ink">{t('trainingTemplates.title')}</h1>
          </div>
          <p className="text-body text-muted-foreground">{t('trainingTemplates.subtitle')}</p>
        </div>
        <Button type="button" size="lg" className="gap-1.75 px-3.5 font-semibold" onClick={() => setDrawerOpen(true)}>
          <Plus aria-hidden="true" />
          {t('trainingTemplates.newTemplate')}
        </Button>
      </div>

      <TrainingTemplateFilterBar
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        values={{ goal: filters.goal, length: filters.length, daysPerWeek: filters.daysPerWeek, inUse: filters.inUse }}
        onGoalChange={setGoal}
        onLengthChange={setLength}
        onDaysPerWeekChange={setDaysPerWeek}
        onInUseChange={setInUse}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-panel">
        {/* The real scroller in both directions: the table keeps its minimum width and this panel scrolls sideways. */}
        <div className="flex-1 overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          {isPending && <Skeleton className="m-4 h-60 rounded-xl" />}
          {!isPending && isError && errorState}
          {isEmpty && emptyState}
          {!isPending && !isError && rows.length > 0 && (
            <TrainingTemplatesTable templates={rows} onCopy={(template) => void copy(template)} onDelete={setPendingDelete} />
          )}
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

      <NewTrainingTemplateDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(templateId) => navigate(`/training-templates/${templateId}`)}
      />

      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('trainingTemplates.delete.title')}</DialogTitle>
            <DialogDescription>{t('trainingTemplates.delete.description', { name: pendingDelete?.name ?? '' })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => void confirmDelete()}
            >
              {t('trainingTemplates.delete.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
