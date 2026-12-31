/**
 * The workout editor's draft and every pure operation on it: building a draft from a saved workout, editing
 * exercises, sets, supersets and EMOM / Tabata slots, validating, and building the update request. Numbers stay as
 * text in the draft so an empty input stays empty.
 */
import { numberText } from '@/lib/figures';
import {
  LibraryVisibility,
  MovementType,
  SetType,
  WorkoutFormat,
  WorkoutScoring,
  type CreateWorkoutTemplateExerciseRequest,
  type CreateWorkoutTemplateSetRequest,
  type ExerciseSet,
  type SessionExercise,
  type UpdateWorkoutTemplateRequest,
  type WodConfig,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import {
  FORMAT_CAPABILITIES,
  MAX_REST_SECONDS,
  MEASURE_TARGET,
  buildWodConfig,
  fieldsForFormat,
  fieldsFromConfig,
  isCircuit,
  roundsCount,
  scoringAfterSwitch,
  scoringOf,
  setupIssueMessageKey,
  setupIssues,
  type FormatFieldValues,
} from '@/components/training/workouts/workoutFormatModel';
import { presetSetup, type WorkoutPreset } from '@/components/training/workouts/workoutPresets';

export const MAX_NAME_LENGTH = 200;
export const MAX_NOTES_LENGTH = 2000;
export { MAX_REST_SECONDS };
export const MAX_REPS = 1000;
const MAX_FIELD_VALUE = 9999;
const MAX_EXERCISE_NOTE_LENGTH = 1000;
export const MAX_GOAL_LENGTH = 60;
const MAX_RPE = 10;

export interface DraftSet {
  key: string;
  type: SetType;
  reps: string;
  /** Upper bound of a rep range; empty means a single target. */
  repsMax: string;
  weightKg: string;
  rpe: string;
  restSeconds: string;
  durationSeconds: string;
  distanceMeters: string;
}

export interface DraftExercise {
  /** Client-only identity: stable across reorders, unique even when one catalog exercise appears twice. */
  key: string;
  exerciseExternalId: string;
  exerciseName: string;
  notes: string;
  movementType: MovementType;
  /** EMOM minutes or Tabata rounds (1-based), ascending. */
  slots: number[];
  /** Exercises sharing a number form one superset; null means none. */
  supersetGroup: number | null;
  /** Tabata goal, free text such as "Max reps"; empty means none. */
  goal: string;
  sets: DraftSet[];
  /** Carried through unedited, so a save does not drop what the editor has no control for. */
  restSeconds?: number;
  format?: WorkoutFormat;
  formatConfig?: WodConfig;
}

export interface WorkoutDraft {
  name: string;
  notes: string;
  format: WorkoutFormat;
  visibility: LibraryVisibility;
  fields: FormatFieldValues;
  /** What the client records; null keeps the format's default and is never sent. */
  scoring: WorkoutScoring | null;
  restBetweenSets: string;
  restBetweenExercises: string;
  exercises: DraftExercise[];
}

let keyCounter = 0;
/** A fresh client key. */
export function newKey(prefix: string): string {
  keyCounter += 1;
  return `${prefix}${keyCounter}`;
}

/** The field text of a saved number; the API sends JSON null for unset numbers despite the generated types. */
function text(value: number | null | undefined): string {
  return value === undefined || value === null ? '' : numberText(value);
}

function enumValue<T extends string>(values: Record<string, T>, candidate: unknown, fallback: T): T {
  return Object.values(values).find((value) => value === candidate) ?? fallback;
}

function draftSetFrom(set: ExerciseSet): DraftSet {
  return {
    key: newKey('s'),
    type: enumValue(SetType, set.type, SetType.Normal),
    reps: text(set.reps),
    repsMax: text(set.repsMax),
    weightKg: text(set.weightKg),
    rpe: text(set.rpe),
    restSeconds: text(set.restSeconds),
    durationSeconds: text(set.durationSeconds),
    distanceMeters: text(set.distanceMeters),
  };
}

function draftExerciseFrom(exercise: SessionExercise): DraftExercise {
  return {
    key: newKey('x'),
    exerciseExternalId: exercise.exerciseExternalId ?? '',
    exerciseName: exercise.exerciseName ?? '',
    notes: exercise.notes ?? '',
    movementType: enumValue(MovementType, exercise.movementType, MovementType.Reps),
    slots: [...(exercise.slots ?? [])].sort((a, b) => a - b),
    supersetGroup: exercise.supersetGroup ?? null,
    goal: exercise.goal ?? '',
    sets: (exercise.sets ?? []).map(draftSetFrom),
    restSeconds: exercise.restSeconds,
    format: exercise.format,
    formatConfig: exercise.formatConfig,
  };
}

/** The draft a saved workout opens as; supersets and slots are repaired to what the editor can show. */
export function draftFromResponse(response: WorkoutTemplateResponse): WorkoutDraft {
  const format = enumValue(WorkoutFormat, response.defaultFormat, WorkoutFormat.Standard);
  const ordered = [...(response.defaultExercises ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return {
    name: response.name ?? '',
    notes: response.notes ?? '',
    format,
    visibility: response.visibility ?? LibraryVisibility.Private,
    fields: fieldsFromConfig(format, response.defaultFormatConfig),
    scoring: scoringOf(response.defaultFormatConfig),
    restBetweenSets: text(response.restBetweenSetsSeconds),
    restBetweenExercises: text(response.restBetweenExercisesSeconds),
    exercises: repairSupersets(ordered.map(draftExerciseFrom)),
  };
}

/** What the exercise rows need to mark a copy and offer "Save as my exercise". Absent for a read-only viewer. */
export interface CopyControl {
  /** Row `exerciseExternalId` values that are copies, not library exercises. */
  copyIds: ReadonlySet<string>;
  /** The save relinks rows and bumps the workout's version, so it waits for unsaved edits to be saved or dropped. */
  saveBlocked: boolean;
  /** The copy whose save is in flight, if any. */
  savingCopyId: string | null;
  onSave: (copyId: string) => void;
}

/** The ids of the exercise copies a workout holds; the server sends them to the owner only. */
export function copyIdsOf(response: Pick<WorkoutTemplateResponse, 'exerciseCopies'>): Set<string> {
  const ids = new Set<string>();
  for (const copy of response.exerciseCopies ?? []) {
    if (copy.copyId) {
      ids.add(copy.copyId);
    }
  }
  return ids;
}

/** What dirty-checking compares: the draft without its client-only keys. */
export function draftSignature(draft: WorkoutDraft): string {
  return JSON.stringify(draft, (key, value: unknown) => (key === 'key' ? undefined : value));
}

// --- Editing -----------------------------------------------------------------------------------------------

/** Moves one item of a list from `from` to `to`. */
export function arrayMove<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) {
    return next;
  }
  next.splice(to, 0, moved);
  return next;
}

/**
 * Makes supersets valid: a group is a run of two or more adjacent exercises; a lone member leaves its group, a group
 * split by a move becomes two groups, and the survivors are numbered 1..n in list order.
 */
export function repairSupersets(exercises: readonly DraftExercise[]): DraftExercise[] {
  const result: DraftExercise[] = [];
  let next = 1;
  let index = 0;
  while (index < exercises.length) {
    const group = exercises[index]?.supersetGroup ?? null;
    let end = index + 1;
    while (group !== null && end < exercises.length && exercises[end]?.supersetGroup === group) {
      end += 1;
    }
    const run = exercises.slice(index, end);
    const keep = group !== null && run.length >= 2;
    const number = keep ? next++ : null;
    for (const exercise of run) {
      result.push(exercise.supersetGroup === number ? exercise : { ...exercise, supersetGroup: number });
    }
    index = end;
  }
  return result;
}

/** Joins the exercise at `index` to the one above it, starting a superset when that one is alone. */
export function linkWithPrevious(exercises: readonly DraftExercise[], index: number): DraftExercise[] {
  const previous = exercises[index - 1];
  const current = exercises[index];
  if (!previous || !current) {
    return [...exercises];
  }
  const taken = exercises.reduce((max, exercise) => Math.max(max, exercise.supersetGroup ?? 0), 0);
  const group = previous.supersetGroup ?? taken + 1;
  return repairSupersets(
    exercises.map((exercise) => (exercise === previous || exercise === current ? { ...exercise, supersetGroup: group } : exercise)),
  );
}

/** Takes the exercise at `index` out of its superset; a group left with fewer than two members dissolves. */
export function unlinkExercise(exercises: readonly DraftExercise[], index: number): DraftExercise[] {
  return repairSupersets(exercises.map((exercise, at) => (at === index ? { ...exercise, supersetGroup: null } : exercise)));
}

function blankSet(): DraftSet {
  return {
    key: newKey('s'),
    type: SetType.Normal,
    reps: '',
    repsMax: '',
    weightKg: '',
    rpe: '',
    restSeconds: '',
    durationSeconds: '',
    distanceMeters: '',
  };
}

/** The format's rule for a new exercise's sets: a table for Sets & reps, one target for the rest, none for Tabata. */
export function defaultSets(format: WorkoutFormat): DraftSet[] {
  const set = (): DraftSet => ({ ...blankSet(), reps: '10' });
  if (format === WorkoutFormat.Standard) {
    return [set(), set(), set()];
  }
  return format === WorkoutFormat.Tabata ? [] : [set()];
}

export interface ExerciseRef {
  exerciseId: string;
  name: string;
}

/** The draft with a library exercise added at `at` (the end by default). */
export function addExercise(draft: WorkoutDraft, ref: ExerciseRef, at: number = draft.exercises.length): WorkoutDraft {
  const exercise: DraftExercise = {
    key: newKey('x'),
    exerciseExternalId: ref.exerciseId,
    exerciseName: ref.name,
    notes: '',
    movementType: MovementType.Reps,
    slots: [],
    supersetGroup: null,
    goal: '',
    // A circuit exercise is one target per round, not a table of sets.
    sets: isCircuitDraft(draft) ? defaultSets(draft.format).slice(0, 1) : defaultSets(draft.format),
  };
  const index = Math.min(Math.max(at, 0), draft.exercises.length);
  const exercises = [...draft.exercises.slice(0, index), exercise, ...draft.exercises.slice(index)];
  return { ...draft, exercises: repairSupersets(exercises) };
}

export function removeExercise(draft: WorkoutDraft, key: string): WorkoutDraft {
  return { ...draft, exercises: repairSupersets(draft.exercises.filter((exercise) => exercise.key !== key)) };
}

/** The draft with the exercise at `from` moved to `to`. */
export function moveExercise(draft: WorkoutDraft, from: number, to: number): WorkoutDraft {
  if (from === to || from < 0 || to < 0 || from >= draft.exercises.length || to >= draft.exercises.length) {
    return draft;
  }
  return { ...draft, exercises: repairSupersets(arrayMove(draft.exercises, from, to)) };
}

export function patchExercise(draft: WorkoutDraft, key: string, patch: Partial<DraftExercise>): WorkoutDraft {
  return { ...draft, exercises: draft.exercises.map((exercise) => (exercise.key === key ? { ...exercise, ...patch } : exercise)) };
}

export function patchSet(draft: WorkoutDraft, exerciseKey: string, setKey: string, patch: Partial<DraftSet>): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((exercise) =>
      exercise.key === exerciseKey
        ? { ...exercise, sets: exercise.sets.map((set) => (set.key === setKey ? { ...set, ...patch } : set)) }
        : exercise,
    ),
  };
}

