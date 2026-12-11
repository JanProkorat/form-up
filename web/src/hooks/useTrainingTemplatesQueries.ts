import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSession } from '@/api/sessions';
import { getWorkout } from '@/api/workouts';
import {
  copyTrainingTemplate,
  createTrainingTemplate,
  deleteTrainingTemplate,
  getTrainingTemplate,
  listTrainingTemplates,
  updateTrainingTemplate,
  type ListTrainingTemplatesParams,
} from '@/api/training-plan-templates';
import {
  TrainingTemplateUsage,
  type CreateTrainingPlanTemplateRequest,
  type SessionTemplateDetailResponse,
  type TrainingPlanTemplateDetailDto,
  type UpdateTrainingPlanTemplateRequest,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useInfiniteLibraryQuery } from '@/hooks/useInfiniteLibrary';
import { TRAINING_TEMPLATE_LENGTH_RANGE, type TrainingTemplateListFilters } from '@/hooks/useTrainingTemplateListParams';

function listParams(filters: TrainingTemplateListFilters): ListTrainingTemplatesParams {
  return {
    search: filters.search || undefined,
    goal: [...filters.goal].sort(),
    length: filters.length.map((length) => TRAINING_TEMPLATE_LENGTH_RANGE[length]).sort(),
    daysPerWeek: [...filters.daysPerWeek].sort((a, b) => a - b),
    usage: filters.inUse.map((value) => (value === 'yes' ? TrainingTemplateUsage.InUse : TrainingTemplateUsage.NotInUse)).sort(),
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

/** The training templates the caller can read, filtered and paginated per `filters`. */
export function useTrainingTemplates(filters: TrainingTemplateListFilters) {
  const params = listParams(filters);
  return useQuery({
    queryKey: ['training-templates', 'list', params],
    queryFn: () => listTrainingTemplates(params),
    placeholderData: keepPreviousData,
  });
}

/** The training templates as one growing list. `filters.page` is ignored. */
export function useInfiniteTrainingTemplates(filters: Omit<TrainingTemplateListFilters, 'page'>) {
  const params = listParams({ ...filters, page: 1 });
  return useInfiniteLibraryQuery({
    queryKey: ['training-templates', 'list', 'infinite', { ...params, page: undefined }],
    pageSize: filters.pageSize,
    fetchPage: (page) => listTrainingTemplates({ ...params, page }),
  });
}

/** One training template in full. Disabled until there is an id. */
export function useTrainingTemplate(templateId: string | undefined) {
  return useQuery({
    queryKey: ['training-templates', 'detail', templateId],
    queryFn: () => getTrainingTemplate(templateId as string),
    enabled: templateId !== undefined,
  });
}

/**
 * Saves a training template in full and refetches the template lists. The detail is not refetched: the editor keeps
 * its own copy and takes the server's answer from the mutation result.
 */
export function useUpdateTrainingTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, request }: { templateId: string; request: UpdateTrainingPlanTemplateRequest }) =>
      updateTrainingTemplate(templateId, request),
    onSuccess: (saved, { templateId }) => {
      queryClient.setQueryData(['training-templates', 'detail', templateId], saved);
      void queryClient.invalidateQueries({ queryKey: ['training-templates', 'list'] });
    },
  });
}

/** Loads one library session in full, for copying onto a day. Always fresh: a placed session is a snapshot. */
export function useLibrarySessionLoader(): (templateId: string) => Promise<SessionTemplateDetailResponse> {
  const queryClient = useQueryClient();
  return (templateId) =>
    queryClient.fetchQuery({ queryKey: ['sessions', 'detail', templateId], queryFn: () => getSession(templateId), staleTime: 0 });
}

/** Loads one training template in full, for copying its weeks into the one being edited. Always fresh. */
export function useLibraryTemplateDetailLoader(): (templateId: string) => Promise<TrainingPlanTemplateDetailDto> {
  const queryClient = useQueryClient();
  return (templateId) =>
    queryClient.fetchQuery({ queryKey: ['training-templates', 'detail', templateId], queryFn: () => getTrainingTemplate(templateId), staleTime: 0 });
}

/** Loads one library workout in full, for dropping onto a day or a session. Always fresh. */
export function useLibraryWorkoutDetailLoader(): (workoutId: string) => Promise<WorkoutTemplateResponse> {
  const queryClient = useQueryClient();
  return (workoutId) =>
    queryClient.fetchQuery({ queryKey: ['workouts', 'detail', workoutId], queryFn: () => getWorkout(workoutId), staleTime: 0 });
}

/** Creates a training template and refetches every template list. */
export function useCreateTrainingTemplate() {
  return useApiMutation((request: CreateTrainingPlanTemplateRequest) => createTrainingTemplate(request), {
    invalidateKeys: [['training-templates']],
  });
}

/** Copies a training template into the caller's library and refetches every template list. */
export function useCopyTrainingTemplate() {
  return useApiMutation((templateId: string) => copyTrainingTemplate(templateId), {
    invalidateKeys: [['training-templates']],
  });
}

/** Deletes a training template and refetches every template list. */
export function useDeleteTrainingTemplate() {
  return useApiMutation((templateId: string) => deleteTrainingTemplate(templateId), {
    invalidateKeys: [['training-templates']],
  });
}
