import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  createExercise,
  deleteExercise,
  generateUploadUrl,
  getExercise,
  searchExercises,
  updateExercise,
} from '@/api/exercises';
import type { CreateExerciseRequest, UpdateExerciseRequest } from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import type { ExerciseListFilters } from '@/hooks/useExerciseListParams';

/**
 * The exercises list, filtered and paginated per `filters`. `tagsKey` is a sorted primitive, so picking the same
 * tags in a different order hits one cache entry. Sorting is client-side and not part of the key.
 */
export function useExercises(filters: ExerciseListFilters) {
  const tagsKey = [...filters.tags].sort().join(',');

  return useQuery({
    queryKey: [
      'exercises',
      'list',
      {
        search: filters.search,
        bodyPart: filters.bodyPart,
        equipment: filters.equipment,
        category: filters.category,
        owner: filters.owner,
        tagsKey,
        page: filters.page,
        pageSize: filters.pageSize,
      },
    ],
    queryFn: () =>
      searchExercises({
        q: filters.search || undefined,
        bodyPart: filters.bodyPart ?? undefined,
        equipment: filters.equipment ?? undefined,
        category: filters.category ?? undefined,
        owner: filters.owner ?? undefined,
        tagIds: filters.tags,
        page: filters.page,
        pageSize: filters.pageSize,
      }),
    placeholderData: keepPreviousData,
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

export function useUpdateExercise() {
  return useApiMutation(
    ({ exerciseId, request }: { exerciseId: string; request: UpdateExerciseRequest }) =>
      updateExercise(exerciseId, request),
    { invalidateKeys: INVALIDATE_EXERCISES },
  );
}

export function useDeleteExercise() {
  return useApiMutation(
    ({ exerciseId, version }: { exerciseId: string; version: number }) => deleteExercise(exerciseId, version),
    { invalidateKeys: INVALIDATE_EXERCISES },
  );
}

/** Mints an upload URL; nothing is saved, so nothing is invalidated. */
export function useGenerateExerciseUploadUrl() {
  return useApiMutation(({ exerciseId, contentType }: { exerciseId: string; contentType: string }) =>
    generateUploadUrl(exerciseId, contentType),
  );
}
