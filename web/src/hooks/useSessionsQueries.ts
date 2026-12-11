import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  copySession,
  createSession,
  deleteSession,
  dismissSessionAttention,
  getSession,
  listSessions,
  updateSession,
  type ListSessionsParams,
} from '@/api/sessions';
import { getWorkout } from '@/api/workouts';
import type { CreateSessionTemplateRequest, UpdateSessionTemplateRequest, WorkoutTemplateResponse } from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useInfiniteLibraryQuery } from '@/hooks/useInfiniteLibrary';
import { SESSION_TIME_DURATION, type SessionListFilters } from '@/hooks/useSessionListParams';

function listParams(filters: SessionListFilters): ListSessionsParams {
  return {
    owner: filters.owner,
    search: filters.search || undefined,
    difficulty: [...filters.level].sort(),
    bodyPart: [...filters.bodyPart].sort(),
    format: [...filters.format].sort(),
    duration: filters.time.map((time) => SESSION_TIME_DURATION[time]).sort(),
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

/** The sessions of the active tab as one growing list. `filters.page` is ignored. */
export function useInfiniteSessions(filters: Omit<SessionListFilters, 'page'>) {
  const params = listParams({ ...filters, page: 1 });
  return useInfiniteLibraryQuery({
    queryKey: ['sessions', 'list', 'infinite', { ...params, page: undefined }],
    pageSize: filters.pageSize,
    fetchPage: (page) => listSessions({ ...params, page }),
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

/** Saves a session in full and refetches its detail and the session lists. */
export function useUpdateSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, request }: { templateId: string; request: UpdateSessionTemplateRequest }) =>
      updateSession(templateId, request),
    onSuccess: (_data, { templateId }) => {
      void queryClient.invalidateQueries({ queryKey: ['sessions', 'detail', templateId] });
      void queryClient.invalidateQueries({ queryKey: ['sessions', 'list'] });
    },
  });
}

/** Loads one library workout in full, for copying into a session block. Always fresh: a block is a snapshot. */
export function useLibraryWorkoutLoader(): (workoutId: string) => Promise<WorkoutTemplateResponse> {
  const queryClient = useQueryClient();
  return (workoutId) =>
    queryClient.fetchQuery({ queryKey: ['workouts', 'detail', workoutId], queryFn: () => getWorkout(workoutId), staleTime: 0 });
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

/** Clears the attention notes of a session and refetches the lists and the detail that carry them. */
export function useDismissSessionAttention() {
  return useApiMutation((templateId: string) => dismissSessionAttention(templateId), {
    invalidateKeys: [['sessions']],
  });
}
