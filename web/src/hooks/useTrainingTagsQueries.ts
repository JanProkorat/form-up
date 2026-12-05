import { useQuery } from '@tanstack/react-query';
import { createTrainingTag, getTrainingTags, replaceExerciseTags } from '@/api/training-tags';
import { useApiMutation } from '@/hooks/useApiMutation';

/**
 * The caller's training tags. The endpoint answers 403 to anyone but a Trainer, so pass `enabled: false` for
 * other roles and the request is never sent.
 */
export function useTrainingTags(enabled = true) {
  return useQuery({
    queryKey: ['trainingTags'],
    queryFn: getTrainingTags,
    enabled,
  });
}

/** Creates a tag; the caller handles the 409 so it can highlight the field. */
export function useCreateTrainingTag() {
  return useApiMutation(createTrainingTag, { invalidateKeys: [['trainingTags']] });
}

/** Replaces the caller's tags on one exercise. The list shows tags, so it is refetched. */
export function useReplaceExerciseTags() {
  return useApiMutation(
    ({ exerciseId, tagIds }: { exerciseId: string; tagIds: string[] }) => replaceExerciseTags(exerciseId, tagIds),
    { invalidateKeys: [['exercises']] },
  );
}
