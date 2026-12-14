/**
 * The five workout presets: each one only fills the setup fields (format, numbers, what the client records), and every
 * field stays editable afterwards. The drawer and the editor's "Apply preset" menu share this list.
 */
import { WorkoutFormat, WorkoutScoring } from '@/api/generated';
import { fieldsForFormat, type FormatFieldValues } from '@/components/training/workouts/workoutFormatModel';

export type WorkoutPresetId = 'roundsNoScore' | 'circuit' | 'forTime' | 'amrap' | 'emom';

/** The setup a preset fills: everything the drawer's setup fields and the editor's Setup section edit. */
export interface WorkoutSetup {
  format: WorkoutFormat;
  fields: FormatFieldValues;
  scoring: WorkoutScoring | null;
  /** Rest between exercises in seconds as typed; Sets & reps only, empty elsewhere. */
  restBetweenExercises: string;
}

export interface WorkoutPreset {
  id: WorkoutPresetId;
  format: WorkoutFormat;
  /** Overrides on the format's own defaults. */
  fields: Partial<FormatFieldValues>;
  scoring: WorkoutScoring;
  restBetweenExercises?: string;
}

/** The presets in card order. Copy lives under `workoutsPage.setup.presets.<id>`. */
export const WORKOUT_PRESETS: readonly WorkoutPreset[] = [
  { id: 'roundsNoScore', format: WorkoutFormat.ForTime, fields: { rounds: '3', timeCap: '' }, scoring: WorkoutScoring.None },
  {
    id: 'circuit',
    format: WorkoutFormat.Standard,
    fields: { rounds: '3', restBetweenRounds: '60' },
    scoring: WorkoutScoring.Sets,
    restBetweenExercises: '15',
  },
  { id: 'forTime', format: WorkoutFormat.ForTime, fields: { rounds: '1', timeCap: '20' }, scoring: WorkoutScoring.Time },
  { id: 'amrap', format: WorkoutFormat.AMRAP, fields: { timeCap: '12' }, scoring: WorkoutScoring.RoundsAndReps },
  { id: 'emom', format: WorkoutFormat.EMOM, fields: { interval: '60', rounds: '10' }, scoring: WorkoutScoring.RepsPerRound },
];

/** The setup a preset fills in. */
export function presetSetup(preset: WorkoutPreset): WorkoutSetup {
  return {
    format: preset.format,
    fields: { ...fieldsForFormat(preset.format), ...preset.fields },
    scoring: preset.scoring,
    restBetweenExercises: preset.restBetweenExercises ?? '',
  };
}

/** Whether the current setup is exactly what `preset` fills in (so its card shows as chosen). */
export function matchesPreset(preset: WorkoutPreset, setup: WorkoutSetup): boolean {
  const target = presetSetup(preset);
  return (
    setup.format === target.format &&
    setup.scoring === target.scoring &&
    setup.restBetweenExercises.trim() === target.restBetweenExercises &&
    (Object.keys(target.fields) as (keyof FormatFieldValues)[]).every((key) => setup.fields[key].trim() === target.fields[key])
  );
}