/** Sets the one target of a single-target format, creating the set when the exercise has none. */
export function patchTarget(draft: WorkoutDraft, exerciseKey: string, patch: Partial<DraftSet>): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((exercise) => {
      if (exercise.key !== exerciseKey) {
        return exercise;
      }
      const [first = blankSet(), ...rest] = exercise.sets;
      return { ...exercise, sets: [{ ...first, ...patch }, ...rest] };
    }),
  };
}

/** A new set after the last one, starting from the last one's numbers. */
export function addSet(draft: WorkoutDraft, exerciseKey: string): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((exercise) => {
      if (exercise.key !== exerciseKey) {
        return exercise;
      }
      const last = exercise.sets[exercise.sets.length - 1] ?? { ...blankSet(), reps: '10' };
      return { ...exercise, sets: [...exercise.sets, { ...last, key: newKey('s'), type: SetType.Normal }] };
    }),
  };
}

export function removeSet(draft: WorkoutDraft, exerciseKey: string, setKey: string): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((exercise) =>
      exercise.key === exerciseKey ? { ...exercise, sets: exercise.sets.filter((set) => set.key !== setKey) } : exercise,
    ),
  };
}

/** The format's total rounds (EMOM minutes, Tabata rounds), or 0 when the field is not a valid number. */
export function totalRoundsOf(draft: Pick<WorkoutDraft, 'format' | 'fields'>): number {
  if (!FORMAT_CAPABILITIES[draft.format].slots) {
    return 0;
  }
  const value = Number(draft.fields.rounds);
  return Number.isInteger(value) && value > 0 ? value : 0;
}

