import { useQuery } from '@tanstack/react-query';
import { ClientListFilter, ClientListTab, ClientPlanFilter } from '@/api/generated';
import { coachOverviewKeys, getCoachOverview } from '@/api/coachOverview';
import { getClients, type ClientSummary, type GetClientsParams } from '@/api/clients';
import { getDashboardSummary } from '@/api/dashboard';

/** How many client names a Needs you row lists. */
export const NAMES_SHOWN = 3;

/** The overview endpoint: overdue payments, unseen form answers, offline conflicts and the checklist. */
export function useCoachOverview() {
  return useQuery({
    queryKey: coachOverviewKeys.summary,
    queryFn: getCoachOverview,
  });
}

/**
 * Counts for the Needs you rows and the glance cards: one page of size 1 over all live links (no tab, no status).
 * Keyed under `['clients']` so every client mutation refreshes it.
 */
export function useClientOverviewCounts() {
  return useQuery({
    queryKey: ['clients', 'overview-counts'],
    queryFn: () => getClients({ page: 1, pageSize: 1, tagIds: [] }),
  });
}

/** Which list a Needs you row takes its client names from. */
export type NamesKind = 'newCheckIns' | 'missingCheckIns' | 'endingSoon' | 'outsidePlan';

const NAMES_PARAMS: Record<NamesKind, Pick<GetClientsParams, 'filter' | 'plan' | 'tab'>> = {
  newCheckIns: { filter: ClientListFilter.NewCheckIns },
  missingCheckIns: { filter: ClientListFilter.MissingCheckIns },
  endingSoon: { plan: ClientPlanFilter.EndingSoon },
  outsidePlan: { tab: ClientListTab.OutsidePlan },
};

/** The first few clients of one Needs you row; only sent once the row's count is above zero. */
export function useNeedsYouNames(kind: NamesKind, enabled: boolean) {
  return useQuery<ClientSummary[]>({
    queryKey: ['clients', 'overview-names', kind],
    queryFn: async () => {
      const result = await getClients({ page: 1, pageSize: NAMES_SHOWN, tagIds: [], ...NAMES_PARAMS[kind] });
      return result.clients;
    },
    enabled,
  });
}

/** Per-client dashboard figures behind the Client activity card. Its own query: never blocks another block. */
export function useDashboardSummary() {
  return useQuery({
    queryKey: coachOverviewKeys.dashboard,
    queryFn: getDashboardSummary,
  });
}
