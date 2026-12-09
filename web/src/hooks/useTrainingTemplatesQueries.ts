import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  copyTrainingTemplate,
  createTrainingTemplate,
  deleteTrainingTemplate,
  listTrainingTemplates,
  type ListTrainingTemplatesParams,
} from '@/api/training-plan-templates';
import type { CreateTrainingPlanTemplateRequest } from '@/api/generated';
import { useApiMutation } from '@/hooks/useApiMutation';
import { TRAINING_TEMPLATE_LENGTH_BOUNDS, type TrainingTemplateListFilters } from '@/hooks/useTrainingTemplateListParams';

function listParams(filters: TrainingTemplateListFilters): ListTrainingTemplatesParams {
  const bounds = filters.length ? TRAINING_TEMPLATE_LENGTH_BOUNDS[filters.length] : {};
  return {
    search: filters.search || undefined,
    goal: filters.goal ?? undefined,
    minWeeks: bounds.minWeeks,
    maxWeeks: bounds.maxWeeks,
    daysPerWeek: filters.daysPerWeek ?? undefined,
    inUse: filters.inUse ?? undefined,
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
