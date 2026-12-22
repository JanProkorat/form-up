/**
 * Data for the Training tab tests: an eight-week plan that started Monday 2 Nov 2026, seen on Thursday 19 Nov,
 * so week 3 is the current one.
 */
import type {
  GetTrainingPlanResponse,
  SessionExecutionDto,
  SessionExercise,
  TrainingSession,
  TrainingWeek,
} from '@/api/generated';
import { SessionResultStatus, WeekStatus, WorkoutFormat } from '@/api/generated';
import { trainingPlan } from '@/test/clientDetail';

export const TRAINING_NOW = new Date(2026, 10, 19, 9, 0, 0);
export const ACTIVE_PLAN_ID = '00000000-0000-0000-2716-0000000000a1';

export function exercise(exerciseId: string, externalId: string, name: string): SessionExercise {
  return { exerciseId, exerciseExternalId: externalId, exerciseName: name, order: 1, sets: [{ setNumber: 1, reps: 5 }, { setNumber: 2, reps: 5 }] };
}

const squat = (instance: string) => exercise(instance, 'ex-squat', 'Back squat');
const bench = (instance: string) => exercise(instance, 'ex-bench', 'Bench press');

function session(sessionId: string, name: string, overrides: TrainingSession = {}): TrainingSession {
  return { sessionId, name, order: 1, workouts: [], standaloneExercises: [], ...overrides };
}

function week(weekNumber: number, status: WeekStatus, days: TrainingWeek['days']): TrainingWeek {
  return { weekNumber, status, days };
}

/** Weeks 1 and 2 hold one squat session on Monday; week 3 has the mix the "This week" card is tested on. */
function weeks(): TrainingWeek[] {
  const squatWeek = (n: number) =>
    week(n, WeekStatus.Published, [
      {
        dayOfWeek: 1,
        sessions: [session(`w${n}-mon`, 'Lower', { workouts: [{ workoutId: `w${n}-wo`, order: 0, exercises: [squat(`w${n}-i1`)] }] })],
      },
    ]);
  return [
    squatWeek(1),
    squatWeek(2),
    week(3, WeekStatus.Published, [
      {
        dayOfWeek: 1,
        sessions: [
          session('upper', 'Upper push', {
            workouts: [{ workoutId: 'w3-wo', order: 0, exercises: [squat('i1'), bench('i2')] }],
          }),
        ],
      },
      {
        dayOfWeek: 2,
        sessions: [
          session('full', 'Full body C', {
            workouts: [{ workoutId: 'amrap', order: 0, format: WorkoutFormat.AMRAP, exercises: [exercise('i3', 'ex-plank', 'Plank')] }],
            standaloneExercises: [bench('i4')],
          }),
        ],
      },
      { dayOfWeek: 4, sessions: [session('today', 'Lower pull', { standaloneExercises: [bench('i5')] })] },
      {
        dayOfWeek: 6,
        sessions: [session('ahead', 'Conditioning', { workouts: [{ workoutId: 'tab', order: 0, format: WorkoutFormat.Tabata, exercises: [] }] })],
      },
    ]),
    ...[4, 5, 6, 7, 8].map((n) => week(n, WeekStatus.Draft, [])),
  ];
}

/** A squat workout's log: two completed sets of five at `kg`, planned the same. */
function squatLog(workoutId: string, kg: number) {
  const set = (setNumber: number) => ({ setNumber, actualReps: 5, actualWeightKg: kg, plannedWeightKg: kg });
  return {
    completed: { [`${workoutId}:ex-squat`]: [1, 2] },
    logged: { [`${workoutId}:ex-squat`]: [set(1), set(2)] },
  };
}

function weekLog(sessionId: string, workoutId: string, kg: number, completedDate: string): SessionExecutionDto {
  const { completed, logged } = squatLog(workoutId, kg);
  return {
    sessionId,
    status: SessionResultStatus.Done,
    completedDate,
    doneExerciseInstanceIds: [sessionId.replace('-mon', '-i1')],
    completedSetsByWorkoutAndExercise: completed,
    loggedSetsByWorkoutAndExercise: logged,
  };
}

function executions(): SessionExecutionDto[] {
  const upper = squatLog('w3-wo', 70);
  return [
    weekLog('w1-mon', 'w1-wo', 60, '2026-11-02'),
    weekLog('w2-mon', 'w2-wo', 65, '2026-11-09'),
    {
      sessionId: 'upper',
      // Closed by the client with one exercise skipped.
      status: SessionResultStatus.Done,
      completedDate: '2026-11-16',
      doneExerciseInstanceIds: ['i1'],
      doneExerciseCount: 1,
      totalExerciseCount: 2,
      completedSetsByWorkoutAndExercise: upper.completed,
      // The third set is logged but never ticked, so it must not count.
      loggedSetsByWorkoutAndExercise: {
        'w3-wo:ex-squat': [...upper.logged['w3-wo:ex-squat'], { setNumber: 3, actualReps: 1, actualWeightKg: 200 }],
      },
      notes: 'Squats & lunges felt light <b>today</b>.',
      mood: 4,
    },
    {
      sessionId: 'full',
      status: SessionResultStatus.PartlyDone,
      completedDate: '2026-11-17',
      doneExerciseInstanceIds: ['i3'],
      doneExerciseCount: 1,
      totalExerciseCount: 2,
      notes: 'Left shoulder felt tight.',
    },
    { sessionId: 'ahead', status: SessionResultStatus.Done, completedDate: '2026-11-18' },
  ];
}

export function activePlan(overrides: GetTrainingPlanResponse = {}): GetTrainingPlanResponse {
  return trainingPlan(ACTIVE_PLAN_ID, {
    name: 'Strength base',
    startDate: '2026-11-02',
    sourceTemplateId: 'template-1',
    weeks: weeks(),
    sessionExecutions: executions(),
    ...overrides,
  });
}
