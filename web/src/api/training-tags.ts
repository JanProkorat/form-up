/**
 * Training-tags API module (coach-owned tags for exercises): list, create, and replace the caller's tag set on one
 * exercise. Rename and delete live in the generated client and are wired in with the tags management screen.
 */
import { apiClient } from '@/api/client';
import type { TrainingTagDto } from '@/api/generated';

/** The caller's training tags, ordered by name. Trainer role only. */
export async function getTrainingTags(): Promise<TrainingTagDto[]> {
  const response = await apiClient.getTrainingTagsEndpoint();
  return response.tags ?? [];
}

/** Create a tag. Answers 409 TRAINING_TAG_NAME_ALREADY_EXISTS when the caller already has one with that name. */
export async function createTrainingTag(name: string): Promise<TrainingTagDto> {
  return apiClient.createTrainingTagEndpoint({ name });
}

/** Replace the caller's whole tag set on an exercise (at most 20); an empty list clears it. */
export async function replaceExerciseTags(exerciseId: string, tagIds: string[]): Promise<TrainingTagDto[]> {
  const response = await apiClient.replaceExerciseTrainingTagsEndpoint(exerciseId, { tagIds });
  return response.tags ?? [];
}
