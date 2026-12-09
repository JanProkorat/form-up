/**
 * Fakes for the Training templates page tests: typed list items and the msw handler for the template list. Record
 * what the page sends through the returned handle.
 */
import {
  ExerciseDifficulty,
  LibraryVisibility,
  TrainingTemplateGoal,
  type SearchTrainingPlanTemplatesResponse,
  type TrainingPlanTemplateSummaryDto,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { trainingTemplateSummary } from '@/test/msw/trainingTemplates';
import { server } from '@/test/msw/server';

/** The caller's own template, with a goal, used by two clients. */
export const OWN_STRENGTH_BASE = trainingTemplateSummary({
  templateId: 'd0000000-0000-4000-8000-000000000001',
  name: 'Strength base — 8 weeks',
  description: 'Heavy lifts early in the week',
  goal: TrainingTemplateGoal.Performance,
  difficulty: ExerciseDifficulty.Intermediate,
  weekCount: 8,
  trainingDays: [1, 3, 5],
  daysPerWeek: 3,
  avgSessionMinutes: 55,
  usedByClientCount: 2,
  version: 4,
  dateUpdated: '2026-12-02T10:00:00Z',
});

/** The caller's own template that was saved from a plan, so it has no goal yet. */
export const OWN_NO_GOAL = trainingTemplateSummary({
  templateId: 'd0000000-0000-4000-8000-000000000002',
  name: 'Mobility & core',
  goal: undefined,
  weekCount: 4,
  daysPerWeek: 0,
  avgSessionMinutes: undefined,
});

/** Another trainer's public template: read-only for the caller. */
export const OTHER_PUBLIC = trainingTemplateSummary({
  templateId: 'd0000000-0000-4000-8000-000000000003',
  name: 'Half marathon support',
  goal: undefined,
  weekCount: 10,
  daysPerWeek: 4,
  avgSessionMinutes: 40,
  visibility: LibraryVisibility.Public,
  isOwnedByCurrentUser: false,
});

interface Options {
  items?: TrainingPlanTemplateSummaryDto[];
  totalCount?: number;
  /** Answers each request in turn (1-based); return undefined to fall through to the payload above. */
  listResponder?: (call: number, url: URL) => Response | undefined;
}

export interface TrainingTemplatesApi {
  /** The URL of every list request, in order. */
  requests: URL[];
}

/** Serves the Training templates page's list request and records it. */
export function serveTrainingTemplatesApi({
  items = [OWN_STRENGTH_BASE, OWN_NO_GOAL, OTHER_PUBLIC],
  totalCount = items.length,
  listResponder,
}: Options = {}): TrainingTemplatesApi {
  const requests: URL[] = [];
  server.use(
    http.get(apiUrl('/training/plan-templates'), ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const custom = listResponder?.(requests.length, url);
      if (custom) {
        return custom;
      }
      const body: SearchTrainingPlanTemplatesResponse = {
        templates: items,
        totalCount,
        page: Number(url.searchParams.get('page')),
        pageSize: Number(url.searchParams.get('pageSize')),
      };
      return HttpResponse.json(body);
    }),
  );
  return { requests };
}
