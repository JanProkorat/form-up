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
  WorkoutScoring,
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
export type FormatFieldId = 'timeCap' | 'interval' | 'rounds' | 'work' | 'rest' | 'restBetweenRounds';

/** Every drawer input id, for reading validation errors in order. */
export const FIELD_IDS: readonly FormatFieldId[] = ['timeCap', 'interval', 'rounds', 'work', 'rest', 'restBetweenRounds'];

interface FormatFieldSpec {
  id: FormatFieldId;
  /** The `WodConfig` member the value is written to. */
  configKey: Exclude<keyof WodConfig, 'scoring'>;
  /** What the user types in: minutes are stored as seconds, the rest as typed. */
  unit: 'min' | 's' | 'none';
  /** The prefilled value, in the user's unit; 0 prefills nothing. */
  defaultValue: number;
  /** May stay empty: an empty value is left out of the config, never replaced by the default. */
  optional?: boolean;
}

/**
 * The fields each format asks for, in display order. Sets & reps and For time also have rounds and rest between
 * rounds (see `ROUND_FORMATS`); those are optional and live outside this list.
 */
export const FORMAT_FIELDS: Record<WorkoutFormat, readonly FormatFieldSpec[]> = {
  [WorkoutFormat.Standard]: [{ id: 'timeCap', configKey: 'timeCapSeconds', unit: 'min', defaultValue: 0, optional: true }],
  [WorkoutFormat.ForTime]: [{ id: 'timeCap', configKey: 'timeCapSeconds', unit: 'min', defaultValue: 20, optional: true }],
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

/** The formats that repeat their steps: they take a round count, and from 2 rounds a rest between rounds. */
export const ROUND_FORMATS: readonly WorkoutFormat[] = [WorkoutFormat.Standard, WorkoutFormat.ForTime];

export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 50;
export const MAX_REST_SECONDS = 600;

/** What the client can record per format, in display order; the first entry is the format's earlier default. */
export const SCORING_OPTIONS: Record<WorkoutFormat, readonly WorkoutScoring[]> = {
  [WorkoutFormat.Standard]: [WorkoutScoring.Sets, WorkoutScoring.Time, WorkoutScoring.None],
  [WorkoutFormat.ForTime]: [WorkoutScoring.Time, WorkoutScoring.RoundsAndReps, WorkoutScoring.None],
  [WorkoutFormat.AMRAP]: [WorkoutScoring.RoundsAndReps, WorkoutScoring.None],
  [WorkoutFormat.EMOM]: [WorkoutScoring.RepsPerRound, WorkoutScoring.None],
  [WorkoutFormat.Tabata]: [WorkoutScoring.RepsPerRound, WorkoutScoring.None],
};

/** What a workout with no stored scoring records: the first option of its format. */
export function defaultScoring(format: WorkoutFormat): WorkoutScoring {
  return SCORING_OPTIONS[format][0] ?? WorkoutScoring.None;
}

/** The scoring to show: the stored one, or the format's default while none is stored. */
export function effectiveScoring(format: WorkoutFormat, scoring: WorkoutScoring | null): WorkoutScoring {
  return scoring ?? defaultScoring(format);
}

/** A switch to `format` keeps the scoring only when that format allows it; otherwise it falls back to the default (null). */
export function scoringAfterSwitch(format: WorkoutFormat, scoring: WorkoutScoring | null): WorkoutScoring | null {
  return scoring !== null && SCORING_OPTIONS[format].includes(scoring) ? scoring : null;
}

/** The stored scoring of a config, or null when it has none or names a value no format knows. */
export function scoringOf(config: WodConfig | undefined | null): WorkoutScoring | null {
  const stored = config?.scoring;
  return Object.values(WorkoutScoring).find((value) => value === stored) ?? null;
}

function parseNumber(value: string): number | undefined {
  const trimmed = value.trim().replace(',', '.');
  if (trimmed === '') {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseInteger(value: string): number | undefined {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}

export function usesRounds(format: WorkoutFormat): boolean {
  return ROUND_FORMATS.includes(format);
}

/** The round count of a Sets & reps or For time workout; 1 while the field is empty or not a number. */
export function roundsCount(format: WorkoutFormat, fields: Pick<FormatFieldValues, 'rounds'>): number {
  if (!usesRounds(format)) {
    return 1;
  }
  const rounds = parseInteger(fields.rounds);
  return rounds !== undefined && rounds >= MIN_ROUNDS ? rounds : 1;
}

/** Rest between rounds applies from the second round, on Sets & reps and For time only. */
export function hasRoundRest(format: WorkoutFormat, fields: Pick<FormatFieldValues, 'rounds'>): boolean {
  return usesRounds(format) && roundsCount(format, fields) >= 2;
}

/** Sets & reps with 2 or more rounds: each exercise is one target per round, no sets table, no rest between sets. */
export function isCircuit(format: WorkoutFormat, fields: Pick<FormatFieldValues, 'rounds'>): boolean {
  return format === WorkoutFormat.Standard && roundsCount(format, fields) >= 2;
}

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
  /** What the client records; null keeps the format's default and is never sent. */
  scoring: WorkoutScoring | null;
  /** Rest between exercises in seconds as typed; Sets & reps only. */
  restBetweenExercises: string;
}

/** The field values to show after the user picks `format`: its defaults over an otherwise empty set. */
export function fieldsForFormat(format: WorkoutFormat): FormatFieldValues {
  const values: FormatFieldValues = { timeCap: '', interval: '', rounds: '', work: '', rest: '', restBetweenRounds: '' };
  for (const field of FORMAT_FIELDS[format]) {
    if (field.defaultValue > 0) {
      values[field.id] = String(field.defaultValue);
    }
  }
  return values;
}

/**
 * The field texts of a saved config: the format's defaults for required numbers, and an empty text for an optional
 * number the config does not hold, so opening and saving a workout never adds one.
 */
export function fieldsFromConfig(format: WorkoutFormat, config: WodConfig | undefined | null): FormatFieldValues {
  const fields = fieldsForFormat(format);
  for (const spec of FORMAT_FIELDS[format]) {
    const stored = config?.[spec.configKey];
    if (typeof stored === 'number' && stored > 0) {
      fields[spec.id] = String(spec.unit === 'min' ? minutes(stored) : stored);
    } else if (spec.optional) {
      fields[spec.id] = '';
    }
  }
  if (usesRounds(format)) {
    fields.rounds = typeof config?.totalRounds === 'number' && config.totalRounds > 0 ? String(config.totalRounds) : '';
    fields.restBetweenRounds = typeof config?.restBetweenRoundsSeconds === 'number' ? String(config.restBetweenRoundsSeconds) : '';
  }
  return fields;
}

export const EMPTY_VALUES: WorkoutFormValues = {
  name: '',
  notes: '',
  format: WorkoutFormat.Standard,
  visibility: LibraryVisibility.Private,
  fields: fieldsForFormat(WorkoutFormat.Standard),
  scoring: null,
  restBetweenExercises: '',
};

/** What is wrong with one setup input; each screen maps it to its own message. */
export interface SetupIssue {
  /** The input: a field id, or `restBetweenExercises`. */
  field: FormatFieldId | 'restBetweenExercises';
  kind: 'invalid' | 'rounds' | 'timeCap' | 'rest';
}

function validInteger(value: string, min: number, max: number): boolean {
  const parsed = parseInteger(value);
  return parsed !== undefined && parsed >= min && parsed <= max;
}

/**
 * The problems of a format's setup numbers, in reading order: required numbers present and positive, an optional time
 * cap positive when given, rounds 1-50, rests 0-600 s. A rest between rounds is only checked while it applies.
 */
export function setupIssues(format: WorkoutFormat, fields: FormatFieldValues, restBetweenExercises = ''): SetupIssue[] {
  const issues: SetupIssue[] = [];
  for (const spec of FORMAT_FIELDS[format]) {
    const value = fields[spec.id];
    if (spec.optional && value.trim() === '') {
      continue;
    }
    if (spec.id === 'timeCap' && spec.optional) {
      const cap = parseNumber(value);
      if (cap === undefined || cap < 0.1 || cap > MAX_FIELD_VALUE) {
        issues.push({ field: spec.id, kind: 'timeCap' });
      }
      continue;
    }
    const valid = spec.unit === 'min' ? (parseNumber(value) ?? 0) >= 0.1 && (parseNumber(value) ?? 0) <= MAX_FIELD_VALUE : validInteger(value, 1, MAX_FIELD_VALUE);
    if (!valid) {
      issues.push({ field: spec.id, kind: 'invalid' });
    }
  }
  if (usesRounds(format) && fields.rounds.trim() !== '' && !validInteger(fields.rounds, MIN_ROUNDS, MAX_ROUNDS)) {
    issues.push({ field: 'rounds', kind: 'rounds' });
  }
  if (hasRoundRest(format, fields) && fields.restBetweenRounds.trim() !== '' && !validInteger(fields.restBetweenRounds, 0, MAX_REST_SECONDS)) {
    issues.push({ field: 'restBetweenRounds', kind: 'rest' });
  }
  if (format === WorkoutFormat.Standard && restBetweenExercises.trim() !== '' && !validInteger(restBetweenExercises, 0, MAX_REST_SECONDS)) {
    issues.push({ field: 'restBetweenExercises', kind: 'rest' });
  }
  return issues;
}

/** The message key of a setup issue for a screen whose own "invalid number" message is `invalidKey`. */
export function setupIssueMessageKey(issue: SetupIssue, invalidKey: string): string {
  switch (issue.kind) {
    case 'rounds':
      return 'workoutsPage.setup.validation.rounds';
    case 'timeCap':
      return 'workoutsPage.setup.validation.timeCap';
    case 'rest':
      return 'workoutsPage.setup.validation.rest';
    default:
      return invalidKey;
  }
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
      restBetweenRounds: z.string(),
    }),
    scoring: z.enum(WorkoutScoring).nullable(),
    restBetweenExercises: z.string(),
  })
  .superRefine((values, context) => {
    for (const issue of setupIssues(values.format, values.fields, values.restBetweenExercises)) {
      context.addIssue({
        code: 'custom',
        path: issue.field === 'restBetweenExercises' ? ['restBetweenExercises'] : ['fields', issue.field],
        message: setupIssueMessageKey(issue, 'workoutsPage.drawer.validation.fieldInvalid'),
      });
    }
  });

