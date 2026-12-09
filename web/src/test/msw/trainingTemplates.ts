/**
 * msw handlers for the training template writes: create, copy and delete. They record what the page sends. Create and
 * copy answer 201 with a summary, like the real server.
 */
import {
  ExerciseDifficulty,
  LibraryVisibility,
  TrainingTemplateGoal,
  type CreateTrainingPlanTemplateRequest,
  type TrainingPlanTemplateSummaryDto,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

export function trainingTemplateSummary(
  overrides: Partial<TrainingPlanTemplateSummaryDto> = {},
): TrainingPlanTemplateSummaryDto {
  return {
    templateId: 'd0000000-0000-4000-8000-000000000009',
    name: 'Strength base',
    goal: TrainingTemplateGoal.Performance,
    difficulty: ExerciseDifficulty.Beginner,
    weekCount: 8,
    trainingDays: [],
    daysPerWeek: 0,
    usedByClientCount: 0,
    visibility: LibraryVisibility.Private,
    isOwnedByCurrentUser: true,
    version: 1,
    dateCreated: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export interface CreateTrainingTemplateApi {
  /** The body of every create request, in order. */
  bodies: CreateTrainingPlanTemplateRequest[];
}

/** Serves POST /training/plan-templates; `responder` answers instead of the created summary when it returns a response. */
export function serveCreateTrainingTemplate(
  created: TrainingPlanTemplateSummaryDto = trainingTemplateSummary(),
  responder?: (call: number) => Response | undefined,
): CreateTrainingTemplateApi {
  const bodies: CreateTrainingPlanTemplateRequest[] = [];
  server.use(
    http.post(apiUrl('/training/plan-templates'), async ({ request }) => {
      bodies.push((await request.json()) as CreateTrainingPlanTemplateRequest);
      return responder?.(bodies.length) ?? HttpResponse.json(created, { status: 201 });
    }),
  );
  return { bodies };
}

export interface CopyTrainingTemplateApi {
  /** The path of every copy request, in order. */
  paths: string[];
}

/** Serves POST /training/plan-templates/:id/copy; `responder` can fail a call, otherwise 201 with a Private copy. */
export function serveCopyTrainingTemplate(responder?: (call: number) => Response | undefined): CopyTrainingTemplateApi {
  const paths: string[] = [];
  server.use(
    http.post(apiUrl('/training/plan-templates/:templateId/copy'), ({ request }) => {
      paths.push(new URL(request.url).pathname);
      return responder?.(paths.length) ?? HttpResponse.json(trainingTemplateSummary(), { status: 201 });
    }),
  );
  return { paths };
}

export interface DeleteTrainingTemplateApi {
  /** The path of every delete request, in order. */
  paths: string[];
}

/** Serves DELETE /training/plan-templates/:id; `responder` can fail a call, otherwise it answers 204. */
export function serveDeleteTrainingTemplate(responder?: (call: number) => Response | undefined): DeleteTrainingTemplateApi {
  const paths: string[] = [];
  server.use(
    http.delete(apiUrl('/training/plan-templates/:templateId'), ({ request }) => {
      paths.push(new URL(request.url).pathname);
      return responder?.(paths.length) ?? new HttpResponse(null, { status: 204 });
    }),
  );
  return { paths };
}
