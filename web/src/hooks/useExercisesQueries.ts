import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createExercise,
  deleteExercise,
  generateUploadUrl,
  getExercise,
  replaceExerciseTags,
  saveWorkoutExerciseCopy,
  searchExercises,
  updateExercise,
} from '@/api/exercises';
import { FoodSortDirection } from '@/api/food-types';
import {
  ExerciseSortDirection,
  ExerciseSortField as ApiSortField,
  type CreateExerciseRequest,
  type PublicWorkoutResolution,
  type UpdateExerciseRequest,
} from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useInfiniteLibraryQuery } from '@/hooks/useInfiniteLibrary';
import type { ExerciseListFilters, ExerciseSortField } from '@/hooks/useExerciseListParams';

const SORT_FIELD: Record<ExerciseSortField, ApiSortField> = {
  name: ApiSortField.Name,
  equipment: ApiSortField.Equipment,
  category: ApiSortField.Category,
  library: ApiSortField.Library,
};

/**
 * The exercises list, filtered and paginated per `filters`. `tagsKey` is a sorted primitive, so picking the same
 * tags in a different order hits one cache entry. The sort is part of the key: the server sorts before paging.
 */
export function useExercises(filters: ExerciseListFilters) {
  const tagsKey = [...filters.tags].sort().join(',');
  // Sorted copies, so picking the same values in a different order hits one cache entry.
  const bodyPart = [...filters.bodyPart].sort();
  const equipment = [...filters.equipment].sort();
  const category = [...filters.category].sort();
  const owner = [...filters.owner].sort();

  return useQuery({
    queryKey: [
      'exercises',
      'list',
      {
        search: filters.search,
        bodyPart,
        equipment,
        category,
        owner,
        tagsKey,
        sortBy: filters.sortBy,
        sortDir: filters.sortDir,
        page: filters.page,
        pageSize: filters.pageSize,
      },
    ],
    queryFn: () =>
      searchExercises({
        q: filters.search || undefined,
        bodyPart,
        equipment,
        category,
        owner,
        tagIds: filters.tags,
        sortBy: SORT_FIELD[filters.sortBy],
        sortDirection:
          filters.sortDir === FoodSortDirection.Descending
            ? ExerciseSortDirection.Descending
            : ExerciseSortDirection.Ascending,
        page: filters.page,
        pageSize: filters.pageSize,
      }),
    placeholderData: keepPreviousData,
  });
}

/** The exercises list as one growing list: each page is fetched when the caller asks for more. `filters.page` is ignored. */
export function useInfiniteExercises(filters: Omit<ExerciseListFilters, 'page'>) {
  const tagsKey = [...filters.tags].sort().join(',');
  const bodyPart = [...filters.bodyPart].sort();
  const equipment = [...filters.equipment].sort();
  const category = [...filters.category].sort();
  const owner = [...filters.owner].sort();

  return useInfiniteLibraryQuery({
    queryKey: [
      'exercises',
      'list',
      'infinite',
      { search: filters.search, bodyPart, equipment, category, owner, tagsKey, sortBy: filters.sortBy, sortDir: filters.sortDir, pageSize: filters.pageSize },
    ],
    pageSize: filters.pageSize,
    fetchPage: (page) =>
      searchExercises({
        q: filters.search || undefined,
        bodyPart,
        equipment,
        category,
        owner,
        tagIds: filters.tags,
        sortBy: SORT_FIELD[filters.sortBy],
        sortDirection:
          filters.sortDir === FoodSortDirection.Descending ? ExerciseSortDirection.Descending : ExerciseSortDirection.Ascending,
        page,
        pageSize: filters.pageSize,
      }),
  });
}

/** One exercise in full (video, steps, version). Disabled until there is an id, so a new exercise sends nothing. */
export function useExercise(exerciseId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['exercises', 'detail', exerciseId],
    queryFn: () => getExercise(exerciseId as string),
    enabled: enabled && exerciseId !== null,
  });
}

// Every exercise mutation refetches the list and the detail: both live under the `exercises` key.
const INVALIDATE_EXERCISES = [['exercises']];

export function useCreateExercise() {
  return useApiMutation((request: CreateExerciseRequest) => createExercise(request), {
    invalidateKeys: INVALIDATE_EXERCISES,
  });
}

/** Replaces the caller's tags on one exercise. The list shows tags, so it is refetched. */
export function useReplaceExerciseTags() {
  return useApiMutation(
    ({ exerciseId, tagIds }: { exerciseId: string; tagIds: string[] }) => replaceExerciseTags(exerciseId, tagIds),
    { invalidateKeys: INVALIDATE_EXERCISES },
  );
}

/** Also refetches workouts and sessions: a resolved private switch makes them Private or drops rows from them. */
export function useUpdateExercise() {
  return useApiMutation(
    ({ exerciseId, request }: { exerciseId: string; request: UpdateExerciseRequest }) =>
      updateExercise(exerciseId, request),
    { invalidateKeys: [...INVALIDATE_EXERCISES, ['workouts'], ['sessions']] },
  );
}

/** Saves a workout's exercise copy as an own exercise; the workouts holding the copy are relinked, so both lists refetch. */
export function useSaveWorkoutExerciseCopy() {
  return useApiMutation((copyId: string) => saveWorkoutExerciseCopy(copyId), {
    invalidateKeys: [...INVALIDATE_EXERCISES, ['workouts'], ['sessions']],
  });
}

export function useDeleteExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      exerciseId,
      version,
      resolution,
    }: {
      exerciseId: string;
      version: number;
      resolution?: PublicWorkoutResolution;
    }) => deleteExercise(exerciseId, version, resolution),
    onSuccess: (_data, { exerciseId }) => {
      // Skip the deleted exercise's own detail: the drawer still observes it, and a refetch would 404.
      queryClient.invalidateQueries({
        queryKey: ['exercises'],
        predicate: (query) => !(query.queryKey[1] === 'detail' && query.queryKey[2] === exerciseId),
      });
      // Workouts and sessions that held the exercise were relinked or changed, so their lists and attention highlights refetch.
      queryClient.invalidateQueries({ queryKey: ['workouts'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
}

/** Mints an upload URL; nothing is saved, so nothing is invalidated. */
export function useGenerateExerciseUploadUrl() {
  return useApiMutation(({ exerciseId, contentType }: { exerciseId: string; contentType: string }) =>
    generateUploadUrl(exerciseId, contentType),
  );
}