/**
 * The format's `WodConfig`, or undefined when it holds nothing. An empty optional number (time cap, rounds, rest
 * between rounds) is left out, and a null scoring is never replaced by the format's default. Call only on values that
 * passed validation.
 */
export function buildWodConfig(format: WorkoutFormat, fields: FormatFieldValues, scoring: WorkoutScoring | null): WodConfig | undefined {
  const config: WodConfig = {};
  for (const spec of FORMAT_FIELDS[format]) {
    const typed = parseNumber(fields[spec.id]) ?? (spec.optional ? undefined : spec.defaultValue);
    if (typed !== undefined) {
      config[spec.configKey] = spec.unit === 'min' ? Math.round(typed * 60) : typed;
    }
  }
  if (usesRounds(format)) {
    const rounds = parseInteger(fields.rounds);
    if (rounds !== undefined) {
      config.totalRounds = rounds;
    }
    const rest = parseInteger(fields.restBetweenRounds);
    if (rest !== undefined && hasRoundRest(format, fields)) {
      config.restBetweenRoundsSeconds = rest;
    }
  }
  if (scoring !== null && SCORING_OPTIONS[format].includes(scoring)) {
    config.scoring = scoring;
  }
  return Object.keys(config).length === 0 ? undefined : config;
}

/** The create request for the drawer's values. A format with no numbers and no scoring sends no config. */
export function buildCreateRequest(values: WorkoutFormValues): CreateWorkoutTemplateRequest {
  const notes = values.notes.trim();
  const betweenExercises = values.format === WorkoutFormat.Standard ? parseInteger(values.restBetweenExercises) : undefined;
  return {
    name: values.name.trim(),
    notes: notes === '' ? undefined : notes,
    defaultFormat: values.format,
    defaultFormatConfig: buildWodConfig(values.format, values.fields, values.scoring),
    restBetweenExercisesSeconds: betweenExercises,
    visibility: values.visibility,
  };
}