/** The exercise that runs in `slot`, or undefined for a rest minute / round. */
export function slotOwner(exercises: readonly DraftExercise[], slot: number): DraftExercise | undefined {
  return exercises.find((exercise) => exercise.slots.includes(slot));
}

/**
 * Toggles one minute / round on an exercise. A slot another exercise holds is refused (the draft is returned
 * unchanged): one exercise per minute.
 */
export function toggleSlot(draft: WorkoutDraft, exerciseKey: string, slot: number): WorkoutDraft {
  const owner = slotOwner(draft.exercises, slot);
  if (owner && owner.key !== exerciseKey) {
    return draft;
  }
  if (slot < 1 || slot > totalRoundsOf(draft)) {
    return draft;
  }
  return {
    ...draft,
    exercises: draft.exercises.map((exercise) => {
      if (exercise.key !== exerciseKey) {
        return exercise;
      }
      const slots = exercise.slots.includes(slot) ? exercise.slots.filter((value) => value !== slot) : [...exercise.slots, slot];
      return { ...exercise, slots: slots.sort((a, b) => a - b) };
    }),
  };
}

/** Drops the slots that lie beyond the format's total rounds. */
export function pruneSlots(draft: WorkoutDraft): WorkoutDraft {
  const total = totalRoundsOf(draft);
  return { ...draft, exercises: draft.exercises.map((exercise) => ({ ...exercise, slots: exercise.slots.filter((slot) => slot <= total) })) };
}

