import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  copySession,
  createSession,
  deleteSession,
  getSession,
  listSessions,
  type ListSessionsParams,
} from '@/api/sessions';
import type { CreateSessionTemplateRequest } from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import { SESSION_TIME_BOUNDS, type SessionListFilters } from '@/hooks/useSessionListParams';

function listParams(filters: SessionListFilters): ListSessionsParams {
  const bounds = filters.time ? SESSION_TIME_BOUNDS[filters.time] : {};
  return {
    owner: filters.owner,
    search: filters.search || undefined,
    difficulty: filters.level ?? undefined,
    bodyPart: filters.bodyPart ?? undefined,
    format: filters.format ?? undefined,
    minMinutes: bounds.minMinutes,
    maxMinutes: bounds.maxMinutes,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

/** The sessions of the active tab, filtered and paginated per `filters`. The result carries every tab's count. */
export function useSessions(filters: SessionListFilters) {
  const params = listParams(filters);
  return useQuery({
    queryKey: ['sessions', 'list', params],
    queryFn: () => listSessions(params),
    placeholderData: keepPreviousData,
  });
}

/** One session in full. Disabled until there is an id. */
export function useSession(templateId: string | undefined) {
  return useQuery({
    queryKey: ['sessions', 'detail', templateId],
    queryFn: () => getSession(templateId as string),
    enabled: templateId !== undefined,
  });
}

/** Creates a session and refetches every session list. */
export function useCreateSession() {
  return useApiMutation((request: CreateSessionTemplateRequest) => createSession(request), {
    invalidateKeys: [['sessions']],
  });
}

/** Copies a session into the caller's library and refetches every session list. */
export function useCopySession() {
  return useApiMutation((templateId: string) => copySession(templateId), {
    invalidateKeys: [['sessions']],
  });
}

/** Deletes a session with its version sent as `?version=N`. The caller maps the error code and refetches on a conflict. */
export function useDeleteSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, version }: { templateId: string; version: number }) => deleteSession(templateId, version),
    onSuccess: (_data, { templateId }) => {
      // Skip the deleted session's own detail: nothing observes it here, and a refetch would 404.
      queryClient.invalidateQueries({
        queryKey: ['sessions'],
        predicate: (query) => !(query.queryKey[1] === 'detail' && query.queryKey[2] === templateId),
      });
    },
  });
}
