import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { apiClient } from '@/api/client';
import { clientTrainingBackPath } from '@/components/training/plan-editor/clientPlanDoc';
import ClientTrainingPlanEditor from '@/components/training/plan-editor/ClientTrainingPlanEditor';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientTrainingRealtime } from '@/hooks/useClientTrainingRealtime';
import { getErrorStatus, showError } from '@/lib/api-errors';

function NotFound({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col gap-4 p-6">
      <Button asChild variant="ghost" size="sm" className="w-fit gap-1.5 px-0 font-semibold text-ink">
        <Link to={clientTrainingBackPath(clientId)}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('clientTrainingEditor.back')}
        </Link>
      </Button>
      <div className="flex flex-col items-start gap-1">
        <p className="text-copy font-bold text-ink">{t('clientPlanEditor.notFound.title')}</p>
        <p className="text-body text-muted-foreground">{t('clientPlanEditor.notFound.body')}</p>
      </div>
    </div>
  );
}

/** The client training plan editor page: loads the plan and the client, and hosts the shared editor. */
export default function ClientTrainingPlanEditorPage() {
  const { t } = useTranslation();
  const { clientId = '', planId = '' } = useParams<{ clientId: string; planId: string }>();
  const [reloadCount, setReloadCount] = useState(0);

  useClientTrainingRealtime(planId);

  const planQuery = useQuery({
    queryKey: ['training-plan-editor', planId],
    queryFn: () => apiClient.getTrainingPlanEndpoint(planId),
    enabled: Boolean(planId),
    // The editor captures its copy once, so it must start from the server's current version.
    refetchOnMount: 'always',
    retry: (failureCount, error) => {
      const status = getErrorStatus(error);
      return status !== 403 && status !== 404 && failureCount < 1;
    },
  });
  const dashboardQuery = useQuery({
    queryKey: ['client-dashboard', clientId],
    queryFn: () => apiClient.getClientDashboardEndpoint(clientId),
    enabled: Boolean(clientId),
  });

  // Whether one fetch has succeeded since this page opened; after that a failed one keeps the editor and its edits.
  const [loadedPlanId, setLoadedPlanId] = useState<string>();
  if (planQuery.isFetchedAfterMount && planQuery.isSuccess && loadedPlanId !== planId) {
    setLoadedPlanId(planId);
  }
  const loaded = loadedPlanId === planId;

  const lostStatus = loaded && planQuery.isError ? getErrorStatus(planQuery.error) : null;
  const lost = lostStatus === 403 || lostStatus === 404;
  useEffect(() => {
    if (lost) {
      showError('clientTrainingEditor.errors.planGone');
    }
  }, [lost]);

  if (planQuery.isError && !loaded) {
    const status = getErrorStatus(planQuery.error);
    if (status === 404 || status === 403) {
      return <NotFound clientId={clientId} />;
    }
    return (
      <div className="flex h-full flex-col items-start gap-3 p-6">
        <p className="text-body text-muted-foreground">{t('common.loadError')}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void planQuery.refetch()}>
          {t('clients.retry')}
        </Button>
      </div>
    );
  }

  // A cached copy shows at once but may be stale; wait for the fetch made on mount.
  if (!loaded || !planQuery.data || dashboardQuery.isPending) {
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-full w-full rounded-2xl" />
      </div>
    );
  }

  const plan = planQuery.data;
  if (plan.clientId !== clientId) {
    return <NotFound clientId={clientId} />;
  }
  const dashboard = dashboardQuery.data;

  return (
    <ClientTrainingPlanEditor
      key={`${planId}:${reloadCount}`}
      plan={plan}
      clientId={clientId}
      firstName={dashboard?.firstName}
      lastName={dashboard?.lastName}
      onboarding={dashboard?.onboarding}
      isOutsidePlan={dashboard?.isOutsidePlan === true}
      onReload={() => {
        // A failed reload must not throw the edits away.
        void planQuery.refetch().then((result) => {
          if (result.isError) {
            showError('clientTrainingEditor.errors.reloadFailed');
          } else {
            setReloadCount((count) => count + 1);
          }
        });
      }}
    />
  );
}