/**
 * "4 exercises · 14 sets" for Sets & reps; the round formats name their rounds instead ("5 exercises · 3 rounds"),
 * since they plan one target per step and the server's set sum is not a number of sets. AMRAP has no fixed rounds.
 */
export function workoutMeta(workout: WorkoutTemplateListItem, t: TFunction): string {
  const exercises = t('workoutsPage.meta.exercises', { count: workout.exerciseCount ?? 0 });
  const format = workout.format ?? WorkoutFormat.Standard;
  const storedRounds = workout.formatConfig?.totalRounds ?? 0;

  if (format === WorkoutFormat.Standard) {
    const rounds = roundsCount(format, { rounds: String(storedRounds || '') });
    // A circuit plans one set per exercise per round, so the server's once-over sum is multiplied by the rounds,
    // the same rule as the editor's Info tab (`summarize`).
    const sets = (workout.totalSetCount ?? 0) * (isCircuit(format, { rounds: String(rounds) }) ? rounds : 1);
    return sets > 0 ? `${exercises} · ${t('workoutsPage.meta.sets', { count: sets })}` : exercises;
  }
  const rounds = format === WorkoutFormat.AMRAP ? 0 : storedRounds;
  // A one-round For time workout runs its steps once: the round count says nothing there.
  const showsRounds = format === WorkoutFormat.ForTime ? rounds >= 2 : rounds >= 1;
  return showsRounds ? `${exercises} · ${t('workoutsPage.meta.rounds', { count: rounds })}` : exercises;
}

export function minutes(seconds: number): number {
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

/**
 * The chip text of a saved workout, short form: the format's name plus its headline numbers, e.g. "AMRAP · 12 min" or
 * "For time · 3 rounds · cap 8 min". One round is not mentioned.
 */
export function formatSummary(item: Pick<WorkoutTemplateListItem, 'format' | 'formatConfig'>, t: TFunction): string {
  const format = item.format ?? WorkoutFormat.Standard;
  const name = t(FORMAT_NAME_KEYS[format]);
  const config = item.formatConfig;
  if (format === WorkoutFormat.AMRAP && config?.timeCapSeconds) {
    return t('workoutsPage.summary.minutes', { name, minutes: minutes(config.timeCapSeconds) });
  }
  if (usesRounds(format)) {
    const parts = [name];
    if ((config?.totalRounds ?? 0) >= 2) {
      parts.push(t('workoutsPage.setup.summary.rounds', { count: config?.totalRounds }));
    }
    if (config?.timeCapSeconds) {
      parts.push(t('workoutsPage.setup.summary.cap', { minutes: minutes(config.timeCapSeconds) }));
    }
    return parts.join(' · ');
  }
  const total = totalMinutes(format, config);
  return total === undefined ? name : t('workoutsPage.summary.minutes', { name, minutes: total });
}
