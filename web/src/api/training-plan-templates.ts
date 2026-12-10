/**
 * Training plan templates API module. Search, get and delete use the NSwag client; create and copy go through
 * `api.post` because the server answers them 201 and the generated client only accepts 200/204 for these two.
 */
import { apiClient } from '@/api/client';
import type {
  CreateTrainingPlanTemplateRequest,
  ExerciseDifficulty,
  TrainingTemplateGoal,
  TrainingTemplateLengthRange,
  TrainingTemplateUsage,
  TrainingPlanTemplateDetailDto,
  TrainingPlanTemplateSummaryDto,
  UpdateTrainingPlanTemplateRequest,
} from '@/api/generated';
import api from '@/lib/api';

export interface ListTrainingTemplatesParams {
  search?: string;
  goal?: TrainingTemplateGoal;
  difficulty?: ExerciseDifficulty;
  length?: TrainingTemplateLengthRange;
  daysPerWeek?: number;
  usage?: TrainingTemplateUsage;
  page: number;
  pageSize: number;
}

export interface ListTrainingTemplatesResult {
  items: TrainingPlanTemplateSummaryDto[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/** One page of the training templates the caller can read, filtered per `params`. */
export async function listTrainingTemplates(params: ListTrainingTemplatesParams): Promise<ListTrainingTemplatesResult> {
  // Argument order follows the generated `searchTrainingPlanTemplatesEndpoint` signature (required params first).
  const response = await apiClient.searchTrainingPlanTemplatesEndpoint(
    params.goal === undefined ? [] : [params.goal],
    params.difficulty === undefined ? [] : [params.difficulty],
    params.length === undefined ? [] : [params.length],
    params.daysPerWeek === undefined ? [] : [params.daysPerWeek],
    params.usage === undefined ? [] : [params.usage],
    params.page,
    params.pageSize,
    params.search,
  );
  return {
    items: response.templates ?? [],
    totalCount: response.totalCount ?? 0,
    page: response.page ?? params.page,
    pageSize: response.pageSize ?? params.pageSize,
  };
}

/** One training template in full. */
export async function getTrainingTemplate(templateId: string): Promise<TrainingPlanTemplateDetailDto> {
  return apiClient.getTrainingPlanTemplateEndpoint(templateId);
}

/** Saves a training template in full: the request replaces its info, training days and every week. */
export async function updateTrainingTemplate(
  templateId: string,
  request: UpdateTrainingPlanTemplateRequest,
): Promise<TrainingPlanTemplateDetailDto> {
  return apiClient.updateTrainingPlanTemplateEndpoint(templateId, request);
}

/** Creates an empty training template (weeks with all seven days, no sessions) owned by the caller. Answers 201. */
export async function createTrainingTemplate(
  request: CreateTrainingPlanTemplateRequest,
): Promise<TrainingPlanTemplateSummaryDto> {
  const { data } = await api.post<TrainingPlanTemplateSummaryDto>('/training/plan-templates', request);
  return data;
}

/** Copies a readable training template into the caller's own library. Answers 201 with the copy's summary. */
export async function copyTrainingTemplate(templateId: string): Promise<TrainingPlanTemplateSummaryDto> {
  const { data } = await api.post<TrainingPlanTemplateSummaryDto>(
    `/training/plan-templates/${encodeURIComponent(templateId)}/copy`,
  );
  return data;
}

/** Deletes one of the caller's own training templates. */
export async function deleteTrainingTemplate(templateId: string): Promise<void> {
  await apiClient.deleteTrainingPlanTemplateEndpoint(templateId);
}
