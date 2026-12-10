/**
 * Nutrition plan templates API module — wraps the NSwag-generated template endpoints.
 */
import { apiClient } from '@/api/client';
import type {
  CreateNutritionPlanTemplateFromPlanRequest,
  CreateNutritionPlanTemplateRequest,
  InstantiateNutritionPlanTemplateRequest,
  InstantiateNutritionPlanTemplateResponse,
  NutritionPlanTemplateDetailDto,
  NutritionPlanTemplateSummaryDto,
  NutritionTemplateUsage,
  PrimaryGoal,
  UpdateNutritionPlanTemplateRequest,
} from '@/api/generated';

export { PrimaryGoal, MealKind, LibraryVisibility, NutritionTemplateUsage } from '@/api/generated';
export type {
  CreateNutritionPlanTemplateRequest,
  CreateNutritionPlanTemplateFromPlanRequest,
  InstantiateNutritionPlanTemplateRequest,
  InstantiateNutritionPlanTemplateResponse,
  UpdateNutritionPlanTemplateRequest,
  NutritionPlanTemplateDetailDto,
  NutritionPlanTemplateSummaryDto,
  NutritionPlanTemplateWeekRequest,
  NutritionPlanTemplateDayRequest,
  TemplateMealRequest,
} from '@/api/generated';

export interface SearchPlanTemplatesParams {
  search?: string;
  /** Any-of lists, sent as repeated parameters; an absent or empty list is no filter. */
  goal?: PrimaryGoal[];
  weekCount?: number[];
  mealsPerDay?: number[];
  /** Both values or none is no filter. */
  usage?: NutritionTemplateUsage[];
  page: number;
  pageSize: number;
}

export interface SearchPlanTemplatesResult {
  templates: NutritionPlanTemplateSummaryDto[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/** Search the caller's own and shared nutrition plan templates. */
export async function searchPlanTemplates(params: SearchPlanTemplatesParams): Promise<SearchPlanTemplatesResult> {
  // Argument order follows the generated `searchTemplatesEndpoint` signature (list params first, then page and search).
  const response = await apiClient.searchTemplatesEndpoint(
    params.goal ?? [],
    params.weekCount ?? [],
    params.mealsPerDay ?? [],
    params.usage ?? [],
    params.page,
    params.pageSize,
    params.search,
    undefined, // dietaryStyle: not filtered on by any caller
  );
  return {
    templates: response.templates ?? [],
    totalCount: response.totalCount ?? 0,
    page: response.page ?? params.page,
    pageSize: response.pageSize ?? params.pageSize,
  };
}

/** One template's full detail. */
export async function getPlanTemplate(templateId: string): Promise<NutritionPlanTemplateDetailDto> {
  return apiClient.getTemplateEndpoint(templateId);
}

/** Create a template (Nutritionist only). */
export async function createPlanTemplate(
  request: CreateNutritionPlanTemplateRequest,
): Promise<NutritionPlanTemplateSummaryDto> {
  return apiClient.createTemplateEndpoint(request);
}

/** Replace a template's whole content (owner only). `request.version` must echo the loaded value; a stale one is a 409. */
export async function updatePlanTemplate(
  templateId: string,
  request: UpdateNutritionPlanTemplateRequest,
): Promise<NutritionPlanTemplateDetailDto> {
  return apiClient.updateTemplateEndpoint(templateId, request);
}

/** Copy a template into the caller's own library. */
export async function copyPlanTemplate(templateId: string): Promise<void> {
  await apiClient.copyTemplateEndpoint(templateId);
}

/** Delete a template (owner only). */
export async function deletePlanTemplate(templateId: string): Promise<void> {
  await apiClient.deleteTemplateEndpoint(templateId);
}

/** Create a Draft client plan from a template. */
export async function instantiatePlanTemplate(
  templateId: string,
  request: InstantiateNutritionPlanTemplateRequest,
): Promise<InstantiateNutritionPlanTemplateResponse> {
  return apiClient.instantiateTemplateEndpoint(templateId, request);
}

/** Save an existing client plan as a new template in the caller's library. */
export async function createPlanTemplateFromPlan(
  request: CreateNutritionPlanTemplateFromPlanRequest,
): Promise<NutritionPlanTemplateSummaryDto> {
  return apiClient.createTemplateFromPlanEndpoint(request);
}