/** Whether the draft is a Sets & reps circuit: 2 or more rounds, one target per exercise per round. */
export function isCircuitDraft(draft: Pick<WorkoutDraft, 'format' | 'fields'>): boolean {
  return isCircuit(draft.format, draft.fields);
}

/** Whether an exercise plans a table of sets: Sets & reps with a single round. */
export function plansSets(draft: Pick<WorkoutDraft, 'format' | 'fields'>): boolean {
  return FORMAT_CAPABILITIES[draft.format].multiSet && !isCircuitDraft(draft);
}

/**
 * Makes a circuit valid: each exercise keeps its first set as its target per round, and rest between sets goes (the
 * rest between rounds replaces it). A draft that is not a circuit is returned unchanged, so going back to one round
 * invents no sets.
 */
export function enforceCircuit(draft: WorkoutDraft): WorkoutDraft {
  if (!isCircuitDraft(draft)) {
    return draft;
  }
  const collapsed = draft.exercises.some((exercise) => exercise.sets.length > 1);
  if (!collapsed && draft.restBetweenSets === '') {
    return draft;
  }
  return {
    ...draft,
    restBetweenSets: '',
    exercises: collapsed
      ? draft.exercises.map((exercise) => (exercise.sets.length > 1 ? { ...exercise, sets: exercise.sets.slice(0, 1) } : exercise))
      : draft.exercises,
  };
}

/** Edits one of the format's number fields; a shorter EMOM / Tabata drops the slots beyond its end, a circuit its extra sets. */
export function setFormatField(draft: WorkoutDraft, id: keyof FormatFieldValues, value: string): WorkoutDraft {
  return enforceCircuit(pruneSlots({ ...draft, fields: { ...draft.fields, [id]: value } }));
}

/** Sets what the client records; null goes back to the format's default. */
export function setScoring(draft: WorkoutDraft, scoring: WorkoutScoring | null): WorkoutDraft {
  return { ...draft, scoring };
}

/**
 * Switches the format: the new format's default numbers, and every field it does not allow is cleared, so a save
 * never sends one (rest defaults and supersets are Sets & reps only, slots EMOM and Tabata only). What the client
 * records is kept only where the new format allows it.
 */
