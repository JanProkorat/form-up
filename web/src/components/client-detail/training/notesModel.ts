import type { GetTrainingPlanResponse, SessionExecutionDto } from '@/api/generated';
import { parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import { planWeeks, weekSessions } from '@/components/client-detail/training/trainingPlanView';

const NOTES_SHOWN = 5;

export interface SessionNote {
  entry: SessionExecutionDto;
  sessionName: string;
  date?: Date;
}

/** The plan's sessions the client wrote a note after, newest first. */
export function buildNotes(plan: GetTrainingPlanResponse): SessionNote[] {
  const names = new Map(
    planWeeks(plan)
      .flatMap(weekSessions)
      .map(({ session }) => [session.sessionId ?? '', session.name ?? '']),
  );
  return (plan.sessionExecutions ?? [])
    .filter((entry) => entry.notes?.trim())
    .sort((a, b) => (b.completedDate ?? '').localeCompare(a.completedDate ?? ''))
    .slice(0, NOTES_SHOWN)
    .map((entry) => ({
      entry,
      sessionName: names.get(entry.sessionId ?? '') ?? '',
      date: parseCalendarDate(entry.completedDate),
    }));
}
