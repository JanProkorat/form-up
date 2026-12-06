/**
 * The one place that knows how a workout format maps to its numbers: which fields the New workout drawer asks for,
 * how they become a `WodConfig`, and how a saved config reads back as a summary. A change to the backend's
 * `formatConfig` shape lands here and nowhere else.
 */
import type { LucideIcon } from 'lucide-react';
import { AlignJustify, ChartNoAxesColumn, Flag, Repeat, Timer } from 'lucide-react';
import type { TFunction } from 'i18next';
import { z } from 'zod';
import {
  LibraryVisibility,
  MovementType,
  WorkoutFormat,
  type CreateWorkoutTemplateRequest,
  type WodConfig,
  type WorkoutTemplateListItem,
} from '@/api/generated';

/** The formats in picker order. */
export const WORKOUT_FORMATS: readonly WorkoutFormat[] = [
  WorkoutFormat.Standard,
  WorkoutFormat.ForTime,
  WorkoutFormat.AMRAP,
  WorkoutFormat.EMOM,
  WorkoutFormat.Tabata,
];

/** i18n key of each format's name; Standard reads "Sets & reps" on this page. */
export const FORMAT_NAME_KEYS: Record<WorkoutFormat, string> = {
  [WorkoutFormat.Standard]: 'workoutsPage.format.standard',
  [WorkoutFormat.ForTime]: 'workoutsPage.format.forTime',
  [WorkoutFormat.AMRAP]: 'workoutsPage.format.amrap',
  [WorkoutFormat.EMOM]: 'workoutsPage.format.emom',
  [WorkoutFormat.Tabata]: 'workoutsPage.format.tabata',
};

export const FORMAT_ICONS: Record<WorkoutFormat, LucideIcon> = {
  [WorkoutFormat.Standard]: AlignJustify,
  [WorkoutFormat.ForTime]: Flag,
  [WorkoutFormat.AMRAP]: Repeat,
  [WorkoutFormat.EMOM]: Timer,
  [WorkoutFormat.Tabata]: ChartNoAxesColumn,
};

/** The drawer inputs a format can ask for. */
export type FormatFieldId = 'timeCap' | 'interval' | 'rounds' | 'work' | 'rest';

/** Every drawer input id, for reading validation errors in order. */
export const FIELD_IDS: readonly FormatFieldId[] = ['timeCap', 'interval', 'rounds', 'work', 'rest'];

interface FormatFieldSpec {
  id: FormatFieldId;
  /** The `WodConfig` member the value is written to. */
  configKey: keyof WodConfig;
  /** What the user types in: minutes are stored as seconds, the rest as typed. */
  unit: 'min' | 's' | 'none';
  /** The prefilled value, in the user's unit. */
  defaultValue: number;
}

/** The fields each format asks for, in display order. Standard has none: its sets and reps come with the exercises. */
export const FORMAT_FIELDS: Record<WorkoutFormat, readonly FormatFieldSpec[]> = {
  [WorkoutFormat.Standard]: [],
  [WorkoutFormat.ForTime]: [{ id: 'timeCap', configKey: 'timeCapSeconds', unit: 'min', defaultValue: 20 }],
  [WorkoutFormat.AMRAP]: [{ id: 'timeCap', configKey: 'timeCapSeconds', unit: 'min', defaultValue: 12 }],
  [WorkoutFormat.EMOM]: [
    { id: 'interval', configKey: 'intervalSeconds', unit: 's', defaultValue: 60 },
    { id: 'rounds', configKey: 'totalRounds', unit: 'none', defaultValue: 10 },
  ],
  [WorkoutFormat.Tabata]: [
    { id: 'work', configKey: 'workSeconds', unit: 's', defaultValue: 20 },
    { id: 'rest', configKey: 'restSeconds', unit: 's', defaultValue: 10 },
    { id: 'rounds', configKey: 'totalRounds', unit: 'none', defaultValue: 8 },
  ],
};

/** What the backend accepts on a workout of each format; a field a format does not allow is never sent. */
export interface FormatCapabilities {
  /** `restBetweenSetsSeconds` and `restBetweenExercisesSeconds` on the workout. */
  restDefaults: boolean;
  /** `supersetGroup` on an exercise. */
  supersets: boolean;
  /** `slots` on an exercise: the EMOM minutes or Tabata rounds it runs in. */
  slots: boolean;
  /** Whether an exercise plans a table of sets; the other formats plan one target per exercise. */
  multiSet: boolean;
}

export const FORMAT_CAPABILITIES: Record<WorkoutFormat, FormatCapabilities> = {
  [WorkoutFormat.Standard]: { restDefaults: true, supersets: true, slots: false, multiSet: true },
  [WorkoutFormat.ForTime]: { restDefaults: false, supersets: false, slots: false, multiSet: false },
  [WorkoutFormat.AMRAP]: { restDefaults: false, supersets: false, slots: false, multiSet: false },
  [WorkoutFormat.EMOM]: { restDefaults: false, supersets: false, slots: true, multiSet: false },
  [WorkoutFormat.Tabata]: { restDefaults: false, supersets: false, slots: true, multiSet: false },
};

/** The `ExerciseSet` member a target of each measure is written to. */
export const MEASURE_TARGET: Record<MovementType, 'reps' | 'durationSeconds' | 'distanceMeters'> = {
  [MovementType.Reps]: 'reps',
  [MovementType.RepsForTime]: 'reps',
  [MovementType.Time]: 'durationSeconds',
  [MovementType.Distance]: 'distanceMeters',
};

