/**
 * Training-tags API module (coach-owned tags for exercises). List only for now; create, rename, delete and
 * per-exercise assignment live in the generated client and are wired in with the exercise drawer.
 */
import { apiClient } from '@/api/client';
import type { TrainingTagDto } from '@/api/generated';

/** The caller's training tags, ordered by name. Trainer role only. */
export async function getTrainingTags(): Promise<TrainingTagDto[]> {
  const response = await apiClient.getTrainingTagsEndpoint();
  return response.tags ?? [];
}
