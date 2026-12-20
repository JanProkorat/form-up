import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { MuscleGroup, SessionExerciseCopyDto } from '@/api/generated';
import { getExercise } from '@/api/exercises';
import {
  draftExerciseIds,
  sessionBodyParts,
  type MuscleSet,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';

/**
 * Each exercise id's muscles: from the exercise copies the session keeps and, for every other row, from the library
 * exercise. The detail queries share the cache key of `useExercise`; an id still loading has no entry.
 */
export function useExerciseMuscles(draft: SessionDraft, copies: readonly SessionExerciseCopyDto[]): ReadonlyMap<string, MuscleSet> {
  const copyMuscles = useMemo(() => {
    const map = new Map<string, MuscleSet>();
    for (const copy of copies) {
      if (copy.copyId) {
        map.set(copy.copyId, { main: copy.mainMuscles ?? [], also: copy.alsoWorkedMuscles ?? [] });
      }
    }
    return map;
  }, [copies]);

  const libraryIds = draftExerciseIds(draft).filter((id) => !copyMuscles.has(id));
  const known = useQueries({
    queries: libraryIds.map((id) => ({
      queryKey: ['exercises', 'detail', id],
      queryFn: () => getExercise(id),
    })),
    combine: (results) => {
      const map = new Map<string, MuscleSet>();
      results.forEach((result, index) => {
        if (result.data) {
          map.set(libraryIds[index], { main: result.data.mainMuscles ?? [], also: result.data.alsoWorkedMuscles ?? [] });
        }
      });
      return map;
    },
  });

  return useMemo(() => new Map([...copyMuscles, ...known]), [copyMuscles, known]);
}

/** The body parts of the draft: the distinct union of its rows' muscles, main muscles first. */
export function useSessionBodyParts(
  draft: SessionDraft,
  copies: readonly SessionExerciseCopyDto[],
): { main: MuscleGroup[]; also: MuscleGroup[] } {
  const muscles = useExerciseMuscles(draft, copies);
  return useMemo(() => sessionBodyParts(draft, muscles), [draft, muscles]);
}
