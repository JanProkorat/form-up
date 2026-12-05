import { useQuery } from '@tanstack/react-query';
import { getTrainingTags } from '@/api/training-tags';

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
