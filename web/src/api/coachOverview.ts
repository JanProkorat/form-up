/**
 * Coach overview API module.
 *
 * Wraps the NSwag-generated `getCoachOverviewEndpoint` (GET /trainer/overview).
 */
import { apiClient } from '@/api/client';
import type {
  CoachOverviewChecklist,
  CoachOverviewClientItem,
  CoachOverviewClientRow,
  CoachOverviewPaymentItem,
  CoachOverviewPaymentRow,
  GetCoachOverviewResponse,
} from '@/api/generated';

export type {
  CoachOverviewChecklist,
  CoachOverviewClientItem,
  CoachOverviewClientRow,
  CoachOverviewPaymentItem,
  CoachOverviewPaymentRow,
  GetCoachOverviewResponse,
};

export const coachOverviewKeys = {
  summary: ['coachOverview', 'summary'] as const,
  dashboard: ['coachOverview', 'dashboard'] as const,
};

/** What needs the coach across their clients, plus the setup checklist. */
export function getCoachOverview(): Promise<GetCoachOverviewResponse> {
  return apiClient.getCoachOverviewEndpoint();
}
