/**
 * The "How it runs" text of a workout: a one-line whiteboard summary ("3 rounds · 45 s air bike, 10 strict press · cap 8
 * min") and one explaining sentence. Both are built from the draft, so they follow every edit.
 */
import type { TFunction } from 'i18next';
import { MovementType, WorkoutFormat } from '@/api/generated';
import { decimalText } from '@/lib/figures';
import type { DraftExercise, WorkoutDraft } from '@/components/training/workouts/editor/workoutEditorModel';
import { isCircuitDraft } from '@/components/training/workouts/editor/workoutEditorModel';
import {
  MEASURE_TARGET,
  buildWodConfig,
  effectiveScoring,
  hasRoundRest,
  minutes,
  roundsCount,
  usesRounds,
} from '@/components/training/workouts/workoutFormatModel';

const S = 'workoutsPage.setup';

function typed(value: string): string {
  return value.trim();
}

/** One step: "45 s air bike", "10 strict press 20 kg", "3 × 8 squat" for a table of sets. */
function stepText(exercise: DraftExercise, t: TFunction, setCount: number): string {
  const first = exercise.sets[0];
  const measure = exercise.movementType === MovementType.RepsForTime ? MovementType.Reps : exercise.movementType;
  let target = '';
  if (first) {
    const field = MEASURE_TARGET[measure];
    if (field === 'reps') {
      const reps = typed(first.reps);
      const range = typed(first.repsMax);
      target = reps !== '' && range !== '' ? `${reps}–${range}` : reps;
      if (target !== '' && setCount > 1) {
        target = t(`${S}.whiteboard.sets`, { sets: setCount, target });
      }
    } else if (field === 'durationSeconds') {
      target = typed(first.durationSeconds) === '' ? '' : t(`${S}.whiteboard.seconds`, { value: typed(first.durationSeconds) });
    } else {
      target = typed(first.distanceMeters) === '' ? '' : t(`${S}.whiteboard.meters`, { value: typed(first.distanceMeters) });
    }
  }
  const weight = first && typed(first.weightKg) !== '' ? t(`${S}.whiteboard.weight`, { value: decimalText(typed(first.weightKg)) }) : '';
  return [target, exercise.exerciseName, weight].filter((part) => part !== '').join(' ');
}

export interface Whiteboard {
  /** The one-line summary; empty while the workout has no exercises. */
  line: string;
  /** What happens in plain words, ending with what the client records. */
  sentence: string;
}

function lineOf(draft: WorkoutDraft, t: TFunction): string {
  if (draft.exercises.length === 0) {
    return '';
  }
  const { format, fields } = draft;
  const config = buildWodConfig(format, fields, null);
  const circuit = isCircuitDraft(draft);
  const rounds = roundsCount(format, fields);
  const head: string[] = [];
  if (usesRounds(format) && rounds >= 2) {
    head.push(t(`${S}.summary.rounds`, { count: rounds }));
  } else if (format === WorkoutFormat.EMOM) {
    head.push(t(`${S}.whiteboard.emom`, { rounds: config?.totalRounds ?? 0, seconds: config?.intervalSeconds ?? 0 }));
  } else if (format === WorkoutFormat.Tabata) {
    head.push(t(`${S}.whiteboard.tabata`, { rounds: config?.totalRounds ?? 0, work: config?.workSeconds ?? 0, rest: config?.restSeconds ?? 0 }));
  }
  const steps = draft.exercises
    .map((exercise) => stepText(exercise, t, !circuit && format === WorkoutFormat.Standard ? exercise.sets.length : 1))
    .join(', ');
  const tail: string[] = [];
  if (hasRoundRest(format, fields) && typed(fields.restBetweenRounds) !== '') {
    tail.push(t(`${S}.whiteboard.rest`, { seconds: typed(fields.restBetweenRounds) }));
  }
  if (format === WorkoutFormat.AMRAP && config?.timeCapSeconds) {
    tail.push(t(`${S}.whiteboard.amrapTime`, { minutes: minutes(config.timeCapSeconds) }));
  } else if (usesRounds(format) && config?.timeCapSeconds) {
    tail.push(t(`${S}.summary.cap`, { minutes: minutes(config.timeCapSeconds) }));
  }
  return [...head, steps, ...tail].join(' · ');
}

function processSentence(draft: WorkoutDraft, t: TFunction): string {
  const { format, fields } = draft;
  const config = buildWodConfig(format, fields, null);
  const rounds = roundsCount(format, fields);
  switch (format) {
    case WorkoutFormat.Standard: {
      if (rounds < 2) {
        return t(`${S}.sentence.standard`);
      }
      const rests = [
        typed(draft.restBetweenExercises) !== '' ? t(`${S}.sentence.betweenExercises`, { seconds: typed(draft.restBetweenExercises) }) : '',
        typed(fields.restBetweenRounds) !== '' ? t(`${S}.sentence.betweenRounds`, { seconds: typed(fields.restBetweenRounds) }) : '',
      ].filter((part) => part !== '');
      return t(`${S}.sentence.circuit`, { rests: rests.length > 0 ? `, ${rests.join(', ')}` : '' });
    }
    case WorkoutFormat.ForTime: {
      if (rounds < 2) {
        return t(`${S}.sentence.forTime`);
      }
      const rest = typed(fields.restBetweenRounds) !== '' ? t(`${S}.sentence.restBetweenRounds`, { seconds: typed(fields.restBetweenRounds) }) : t(`${S}.sentence.noRest`);
      return t(`${S}.sentence.forTimeRounds`, { count: rounds, rest });
    }
    case WorkoutFormat.AMRAP:
      return t(`${S}.sentence.amrap`);
    case WorkoutFormat.EMOM:
      return t(`${S}.sentence.emom`, { seconds: config?.intervalSeconds ?? 0 });
    default:
      return t(`${S}.sentence.tabata`, { work: config?.workSeconds ?? 0, rest: config?.restSeconds ?? 0, rounds: config?.totalRounds ?? 0 });
  }
}

/** The whiteboard line and the explaining sentence of a draft. */
export function whiteboardOf(draft: WorkoutDraft, t: TFunction): Whiteboard {
  const cap = usesRounds(draft.format) ? buildWodConfig(draft.format, draft.fields, null)?.timeCapSeconds : undefined;
  const sentence = [
    processSentence(draft, t),
    cap ? t(`${S}.sentence.cap`, { minutes: minutes(cap) }) : '',
    t(`${S}.sentence.records.${effectiveScoring(draft.format, draft.scoring)}`),
  ]
    .filter((part) => part !== '')
    .join(' ');
  return { line: lineOf(draft, t), sentence };
}
