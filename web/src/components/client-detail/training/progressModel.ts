import type { GetTrainingPlanResponse, LoggedSetDto, TrainingSession } from '@/api/generated';
import { currentWeekNumber, parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import {
  executionsBySession,
  planWeeks,
  weekSessions,
} from '@/components/client-detail/training/trainingPlanView';

const WEEKS_SHOWN = 5;

export interface ProgressWeek {
  weekNumber: number;
  planned?: number;
  logged?: number;
}

export interface Progress {
  name: string;
  weeks: ProgressWeek[];
  /** Last logged top weight minus the first; undefined until two weeks have one. */
  delta?: number;
  /** Set only when every shown set agrees on it. */
  scheme?: { sets: number; reps: number };
}

interface ExerciseLog {
  name: string;
  /** Completed sets with a weight: one list per planned exercise, by week number. */
  weeks: Map<number, LoggedSetDto[][]>;
}

const max = (values: (number | undefined)[]) => {
  const known = values.filter((value): value is number => value != null);
  return known.length > 0 ? Math.max(...known) : undefined;
};

const sessionExercises = (session: TrainingSession) => [
  ...(session.workouts ?? []).flatMap((workout) => workout.exercises ?? []),
  ...(session.standaloneExercises ?? []),
];

function exerciseLogs(plan: GetTrainingPlanResponse, shown: number[]): ExerciseLog[] {
  const entries = executionsBySession(plan);
  const names = new Map<string, string>();
  const weeks = planWeeks(plan);
  for (const week of weeks) {
    for (const { session } of weekSessions(week)) {
      for (const exercise of sessionExercises(session)) {
        names.set(exercise.exerciseExternalId ?? '', exercise.exerciseName ?? '');
      }
    }
  }

  const logs = new Map<string, ExerciseLog>();
  for (const week of weeks.filter((w) => shown.includes(w.weekNumber))) {
    for (const { session } of weekSessions(week)) {
      const entry = entries.get(session.sessionId ?? '');
      for (const exercise of sessionExercises(session)) {
        const exerciseId = exercise.exerciseExternalId ?? '';
        const name = names.get(exerciseId);
        const sets = entry?.loggedSetsByExerciseInstance?.[exercise.exerciseId ?? ''] ?? [];
        const completed = entry?.completedSetsByExerciseInstance?.[exercise.exerciseId ?? ''] ?? [];
        const counted = sets.filter((set) => completed.includes(set.setNumber ?? 0) && set.actualWeightKg != null);
        if (name === undefined || counted.length === 0) {
          continue;
        }
        const log = logs.get(exerciseId) ?? { name, weeks: new Map<number, LoggedSetDto[][]>() };
        log.weeks.set(week.weekNumber, [...(log.weeks.get(week.weekNumber) ?? []), counted]);
        logs.set(exerciseId, log);
      }
    }
  }
  return [...logs.values()];
}

const topWeight = (log: ExerciseLog) => max([...log.weeks.values()].flat(2).map((set) => set.actualWeightKg)) ?? 0;

/**
 * Planned against logged top weight over the last `weeksShown` weeks up to `today`, for the plan's most often logged
 * exercise (then the heaviest). Undefined while no weight is logged.
 */
export function buildProgress(
  plan: GetTrainingPlanResponse,
  today: Date,
  weeksShown = WEEKS_SHOWN,
): Progress | undefined {
  const current = currentWeekNumber(parseCalendarDate(plan.startDate), today);
  const weekCount = planWeeks(plan).length;
  if (current === undefined || current < 1 || weekCount === 0) {
    return undefined;
  }
  const last = Math.min(current, weekCount);
  const first = Math.max(1, last - weeksShown + 1);
  const shown = Array.from({ length: last - first + 1 }, (_, index) => first + index);

  const [log] = exerciseLogs(plan, shown).sort(
    (a, b) => b.weeks.size - a.weeks.size || topWeight(b) - topWeight(a) || a.name.localeCompare(b.name),
  );
  if (!log) {
    return undefined;
  }

  const weeks = shown.map((weekNumber): ProgressWeek => {
    const sets = (log.weeks.get(weekNumber) ?? []).flat();
    return {
      weekNumber,
      planned: max(sets.map((set) => set.plannedWeightKg)),
      logged: max(sets.map((set) => set.actualWeightKg)),
    };
  });
  const logged = weeks.flatMap((week) => (week.logged === undefined ? [] : [week.logged]));

  const sessions = [...log.weeks.values()].flat();
  const sets = sessions[0].length;
  const reps = sessions[0][0].actualReps;
  const sameScheme =
    reps != null && sessions.every((list) => list.length === sets && list.every((set) => set.actualReps === reps));

  return {
    name: log.name,
    weeks,
    delta: logged.length > 1 ? logged[logged.length - 1] - logged[0] : undefined,
    scheme: sameScheme ? { sets, reps } : undefined,
  };
}
