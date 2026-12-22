/**
 * A client's training plan as the editor's document, and the full-state update built from it. The save replaces the
 * whole plan, so every field the server takes goes back as it came. Publication status lives outside the document.
 */
import {
  TrainingPlanStatus,
  WeekStatus,
  type ExerciseDifficulty,
  type GetTrainingPlanResponse,
  type PrimaryGoal,
  type UpdateTrainingPlanRequest,
  type UpdateTrainingWeekRequest,
} from '@/api/generated';
import { normalizeWeek, planSessionRequest, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';

export interface ClientPlanDoc extends WeeksDoc {
  goal: PrimaryGoal | undefined;
  targetWeightKg: number | undefined;
  difficulty: ExerciseDifficulty | undefined;
  /** As the server sent it, so an untouched date goes back unchanged. */
  startDate: string | undefined;
}

export function docFromPlan(plan: GetTrainingPlanResponse): ClientPlanDoc {
  return {
    name: plan.name ?? '',
    description: plan.description ?? '',
    goal: plan.goal ?? undefined,
    targetWeightKg: plan.targetWeightKg ?? undefined,
    difficulty: plan.difficulty ?? undefined,
    startDate: plan.startDate ?? undefined,
    trainingDays: [...(plan.trainingDays ?? [])],
    weeks: [...(plan.weeks ?? [])]
      .sort((a, b) => (a.weekNumber ?? 0) - (b.weekNumber ?? 0))
      .map((week) => normalizeWeek({ weekNumber: week.weekNumber, note: week.note ?? undefined, days: week.days })),
  };
}

export function publishedWeeksOf(plan: GetTrainingPlanResponse): ReadonlySet<number> {
  return new Set((plan.weeks ?? []).filter((week) => week.status === WeekStatus.Published).map((week) => week.weekNumber ?? 0));
}

/** A finished or archived plan can only be looked at. */
export function isClosedTrainingPlan(plan: GetTrainingPlanResponse): boolean {
  return plan.status === TrainingPlanStatus.Completed || plan.status === TrainingPlanStatus.Archived;
}

/** `goal` and `targetWeightKg` are always passed on: the server clears whichever is left out. */
export function buildPlanUpdateRequest(doc: ClientPlanDoc, version: number): UpdateTrainingPlanRequest {
  const weeks = doc.weeks.map((week): UpdateTrainingWeekRequest => {
    const days = week.days ?? [];
    return {
      weekNumber: week.weekNumber,
      note: week.note ?? undefined,
      dayNotes: Object.fromEntries(days.flatMap((day) => (day.note ? [[String(day.dayOfWeek), day.note]] : []))),
      sessions: days.flatMap((day) => (day.sessions ?? []).map((session) => ({ ...planSessionRequest(session), dayOfWeek: day.dayOfWeek }))),
    };
  });
  return {
    name: doc.name.trim(),
    description: doc.description.trim() === '' ? undefined : doc.description,
    startDate: doc.startDate,
    goal: doc.goal,
    targetWeightKg: doc.targetWeightKg,
    difficulty: doc.difficulty,
    trainingDays: [...doc.trainingDays],
    weeks,
    version,
  };
}

/** Where Back leads. One place, so it can move to the client's Training tab once that exists. */
export function clientTrainingBackPath(clientId: string): string {
  return `/clients/${clientId}`;
}