export function switchFormat(draft: WorkoutDraft, format: WorkoutFormat): WorkoutDraft {
  if (format === draft.format) {
    return draft;
  }
  const capabilities = FORMAT_CAPABILITIES[format];
  const keepsMeasure = format === WorkoutFormat.Standard || format === WorkoutFormat.ForTime;
  const exercises = draft.exercises.map((exercise) => ({
    ...exercise,
    slots: capabilities.slots ? exercise.slots : [],
    supersetGroup: capabilities.supersets ? exercise.supersetGroup : null,
    movementType: keepsMeasure ? exercise.movementType : MovementType.Reps,
    goal: format === WorkoutFormat.Tabata ? exercise.goal : '',
  }));
  return pruneSlots({
    ...draft,
    format,
    fields: fieldsForFormat(format),
    scoring: scoringAfterSwitch(format, draft.scoring),
    restBetweenSets: capabilities.restDefaults ? draft.restBetweenSets : '',
    restBetweenExercises: capabilities.restDefaults ? draft.restBetweenExercises : '',
    exercises: repairSupersets(exercises),
  });
}

/** Applies a preset: its format, numbers, rest between exercises and what the client records. Exercises stay. */
export function applyPreset(draft: WorkoutDraft, preset: WorkoutPreset): WorkoutDraft {
  const setup = presetSetup(preset);
  const switched = switchFormat(draft, setup.format);
  return enforceCircuit(
    pruneSlots({
      ...switched,
      fields: setup.fields,
      scoring: setup.scoring,
      restBetweenExercises: FORMAT_CAPABILITIES[setup.format].restDefaults ? setup.restBetweenExercises : '',
    }),
  );
}

// --- Validation --------------------------------------------------------------------------------------------

export interface DraftIssue {
  /** Which input is wrong: see `setPath` and the plain field names. */
  path: string;
  /** i18n key of the message. */
  messageKey: string;
}

/** The `path` of one input of a set. */
export function setPath(exerciseKey: string, setKey: string, field: keyof DraftSet): string {
  return `set:${exerciseKey}:${setKey}:${field}`;
}

function isInteger(value: string, min: number, max: number): boolean {
  return /^\d+$/.test(value.trim()) && Number(value) >= min && Number(value) <= max;
}

function isDecimal(value: string, min: number, max: number): boolean {
  const trimmed = value.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(trimmed) && Number(trimmed) >= min && Number(trimmed) <= max;
}

function numberOrUndefined(value: string): number | undefined {
  const trimmed = value.trim().replace(',', '.');
  return trimmed === '' ? undefined : Number(trimmed);
}

const V = 'workoutsPage.editor.validation';

/** The problems of one set, by field. */
export function setIssues(exercise: DraftExercise, set: DraftSet): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const add = (field: keyof DraftSet, messageKey: string) =>
    issues.push({ path: setPath(exercise.key, set.key, field), messageKey: `${V}.${messageKey}` });
  const target = MEASURE_TARGET[exercise.movementType];
  if (set.reps.trim() !== '' && !isInteger(set.reps, 1, MAX_REPS)) add('reps', 'reps');
  if (set.repsMax.trim() !== '') {
    if (!isInteger(set.repsMax, 1, MAX_REPS)) {
      add('repsMax', 'reps');
    } else if (!isInteger(set.reps, 1, MAX_REPS) || Number(set.repsMax) <= Number(set.reps)) {
      add('repsMax', 'repsMax');
    }
  }
  if (target === 'durationSeconds' && set.durationSeconds.trim() !== '' && !isInteger(set.durationSeconds, 1, MAX_FIELD_VALUE)) add('durationSeconds', 'positive');
  if (target === 'distanceMeters' && set.distanceMeters.trim() !== '' && !isInteger(set.distanceMeters, 1, MAX_FIELD_VALUE)) add('distanceMeters', 'positive');
  if (set.weightKg.trim() !== '' && !isDecimal(set.weightKg, 0, MAX_FIELD_VALUE)) add('weightKg', 'weight');
  if (set.rpe.trim() !== '' && !isDecimal(set.rpe, 1, MAX_RPE)) add('rpe', 'rpe');
  if (set.restSeconds.trim() !== '' && !isInteger(set.restSeconds, 0, MAX_REST_SECONDS)) add('restSeconds', 'rest');
  return issues;
}

