import { WorkoutFormat, type GetTrainingPlanResponse, type SessionExecutionDto, type TrainingSession } from '@/api/generated';
import { toWorkoutFormat } from '@/components/training/sessions/editor/sessionEditorModel';
import { WORKOUT_FORMATS } from '@/components/training/workouts/workoutFormatModel';
import { addDays, currentWeekNumber, diffDays, parseCalendarDate } from '@/components/client-detail/plan-tab/planView';
import {
  executionsBySession,
  planWeeks,
  weekSessions,
} from '@/components/client-detail/training/trainingPlanView';

export type DayState = 'done' | 'partly' | 'missed' | 'today' | 'future' | 'rest';

export interface WeekDay {
  dayOfWeek: number;
  date: Date;
  state: DayState;
  done: number;
  total: number;
}

export interface FormatCount {
  format: WorkoutFormat;
  done: number;
  planned: number;
}

export type ThisWeek =
  | { status: 'notActive' | 'notScheduled' | 'ended' | 'empty' }
  | { status: 'notStarted'; startDate: Date }
  | { status: 'unpublished'; weekNumber: number }
  | {
      status: 'ok';
      weekNumber: number;
      days: WeekDay[];
      /** Of the sessions that are due: those of past days, and any done ahead. */
      done: number;
      total: number;
      formats: FormatCount[];
      /** The first and last finished day of the week; undefined on Monday. */
      finished?: { first: Date; last: Date };
    };

const isDone = (entry: SessionExecutionDto | undefined) => entry?.status === 'Done';

/** Each workout and standalone exercise of a session, with its format and whether the client did it. */
function sessionParts(session: TrainingSession, entry: SessionExecutionDto | undefined) {
  const doneIds = new Set(entry?.doneExerciseInstanceIds ?? []);
  const sessionFormat = toWorkoutFormat(session.format) ?? WorkoutFormat.Standard;
  const workouts = (session.workouts ?? []).map((workout) => {
    const exercises = workout.exercises ?? [];
    return {
      format: toWorkoutFormat(workout.format) ?? sessionFormat,
      // A workout without exercises has only its score, or the closed session, to show for it.
      done:
        exercises.length > 0
          ? exercises.every((exercise) => doneIds.has(exercise.exerciseId ?? ''))
          : isDone(entry) || (entry?.workoutResults ?? []).some((r) => r.workoutId === workout.workoutId),
    };
  });
  const standalone = (session.standaloneExercises ?? []).map((exercise) => ({
    format: toWorkoutFormat(exercise.format) ?? WorkoutFormat.Standard,
    done: doneIds.has(exercise.exerciseId ?? ''),
  }));
  return [...workouts, ...standalone];
}

function dayState(offsetFromToday: number, done: number, total: number, worked: number): DayState {
  if (total === 0) {
    return 'rest';
  }
  if (done === total) {
    return 'done';
  }
  if (worked > 0) {
    return 'partly';
  }
  if (offsetFromToday < 0) {
    return 'missed';
  }
  return offsetFromToday === 0 ? 'today' : 'future';
}

/** The current published week: each day's state, the sessions done so far and the workouts done by format. */
export function buildThisWeek(plan: GetTrainingPlanResponse, today: Date): ThisWeek {
  if (plan.status !== 'Active') {
    return { status: 'notActive' };
  }
  const start = parseCalendarDate(plan.startDate);
  const weekNumber = currentWeekNumber(start, today);
  if (!start || weekNumber === undefined) {
    return { status: 'notScheduled' };
  }
  if (weekNumber < 1) {
    return { status: 'notStarted', startDate: start };
  }
  const weeks = planWeeks(plan);
  if (plan.dateCompleted || weekNumber > weeks.length) {
    return { status: 'ended' };
  }
  const week = weeks.find((w) => w.weekNumber === weekNumber);
  if (week?.status !== 'Published') {
    return { status: 'unpublished', weekNumber };
  }
  const sessions = weekSessions(week);
  if (sessions.length === 0) {
    return { status: 'empty' };
  }

  const entries = executionsBySession(plan);
  const weekStart = addDays(start, (weekNumber - 1) * 7);
  const todayIndex = diffDays(today, weekStart);
  const formats = new Map<WorkoutFormat, { done: number; planned: number }>();
  let done = 0;
  let total = 0;

  const days = Array.from({ length: 7 }, (_, index): WeekDay => {
    const dayOfWeek = index + 1;
    const own = sessions.filter((s) => s.dayOfWeek === dayOfWeek);
    let dayDone = 0;
    let worked = 0;
    for (const { session } of own) {
      const entry = entries.get(session.sessionId ?? '');
      dayDone += isDone(entry) ? 1 : 0;
      worked += entry?.status ? 1 : 0;
      if (index >= todayIndex && !isDone(entry)) {
        continue;
      }
      total += 1;
      done += isDone(entry) ? 1 : 0;
      for (const part of sessionParts(session, entry)) {
        const count = formats.get(part.format) ?? { done: 0, planned: 0 };
        formats.set(part.format, { done: count.done + (part.done ? 1 : 0), planned: count.planned + 1 });
      }
    }
    return {
      dayOfWeek,
      date: addDays(weekStart, index),
      state: dayState(index - todayIndex, dayDone, own.length, worked),
      done: dayDone,
      total: own.length,
    };
  });

  return {
    status: 'ok',
    weekNumber,
    days,
    done,
    total,
    formats: WORKOUT_FORMATS.flatMap((format) => {
      const count = formats.get(format);
      return count ? [{ format, ...count }] : [];
    }),
    finished: todayIndex > 0 ? { first: weekStart, last: addDays(weekStart, todayIndex - 1) } : undefined,
  };
}
