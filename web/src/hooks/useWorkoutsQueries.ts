import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createWorkout,
  deleteWorkout,
  getWorkout,
  listWorkouts,
  replaceWorkoutTags,
  updateWorkout,
  type ListWorkoutsParams,
} from '@/api/workouts';
import { WorkoutOwnerTab, type CreateWorkoutTemplateRequest, type UpdateWorkoutTemplateRequest } from '@/api/generated';

/** The most rows one list request returns (the backend's cap), for looking one workout up by name. */
const LIST_LOOKUP_PAGE_SIZE = 200;
import { useApiMutation } from '@/hooks/useApiMutation';
import type { WorkoutListFilters } from '@/hooks/useWorkoutListParams';

/** The request for one library tab under the page's filters. `tagsKey` is sorted, so tag order never splits the cache. */
function listParams(filters: WorkoutListFilters, owner: WorkoutOwnerTab, pageSize: number, page: number): ListWorkoutsParams {
  return {
    owner,
    q: filters.search || undefined,
    format: filters.format ?? undefined,
    bodyPart: filters.bodyPart ?? undefined,
    equipment: filters.equipment ?? undefined,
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

/** Saves a workout in full and refetches every workout list, count and detail. The caller maps a 409 / 400 error code. */
export function useUpdateWorkout() {
  return useApiMutation(
    ({ templateId, request }: { templateId: string; request: UpdateWorkoutTemplateRequest }) =>
      updateWorkout(templateId, request),
    { invalidateKeys: [['workouts']] },
  );
}

/**
 * The caller's own tags on one workout. The detail response carries no tags, so they are read from the list row of
 * this workout (found by its name, then matched on id). `undefined` data means the row was not found.
 */
export function useWorkoutTags(templateId: string, name: string) {
  return useQuery({
    queryKey: ['workouts', 'tags', templateId],
    queryFn: async () => {
      const result = await listWorkouts({
        owner: WorkoutOwnerTab.All,
        q: name || undefined,
        tagIds: [],
        page: 1,
        pageSize: LIST_LOOKUP_PAGE_SIZE,
      });
      return result.items.find((item) => item.templateId === templateId)?.tags ?? null;
    },
  });
}

/** Replaces the caller's tags on a workout; works on another trainer's public workout too. */
export function useReplaceWorkoutTags() {
  const queryClient = useQueryClient();
  return useApiMutation(
    ({ templateId, tagIds }: { templateId: string; tagIds: string[] }) => replaceWorkoutTags(templateId, tagIds),
    {
      invalidateKeys: [['workouts', 'list']],
      onSuccess: (tags, { templateId }) => {
        queryClient.setQueryData(['workouts', 'tags', templateId], tags);
      },
    },
  );
}

/** Deletes a workout with its version sent as `?version=N`. The caller maps the error code and refetches on a conflict. */
export function useDeleteWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, version }: { templateId: string; version: number }) => deleteWorkout(templateId, version),
    onSuccess: (_data, { templateId }) => {
      // Skip the deleted workout's own detail: nothing observes it here, and a refetch would 404.
      queryClient.invalidateQueries({
        queryKey: ['workouts'],
        predicate: (query) => !(query.queryKey[1] === 'detail' && query.queryKey[2] === templateId),
      });
    },
  });
}