/** Every problem a save would be refused for, in reading order; empty means the draft can be sent. */
export function validateDraft(draft: WorkoutDraft): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const name = draft.name.trim();
  if (name === '') issues.push({ path: 'name', messageKey: `${V}.nameRequired` });
  else if (name.length > MAX_NAME_LENGTH) issues.push({ path: 'name', messageKey: `${V}.nameTooLong` });
  if (draft.notes.length > MAX_NOTES_LENGTH) issues.push({ path: 'notes', messageKey: `${V}.notesTooLong` });
  const capabilities = FORMAT_CAPABILITIES[draft.format];
  for (const issue of setupIssues(draft.format, draft.fields)) {
    issues.push({ path: `field:${issue.field}`, messageKey: setupIssueMessageKey(issue, `${V}.fieldInvalid`) });
  }
  if (capabilities.restDefaults) {
    if (draft.restBetweenSets.trim() !== '' && !isInteger(draft.restBetweenSets, 0, MAX_REST_SECONDS)) {
      issues.push({ path: 'restBetweenSets', messageKey: `${V}.rest` });
    }
    if (draft.restBetweenExercises.trim() !== '' && !isInteger(draft.restBetweenExercises, 0, MAX_REST_SECONDS)) {
      issues.push({ path: 'restBetweenExercises', messageKey: `${V}.rest` });
    }
  }
  for (const exercise of draft.exercises) {
    if (exercise.notes.length > MAX_EXERCISE_NOTE_LENGTH) {
      issues.push({ path: `note:${exercise.key}`, messageKey: `${V}.exerciseNoteTooLong` });
    }
    if (draft.format === WorkoutFormat.Tabata && exercise.goal.trim().length > MAX_GOAL_LENGTH) {
      issues.push({ path: `goal:${exercise.key}`, messageKey: `${V}.goalTooLong` });
    }
    const sent = plansSets(draft) ? exercise.sets : exercise.sets.slice(0, 1);
    for (const set of sent) {
      issues.push(...setIssues(exercise, set));
    }
  }
  return issues;
}

// --- Request -----------------------------------------------------------------------------------------------

/**
 * The format's `WodConfig` from the typed fields. Minutes become seconds. An empty optional number is left out and a
 * null scoring stays null, so an old workout saved untouched sends the config it came with.
 */
export function buildConfig(format: WorkoutFormat, fields: FormatFieldValues, scoring: WorkoutScoring | null = null): WodConfig | undefined {
  return buildWodConfig(format, fields, scoring);
}

/** One set; only the target field of the exercise's measure is sent, never a hidden leftover from another measure. */
function buildSet(set: DraftSet, index: number, movementType: MovementType): CreateWorkoutTemplateSetRequest {
  const target = MEASURE_TARGET[movementType];
  return {
    setNumber: index + 1,
    type: set.type,
    reps: target === 'reps' ? numberOrUndefined(set.reps) : undefined,
    repsMax: target === 'reps' ? numberOrUndefined(set.repsMax) : undefined,
    weightKg: numberOrUndefined(set.weightKg),
    durationSeconds: target === 'durationSeconds' ? numberOrUndefined(set.durationSeconds) : undefined,
    rpe: numberOrUndefined(set.rpe),
    distanceMeters: target === 'distanceMeters' ? numberOrUndefined(set.distanceMeters) : undefined,
    restSeconds: numberOrUndefined(set.restSeconds),
  };
}

/**
 * The update request for a valid draft. Fields the format does not allow are left out: the rest defaults and
 * `supersetGroup` unless Sets & reps, `slots` unless EMOM or Tabata. Order is numbered 1..n and supersets are
 * repaired, so the backend's ordering and adjacency rules hold by construction.
 */