/** The measures a For time step can pick, in picker order; "Score" is fixed copy per format and is not saved. */
export const STEP_MEASURES: readonly MovementType[] = [MovementType.Reps, MovementType.Time, MovementType.Distance];

const MAX_NAME_LENGTH = 200;
const MAX_NOTES_LENGTH = 2000;
const MAX_FIELD_VALUE = 9999;

export type FormatFieldValues = Record<FormatFieldId, string>;

export interface WorkoutFormValues {
  name: string;
  notes: string;
  format: WorkoutFormat;
  visibility: LibraryVisibility;
  /** The typed numbers as text, so an empty input stays empty; only the chosen format's fields are read. */
  fields: FormatFieldValues;
}

/** The field values to show after the user picks `format`: its defaults over an otherwise empty set. */
export function fieldsForFormat(format: WorkoutFormat): FormatFieldValues {
  const values: FormatFieldValues = { timeCap: '', interval: '', rounds: '', work: '', rest: '' };
  for (const field of FORMAT_FIELDS[format]) {
    values[field.id] = String(field.defaultValue);
  }
  return values;
}

export const EMPTY_VALUES: WorkoutFormValues = {
  name: '',
  notes: '',
  format: WorkoutFormat.Standard,
  visibility: LibraryVisibility.Private,
  fields: fieldsForFormat(WorkoutFormat.Standard),
};

function parsePositiveInt(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return value > 0 && value <= MAX_FIELD_VALUE ? value : null;
}

/** Validates the name and the chosen format's fields; message values are i18n keys. */
export const workoutFormSchema = z
  .object({
    name: z.string().trim().min(1, 'workoutsPage.drawer.validation.nameRequired').max(MAX_NAME_LENGTH, 'workoutsPage.drawer.validation.nameTooLong'),
    notes: z.string().max(MAX_NOTES_LENGTH, 'workoutsPage.drawer.validation.notesTooLong'),
    format: z.enum(WorkoutFormat),
    visibility: z.enum(LibraryVisibility),
    fields: z.object({
      timeCap: z.string(),
      interval: z.string(),
      rounds: z.string(),
      work: z.string(),
      rest: z.string(),
    }),
  })
  .superRefine((values, context) => {
    for (const field of FORMAT_FIELDS[values.format]) {
      if (parsePositiveInt(values.fields[field.id]) === null) {
        context.addIssue({
          code: 'custom',
          path: ['fields', field.id],
          message: 'workoutsPage.drawer.validation.fieldInvalid',
        });
      }
    }
  });

/** The format's `WodConfig`, or undefined for Standard. Call only on values that passed the schema. */
export function buildFormatConfig(format: WorkoutFormat, fields: FormatFieldValues): WodConfig | undefined {
  const specs = FORMAT_FIELDS[format];
  if (specs.length === 0) {
    return undefined;
  }
  const config: WodConfig = {};
  for (const spec of specs) {
    const typed = parsePositiveInt(fields[spec.id]) ?? spec.defaultValue;
    config[spec.configKey] = spec.unit === 'min' ? typed * 60 : typed;
  }
  return config;
}

/** The create request for the drawer's values. Standard sends no config, so the backend stores none. */
export function buildCreateRequest(values: WorkoutFormValues): CreateWorkoutTemplateRequest {
  const notes = values.notes.trim();
  return {
    name: values.name.trim(),
    notes: notes === '' ? undefined : notes,
    defaultFormat: values.format,
    defaultFormatConfig: buildFormatConfig(values.format, values.fields),
    visibility: values.visibility,
  };
}

/** "4 exercises · 14 sets". The sets part is left out when the workout plans none (the interval formats). */
export function workoutMeta(workout: WorkoutTemplateListItem, t: TFunction): string {
  const exercises = t('workoutsPage.meta.exercises', { count: workout.exerciseCount ?? 0 });
  const sets = workout.totalSetCount ?? 0;
  return sets > 0 ? `${exercises} · ${t('workoutsPage.meta.sets', { count: sets })}` : exercises;
}

function minutes(seconds: number): number {
  return Math.round((seconds / 60) * 10) / 10;
}

/** Total run time in minutes for the interval formats, or undefined when the config lacks the numbers. */
export function totalMinutes(format: WorkoutFormat, config: WodConfig | undefined): number | undefined {
  if (!config) {
    return undefined;
  }
  if (format === WorkoutFormat.EMOM && config.intervalSeconds && config.totalRounds) {
    return minutes(config.intervalSeconds * config.totalRounds);
  }
  if (format === WorkoutFormat.Tabata && config.totalRounds && (config.workSeconds || config.restSeconds)) {
    return minutes(((config.workSeconds ?? 0) + (config.restSeconds ?? 0)) * config.totalRounds);
  }
  return undefined;
}

/** The chip text of a saved workout: the format's name plus its headline number, e.g. "AMRAP · 12 min". */
export function formatSummary(item: Pick<WorkoutTemplateListItem, 'format' | 'formatConfig'>, t: TFunction): string {
  const format = item.format ?? WorkoutFormat.Standard;
  const name = t(FORMAT_NAME_KEYS[format]);
  const config = item.formatConfig;
  if ((format === WorkoutFormat.ForTime || format === WorkoutFormat.AMRAP) && config?.timeCapSeconds) {
    const key = format === WorkoutFormat.ForTime ? 'workoutsPage.summary.cap' : 'workoutsPage.summary.minutes';
    return t(key, { name, minutes: minutes(config.timeCapSeconds) });
  }
  const total = totalMinutes(format, config);
  return total === undefined ? name : t('workoutsPage.summary.minutes', { name, minutes: total });
}
