/**
 * Training plan templates API module. Search, get and delete use the NSwag client; the requests the server answers
 * 201 (create, copy, instantiate, save from a plan) go through `api.post`.
 */
import { apiClient } from '@/api/client';
import type {
  CreateTrainingPlanTemplateFromPlanRequest,
  CreateTrainingPlanTemplateRequest,
  ExerciseDifficulty,
  InstantiateTrainingPlanTemplateRequest,
  InstantiateTrainingPlanTemplateResponse,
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
  /** Any-of lists, sent as repeated parameters; an absent or empty list is no filter. */
  goal?: TrainingTemplateGoal[];
  difficulty?: ExerciseDifficulty[];
  length?: TrainingTemplateLengthRange[];
  daysPerWeek?: number[];
  usage?: TrainingTemplateUsage[];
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
    params.goal ?? [],
    params.difficulty ?? [],
    params.length ?? [],
    params.daysPerWeek ?? [],
    params.usage ?? [],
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

/** Creates a Draft client plan from a template. Answers 201. */
export async function instantiateTrainingTemplate(
  templateId: string,
  request: InstantiateTrainingPlanTemplateRequest,
): Promise<InstantiateTrainingPlanTemplateResponse> {
  const { data } = await api.post<InstantiateTrainingPlanTemplateResponse>(
    `/training/plan-templates/${encodeURIComponent(templateId)}/instantiate`,
    request,
  );
  return data;
}

/** Saves a client plan as a new template of the caller. Answers 201 with its summary. */
export async function createTrainingTemplateFromPlan(
  request: CreateTrainingPlanTemplateFromPlanRequest,
): Promise<TrainingPlanTemplateSummaryDto> {
  const { data } = await api.post<TrainingPlanTemplateSummaryDto>('/training/plan-templates/from-plan', request);
  return data;
}

/** Deletes one of the caller's own training templates. */
export async function deleteTrainingTemplate(templateId: string): Promise<void> {
  await apiClient.deleteTrainingPlanTemplateEndpoint(templateId);
}