export function buildUpdateRequest(draft: WorkoutDraft, version: number): UpdateWorkoutTemplateRequest {
  const capabilities = FORMAT_CAPABILITIES[draft.format];
  const circuit = isCircuitDraft(draft);
  const total = totalRoundsOf(draft);
  const notes = draft.notes.trim();
  const exercises: CreateWorkoutTemplateExerciseRequest[] = repairSupersets(draft.exercises).map((exercise, index) => {
    const note = exercise.notes.trim();
    const request: CreateWorkoutTemplateExerciseRequest = {
      exerciseExternalId: exercise.exerciseExternalId,
      exerciseName: exercise.exerciseName,
      order: index + 1,
      notes: note === '' ? undefined : note,
      restSeconds: exercise.restSeconds,
      movementType: exercise.movementType,
      format: exercise.format,
      formatConfig: exercise.formatConfig,
      sets: (plansSets(draft) ? exercise.sets : exercise.sets.slice(0, 1)).map((set, setIndex) => buildSet(set, setIndex, exercise.movementType)),
    };
    if (capabilities.slots) {
      request.slots = exercise.slots.filter((slot) => slot >= 1 && slot <= total).sort((a, b) => a - b);
    }
    const goal = exercise.goal.trim();
    if (draft.format === WorkoutFormat.Tabata && goal !== '') {
      request.goal = goal;
    }
    if (capabilities.supersets && exercise.supersetGroup !== null) {
      request.supersetGroup = exercise.supersetGroup;
    }
    return request;
  });
  return {
    name: draft.name.trim(),
    notes: notes === '' ? undefined : notes,
    defaultFormat: draft.format,
    defaultFormatConfig: buildConfig(draft.format, draft.fields, draft.scoring),
    // A circuit's rest between rounds replaces rest between sets, which the server refuses there.
    restBetweenSetsSeconds: capabilities.restDefaults && !circuit ? numberOrUndefined(draft.restBetweenSets) : undefined,
    restBetweenExercisesSeconds: capabilities.restDefaults ? numberOrUndefined(draft.restBetweenExercises) : undefined,
    defaultExercises: exercises,
    version,
    visibility: draft.visibility,
  };
}

// --- Summary -----------------------------------------------------------------------------------------------

export interface DraftSummary {
  exercises: number;
  /** Sets & reps: the planned sets, or for a circuit one per exercise per round. */
  sets: number;
  /** Rounds of a Sets & reps or For time workout; 1 for the other formats. */
  rounds: number;
  supersets: number;
  /** Reps in one round / across the steps, for the formats that count them. */
  reps: number;
  distanceMeters: number;
  /** EMOM minutes (or Tabata rounds) that have an exercise. */
  workSlots: number;
  totalSlots: number;
}

/** The numbers the Workout info summary card shows. */
export function summarize(draft: WorkoutDraft): DraftSummary {
  const total = totalRoundsOf(draft);
  const owned = new Set<number>();
  for (const exercise of draft.exercises) {
    for (const slot of exercise.slots) {
      if (slot >= 1 && slot <= total) owned.add(slot);
    }
  }
  const multiSet = plansSets(draft);
  const rounds = roundsCount(draft.format, draft.fields);
  let reps = 0;
  let distance = 0;
  let sets = 0;
  for (const exercise of draft.exercises) {
    const counted = multiSet ? exercise.sets : exercise.sets.slice(0, 1);
    sets += isCircuitDraft(draft) ? rounds : counted.length;
    const first = exercise.sets[0];
    if (!first) continue;
    if (MEASURE_TARGET[exercise.movementType] === 'reps') reps += Number(first.reps) || 0;
    if (MEASURE_TARGET[exercise.movementType] === 'distanceMeters') distance += Number(first.distanceMeters) || 0;
  }
  const groups = new Set(draft.exercises.map((exercise) => exercise.supersetGroup).filter((group) => group !== null));
  return {
    exercises: draft.exercises.length,
    sets,
    rounds,
    supersets: groups.size,
    reps,
    distanceMeters: distance,
    workSlots: owned.size,
    totalSlots: total,
  };
}

const SECONDS_PER_REP = 3;
const SECONDS_PER_METER = 0.25;

/**
 * A rough run time of a circuit in minutes: each round is its exercises' work plus the rest between exercises, with the
 * rest between rounds after every round but the last. Reps count 3 s, a distance 0.25 s per meter; a timed target is
 * its own length.
 */
export function circuitMinutes(draft: WorkoutDraft): number {
  const rounds = roundsCount(draft.format, draft.fields);
  let work = 0;
  for (const exercise of draft.exercises) {
    const first = exercise.sets[0];
    const target = MEASURE_TARGET[exercise.movementType];
    if (!first) continue;
    if (target === 'reps') work += (Number(first.reps) || 0) * SECONDS_PER_REP;
    else if (target === 'durationSeconds') work += Number(first.durationSeconds) || 0;
    else work += (Number(first.distanceMeters) || 0) * SECONDS_PER_METER;
  }
  const betweenExercises = Number(draft.restBetweenExercises) || 0;
  const betweenRounds = Number(draft.fields.restBetweenRounds) || 0;
  const perRound = work + betweenExercises * Math.max(draft.exercises.length - 1, 0);
  return Math.round((perRound * rounds + betweenRounds * (rounds - 1)) / 60);
}
