import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { getExercise } from '@/api/exercises';
import type { MuscleGroup } from '@/api/generated';
import { sessionBlocks, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';

type BodyParts = Record<string, MuscleGroup[]>;

/**
 * Main muscles per exercise id: `saved` from the last load or save, and the library for exercises added since. The
 * detail queries share the cache key of `useExercise`; an id still loading has no entry.
 */
export function usePlanBodyParts(weeks: WeeksDoc['weeks'], saved: BodyParts | undefined): BodyParts {
  const addedIds = useMemo(() => {
    const ids = weeks
      .flatMap((week) => week.days ?? [])
      .flatMap((day) => day.sessions ?? [])
      .flatMap((session) => sessionBlocks(session))
      .flatMap((block) => block.exercises)
      .map((exercise) => exercise.exerciseExternalId);
    return [...new Set(ids)].filter((id) => id && !saved?.[id]);
  }, [weeks, saved]);

  // A plain object, so the query cache keeps its identity while nothing in it changes and the tiles stay memoised.
  const added = useQueries({
    queries: addedIds.map((id) => ({ queryKey: ['exercises', 'detail', id], queryFn: () => getExercise(id) })),
    combine: (results): BodyParts =>
      Object.fromEntries(results.flatMap((result, index) => (result.data ? [[addedIds[index], result.data.mainMuscles ?? []]] : []))),
  });

  return useMemo(() => ({ ...added, ...saved }), [added, saved]);
}
