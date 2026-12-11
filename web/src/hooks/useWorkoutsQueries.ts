import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createWorkout,
  deleteWorkout,
  dismissWorkoutAttention,
  getWorkout,
  listWorkouts,
  replaceWorkoutTags,
  updateWorkout,
  type ListWorkoutsParams,
} from '@/api/workouts';
import {
  WorkoutOwnerTab,
  type CreateWorkoutTemplateRequest,
  type PublicSessionResolution,
  type UpdateWorkoutTemplateRequest,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useInfiniteLibraryQuery } from '@/hooks/useInfiniteLibrary';
import type { WorkoutListFilters } from '@/hooks/useWorkoutListParams';

/** The request for one library tab under the page's filters. `tagsKey` is sorted, so tag order never splits the cache. */
function listParams(filters: WorkoutListFilters, owner: WorkoutOwnerTab, pageSize: number, page: number): ListWorkoutsParams {
  return {
    owner,
    q: filters.search || undefined,
    format: [...filters.format].sort(),
    bodyPart: [...filters.bodyPart].sort(),
    equipment: [...filters.equipment].sort(),
    tagIds: [...filters.tags].sort(),
    page,
    pageSize,
  };
}

/** The workouts of the active tab, filtered and paginated per `filters`. */
export function useWorkouts(filters: WorkoutListFilters) {
  const params = listParams(filters, filters.owner, filters.pageSize, filters.page);
  return useQuery({
    queryKey: ['workouts', 'list', { ...params, tagsKey: params.tagIds.join(',') }],
    queryFn: () => listWorkouts(params),
    placeholderData: keepPreviousData,
  });
}

/** The workouts of the active tab as one growing list. `filters.page` is ignored. */
export function useInfiniteWorkouts(filters: Omit<WorkoutListFilters, 'page'>) {
  const params = listParams({ ...filters, page: 1 }, filters.owner, filters.pageSize, 1);
  return useInfiniteLibraryQuery({
    queryKey: ['workouts', 'list', 'infinite', { ...params, page: undefined, tagsKey: params.tagIds.join(',') }],
    pageSize: filters.pageSize,
    fetchPage: (page) => listWorkouts({ ...params, page }),
  });
}

export type WorkoutTabCounts = Record<WorkoutOwnerTab, number | undefined>;

/** A one-row request for one tab; only its `totalCount` is read. Disabled for the active tab, whose list has it. */
function useTabCount(filters: WorkoutListFilters, tab: WorkoutOwnerTab) {
  const params = listParams(filters, tab, 1, 1);
  return useQuery({
    queryKey: ['workouts', 'count', { ...params, tagsKey: params.tagIds.join(',') }],
    queryFn: () => listWorkouts(params),
    select: (result) => result.totalCount,
    enabled: tab !== filters.owner,
    placeholderData: keepPreviousData,
  });
}

/**
 * The count shown on each library tab: how many workouts match the current filters in that tab. The active tab's
 * count is the list's own total; the other two cost one row each.
 */
export function useWorkoutTabCounts(filters: WorkoutListFilters, activeTotal: number | undefined): WorkoutTabCounts {
  const all = useTabCount(filters, WorkoutOwnerTab.All);
  const mine = useTabCount(filters, WorkoutOwnerTab.Mine);
  const publicTab = useTabCount(filters, WorkoutOwnerTab.Public);

  const counts: WorkoutTabCounts = {
    [WorkoutOwnerTab.All]: all.data,
    [WorkoutOwnerTab.Mine]: mine.data,
    [WorkoutOwnerTab.Public]: publicTab.data,
  };
  counts[filters.owner] = activeTotal;
  return counts;
}

/** One workout in full. Disabled until there is an id. */
export function useWorkout(templateId: string | undefined) {
  return useQuery({
    queryKey: ['workouts', 'detail', templateId],
    queryFn: () => getWorkout(templateId as string),
    enabled: templateId !== undefined,
  });
}

/** Creates a workout and refetches every workout list and count. */
export function useCreateWorkout() {
  return useApiMutation((request: CreateWorkoutTemplateRequest) => createWorkout(request), {
    invalidateKeys: [['workouts']],
  });
}

/**
 * Saves a workout in full and refetches every workout list, count and detail, and the sessions a resolved private
 * switch changed. The caller maps a 409 / 400 error code.
 */
export function useUpdateWorkout() {
  return useApiMutation(
    ({ templateId, request }: { templateId: string; request: UpdateWorkoutTemplateRequest }) =>
      updateWorkout(templateId, request),
    { invalidateKeys: [['workouts'], ['sessions']] },
  );
}

/** Replaces the caller's tags on a workout; works on another trainer's public workout too. */
export function useReplaceWorkoutTags() {
  const queryClient = useQueryClient();
  return useApiMutation(
    ({ templateId, tagIds }: { templateId: string; tagIds: string[] }) => replaceWorkoutTags(templateId, tagIds),
    {
      invalidateKeys: [['workouts', 'list']],
      onSuccess: (tags, { templateId }) => {
        // The detail response carries the caller's tags, so the saved set goes straight into it.
        queryClient.setQueryData<WorkoutTemplateResponse>(['workouts', 'detail', templateId], (current) =>
          current ? { ...current, tags } : current,
        );
      },
    },
  );
}

/** Clears the attention notes of a workout and refetches the lists and the detail that carry them. */
export function useDismissWorkoutAttention() {
  return useApiMutation((templateId: string) => dismissWorkoutAttention(templateId), {
    invalidateKeys: [['workouts']],
  });
}

/**
 * Deletes a workout with its version sent as `?version=N`, plus the sessions prompt's choice when there is one. The
 * caller maps the error code and refetches on a conflict.
 */
export function useDeleteWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, version, resolution }: { templateId: string; version: number; resolution?: PublicSessionResolution }) =>
      deleteWorkout(templateId, version, resolution),
    onSuccess: (_data, { templateId }) => {
      // Skip the deleted workout's own detail: nothing observes it here, and a refetch would 404.
      queryClient.invalidateQueries({
        queryKey: ['workouts'],
        predicate: (query) => !(query.queryKey[1] === 'detail' && query.queryKey[2] === templateId),
      });
      // Sessions that linked the workout were unlinked or lost the block.
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
}
