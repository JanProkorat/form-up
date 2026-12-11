import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { SessionOwnerTab, type SessionTemplateSummaryDto } from '@/api/generated';
import Pagination from '@/components/library/Pagination';
import NewSessionDrawer from '@/components/training/sessions/NewSessionDrawer';
import SessionFilterBar, { type SessionTabCounts } from '@/components/training/sessions/SessionFilterBar';
import SessionsTable from '@/components/training/sessions/SessionsTable';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useSessionListParams } from '@/hooks/useSessionListParams';
import { useCopySession, useDeleteSession, useSessions } from '@/hooks/useSessionsQueries';
import { showApiError, showSuccess } from '@/lib/api-errors';
import { PageEyebrow } from '@/components/library/PageHeader';

/**
 * The trainer-portal Sessions library: search, Body part / Format / Level / Time filters, the All / My library /
 * Public tabs with counts, a table, pagination, copy, delete for the trainer's own sessions, and the New session
 * drawer. Trainer only (the route is wrapped in a role guard).
 */
export default function SessionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { filters, setSearch, setOwner, setBodyPart, setFormat, setLevel, setTime, setPage, clearFilters } =
    useSessionListParams();

  const [searchInput, setSearchInput] = useState(filters.search);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SessionTemplateSummaryDto | null>(null);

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

  const sessionsQuery = useSessions(filters);
  const deleteMutation = useDeleteSession();
  const copyMutation = useCopySession();

  const rows = useMemo(() => sessionsQuery.data?.items ?? [], [sessionsQuery.data]);
  const totalCount = sessionsQuery.data?.totalCount ?? 0;
  const tabCounts = sessionsQuery.data?.tabCounts;
  const counts: SessionTabCounts = {
    [SessionOwnerTab.All]: tabCounts?.all,
    [SessionOwnerTab.Mine]: tabCounts?.mine,
    [SessionOwnerTab.Public]: tabCounts?.public,
  };

  const hasActiveFilter =
    filters.search !== '' ||
    filters.bodyPart.length > 0 ||
    filters.format.length > 0 ||
    filters.level.length > 0 ||
    filters.time.length > 0;
  const isPending = sessionsQuery.isPending;
  const isError = sessionsQuery.isError;
  const isEmpty = !isPending && !isError && rows.length === 0;

  async function confirmDelete() {
    const target = pendingDelete;
    if (!target?.templateId) {
      return;
    }
    try {
      await deleteMutation.mutateAsync({ templateId: target.templateId, version: target.version ?? 0 });
    } catch (error) {
      // A stale version or a session that is no longer ours: say so, and show the list as the server has it now.
      showApiError(error, 'sessionsPage.delete.failed');
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
    } finally {
      setPendingDelete(null);
    }
  }

  async function copy(session: SessionTemplateSummaryDto) {
    if (!session.templateId) {
      return;
    }
    try {
      await copyMutation.mutateAsync(session.templateId);
      showSuccess('sessionsPage.copy.done', { name: session.name ?? '' });
    } catch (error) {
      showApiError(error, 'sessionsPage.copy.failed');
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
    }
  }

  const emptyState = (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-body text-muted-foreground">
        {hasActiveFilter ? t('sessionsPage.emptyFiltered') : t('sessionsPage.empty')}
      </p>
      {hasActiveFilter && (
        <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
          {t('sessionsPage.clearFilters')}
        </Button>
      )}
    </div>
  );

  const errorState = (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-body text-muted-foreground">{t('sessionsPage.loadError')}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => void sessionsQuery.refetch()}>
        {t('sessionsPage.retry')}
      </Button>
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-col gap-1.5">
            <PageEyebrow label={t('sidebar.trainingSection')} tone="training" />
            <h1 className="text-display font-semibold text-ink">{t('sessionsPage.title')}</h1>
          </div>
          <p className="text-body text-muted-foreground">{t('sessionsPage.subtitle')}</p>
        </div>
        <Button type="button" size="lg" className="gap-1.75 px-3.5 font-semibold" onClick={() => setDrawerOpen(true)}>
          <Plus aria-hidden="true" />
          {t('sessionsPage.newSession')}
        </Button>
      </div>

      <SessionFilterBar
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        values={{
          owner: filters.owner,
          bodyPart: filters.bodyPart,
          format: filters.format,
          level: filters.level,
          time: filters.time,
        }}
        counts={counts}
        onOwnerChange={setOwner}
        onBodyPartChange={setBodyPart}
        onFormatChange={setFormat}
        onLevelChange={setLevel}
        onTimeChange={setTime}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-panel">
        {/* The real scroller in both directions: the table keeps its minimum width and this panel scrolls sideways. */}
        <div className="flex-1 overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          {isPending && <Skeleton className="m-4 h-60 rounded-xl" />}
          {!isPending && isError && errorState}
          {isEmpty && emptyState}
          {!isPending && !isError && rows.length > 0 && (
            <SessionsTable sessions={rows} onCopy={(session) => void copy(session)} onDelete={setPendingDelete} />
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

      <NewSessionDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(templateId) => navigate(`/sessions/${templateId}`)}
      />

      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('sessionsPage.delete.title')}</DialogTitle>
            <DialogDescription>{t('sessionsPage.delete.description', { name: pendingDelete?.name ?? '' })}</DialogDescription>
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
              {t('sessionsPage.delete.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
