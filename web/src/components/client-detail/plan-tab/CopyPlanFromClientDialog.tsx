import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { ArrowLeft, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getClients, type ClientSummary } from '@/api/clients';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

interface Props<TData, TPlan> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The client the copy is made for (ClientProfile.PublicId); never offered as a source. */
  clientId: string;
  /** Translation key of the dialog's copy block. */
  copyKey: string;
  plansQueryKey: (sourceClientId: string) => QueryKey;
  loadPlans: (sourceClientId: string) => Promise<TData>;
  selectPlans: (data: TData) => TPlan[];
  /** One keyed list item per plan; `close` shuts the dialog once the copy is made. */
  renderPlan: (plan: TPlan, close: () => void) => ReactNode;
  planListClassName: string;
  /** A copy is running: the dialog cannot be closed or go back. */
  isCopying: boolean;
}

const CLIENT_PAGE_SIZE = 20;

function fullName(client: ClientSummary): string {
  return [client.firstName, client.lastName].filter(Boolean).join(' ') || client.email || '';
}

/** Picks another of the coach's clients, then one of their plans to copy to this client. */
export default function CopyPlanFromClientDialog<TData, TPlan>({
  open,
  onOpenChange,
  clientId,
  copyKey,
  plansQueryKey,
  loadPlans,
  selectPlans,
  renderPlan,
  planListClassName,
  isCopying,
}: Props<TData, TPlan>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<ClientSummary | undefined>();
  const debounced = useDebouncedValue(search.trim());

  const clientsQuery = useQuery({
    queryKey: ['clients', 'copy-source', debounced],
    queryFn: () =>
      getClients({ page: 1, pageSize: CLIENT_PAGE_SIZE, tagIds: [], search: debounced || undefined }),
    enabled: open && !source,
  });
  const sourceId = source?.publicId;
  const plansQuery = useQuery({
    queryKey: plansQueryKey(sourceId ?? ''),
    queryFn: () => loadPlans(sourceId ?? ''),
    enabled: open && Boolean(sourceId),
  });

  const clients = (clientsQuery.data?.clients ?? []).filter((c) => c.publicId && c.publicId !== clientId);
  const plans = plansQuery.data === undefined ? [] : selectPlans(plansQuery.data);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setSearch('');
      setSource(undefined);
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isCopying && handleOpenChange(next)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(`${copyKey}.title`)}</DialogTitle>
          <DialogDescription>
            {source
              ? t(`${copyKey}.plansDescription`, { name: fullName(source), firstName: source.firstName ?? fullName(source) })
              : t(`${copyKey}.description`)}
          </DialogDescription>
        </DialogHeader>

        {!source && (
          <>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t(`${copyKey}.search`)}
                aria-label={t(`${copyKey}.search`)}
                className="h-10 pl-10"
              />
            </div>
            <div className="flex max-h-96 min-h-40 flex-col gap-2 overflow-y-auto">
              {clientsQuery.isPending ? (
                <>
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-14 w-full rounded-xl" />
                </>
              ) : clientsQuery.isError ? (
                <div className="flex flex-col items-start gap-3">
                  <p className="text-body text-muted-foreground">{t(`${copyKey}.clientsError`)}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => void clientsQuery.refetch()}>
                    {t('clients.retry')}
                  </Button>
                </div>
              ) : clients.length === 0 ? (
                <p className="m-auto text-body text-muted-foreground">{t(`${copyKey}.noClients`)}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {clients.map((client) => (
                    <li key={client.publicId}>
                      <button
                        type="button"
                        onClick={() => setSource(client)}
                        className="flex w-full cursor-pointer flex-col gap-0.5 rounded-xl border border-line bg-card px-4 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <span className="truncate text-copy font-semibold text-ink">{fullName(client)}</span>
                        {client.email && <span className="truncate text-meta text-muted-foreground">{client.email}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {source && (
          <>
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5"
                disabled={isCopying}
                onClick={() => setSource(undefined)}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                {t(`${copyKey}.changeClient`)}
              </Button>
            </div>
            <div className="flex max-h-96 min-h-40 flex-col gap-2 overflow-y-auto">
              {plansQuery.isPending ? (
                <>
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-14 w-full rounded-xl" />
                </>
              ) : plansQuery.isError ? (
                <div className="flex flex-col items-start gap-3">
                  <p className="text-body text-muted-foreground">{t(`${copyKey}.plansError`)}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => void plansQuery.refetch()}>
                    {t('clients.retry')}
                  </Button>
                </div>
              ) : plans.length === 0 ? (
                <p className="m-auto text-body text-muted-foreground">{t(`${copyKey}.noPlans`)}</p>
              ) : (
                <ul className={planListClassName}>
                  {plans.map((plan) => renderPlan(plan, () => handleOpenChange(false)))}
                </ul>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
