import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { searchExercises } from '@/api/exercises';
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
