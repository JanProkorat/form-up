/**
 * Sessions API module. Wraps the NSwag-generated session-template endpoints; the types come from `@/api/generated`.
 */
import { apiClient } from '@/api/client';
import { postEmptyJson } from '@/api/empty-body';
import type {
  CreateSessionTemplateRequest,
  ExerciseDifficulty,
  MuscleGroup,
  SearchSessionTemplatesTabCounts,
  SessionDurationRange,
  SessionOwnerTab,
  SessionTemplateDetailResponse,
  SessionTemplateSummaryDto,
  UpdateSessionTemplateRequest,
  WorkoutFormat,
} from '@/api/generated';

export interface ListSessionsParams {
  owner: SessionOwnerTab;
  search?: string;
  difficulty?: ExerciseDifficulty;
  bodyPart?: MuscleGroup;
  format?: WorkoutFormat;
  duration?: SessionDurationRange;
  page: number;
  pageSize: number;
}

export interface ListSessionsResult {
  items: SessionTemplateSummaryDto[];
  totalCount: number;
  /** How many sessions each owner tab shows under the same filters. */
  tabCounts: Required<SearchSessionTemplatesTabCounts>;
  page: number;
  pageSize: number;
}

/** One page of the session library the caller can read, newest first. */
export async function listSessions(params: ListSessionsParams): Promise<ListSessionsResult> {
  // Argument order follows the generated `searchSessionTemplatesEndpoint` signature (required params first).
  const response = await apiClient.searchSessionTemplatesEndpoint(
    params.owner,
    params.difficulty === undefined ? [] : [params.difficulty],
    params.bodyPart === undefined ? [] : [params.bodyPart],
    params.format === undefined ? [] : [params.format],
    params.duration === undefined ? [] : [params.duration],
    params.page,
    params.pageSize,
    params.search,
  );
  return {
    items: response.templates ?? [],
    totalCount: response.totalCount ?? 0,
    tabCounts: {
      all: response.tabCounts?.all ?? 0,
      mine: response.tabCounts?.mine ?? 0,
      public: response.tabCounts?.public ?? 0,
    },
    page: response.page ?? params.page,
    pageSize: response.pageSize ?? params.pageSize,
  };
}

/** One session template in full. */
export async function getSession(templateId: string): Promise<SessionTemplateDetailResponse> {
  return apiClient.getSessionTemplateEndpoint(templateId);
}

/** Creates a session template owned by the caller. */
export async function createSession(request: CreateSessionTemplateRequest): Promise<SessionTemplateDetailResponse> {
  return apiClient.createSessionTemplateEndpoint(request);
}

/** Saves a session template in full. The request carries the last-seen `version`; a stale one answers 409. */
export async function updateSession(templateId: string, request: UpdateSessionTemplateRequest): Promise<SessionTemplateDetailResponse> {
  return apiClient.updateSessionTemplateEndpoint(templateId, request);
}

/** Copies a readable session into the caller's own library; the copy is always Private. */
export async function copySession(templateId: string): Promise<SessionTemplateDetailResponse> {
  return apiClient.copySessionTemplateEndpoint(templateId);
}

/** Deletes one of the caller's own sessions. Needs the last-seen version, sent as `?version=N`. */
export async function deleteSession(templateId: string, version: number): Promise<void> {
  await apiClient.deleteSessionTemplateEndpoint(templateId, version);
}

/** Clears a session's attention notes. Bodyless by design, so it goes out with an explicit `{}` JSON body. */
export async function dismissSessionAttention(templateId: string): Promise<void> {
  await postEmptyJson(`/training/session-templates/${encodeURIComponent(templateId)}/attention/dismiss`);
}
