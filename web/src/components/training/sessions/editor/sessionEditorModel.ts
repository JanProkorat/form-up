/**
 * The session editor's draft and every pure operation on it: building a draft from a saved session, copying a library
 * workout or exercise in as a lettered block, reordering, undo/redo, validating and building the update request.
 * Numbers stay as text in the draft so an empty input stays empty.
 */
import { numberText } from '@/lib/figures';
import {
  ExerciseDifficulty,
  LibraryVisibility,
  MovementType,
  type MuscleGroup,
  SetType,
  WorkoutFormat,
  type ExerciseSet,
  type LocalizedNames,
  type SessionExercise,
  type SessionTemplateDetailResponse,
  type TrainingWorkout,
  type UpdateSessionTemplateRequest,
  type WodConfig,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import {
  defaultSets,
  newKey,
  validateDraft,
  type DraftExercise,
  type DraftIssue,
  type DraftSet,
  type ExerciseRef,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { FORMAT_CAPABILITIES, MEASURE_TARGET, fieldsFromConfig, scoringOf } from '@/components/training/workouts/workoutFormatModel';

export const MAX_NAME_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_NOTE_LENGTH = 1000;
export const MAX_UNDO_STEPS = 50;
const DEFAULT_SET_SECONDS = 45;
const DEFAULT_REST_SECONDS = 60;

export type BlockKind = 'workout' | 'exercise';

/**
 * What happens to `slots`, `supersetGroup`, `goal` and `repsMax`. Library sessions (session templates) refuse them,
 * so they are dropped; client plans and training plan templates accept them, so their editors keep them.
 */
export type PlanFields = 'keep' | 'drop';

/** The library workout a block was copied from. */
export interface BlockSource {
  sourceWorkoutId: string;
  sourceWorkoutName: string;
  /** From the saved session only: a block added in this editing session has none until it is saved. */
  isChanged: boolean;
}

export interface SessionBlock {
  /** Client-only identity: stable across reorders, the drag id. */
  key: string;
  kind: BlockKind;
  /** The block's `workoutId` within the session (workout blocks only; a new block gets a fresh GUID). */
  workoutId: string;
  name: string;
  /** The workout's own note, carried through unedited. */
  notes: string;
  format: WorkoutFormat;
  /** Carried through unedited, so a save does not round the numbers through minutes. */
  formatConfig: WodConfig | undefined;
  source: BlockSource | null;
  exercises: DraftExercise[];
}

export interface SessionDraft {
  name: string;
  description: string;
  /** The coach's note on the whole session. */
  notes: string;
  difficulty: ExerciseDifficulty;
  /** The coach's duration override in minutes as typed; empty means "worked out from the blocks". */
  estimatedMinutes: string;
  visibility: LibraryVisibility;
  localizedNames: LocalizedNames | undefined;
  format: WorkoutFormat;
  formatConfig: WodConfig | undefined;
  blocks: SessionBlock[];
}

// --- Narrowing ---------------------------------------------------------------------------------------------

/** The `WorkoutFormat` a loosely typed value names, or undefined. */
export function toWorkoutFormat(value: unknown): WorkoutFormat | undefined {
  return Object.values(WorkoutFormat).find((format) => format === value);
}

function toEnum<T extends string>(values: Record<string, T>, candidate: unknown, fallback: T): T {
  return Object.values(values).find((value) => value === candidate) ?? fallback;
}

/** The field text of a saved number; the API sends JSON null for unset numbers despite the generated types. */
function text(value: number | null | undefined): string {
  return value === undefined || value === null ? '' : numberText(value);
}

function numberOrUndefined(value: string): number | undefined {
  const trimmed = value.trim().replace(',', '.');
  return trimmed === '' ? undefined : Number(trimmed);
}

/** A fresh GUID for a new block. */
export function newGuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

// --- Building blocks ---------------------------------------------------------------------------------------

/** A draft set. A dropped rep range leaves the lower bound as the single target. */
function draftSetFrom(set: ExerciseSet, planFields: PlanFields): DraftSet {
  return {
    key: newKey('s'),
    type: toEnum(SetType, set.type, SetType.Normal),
    reps: text(set.reps),
    repsMax: planFields === 'keep' ? text(set.repsMax) : '',
    weightKg: text(set.weightKg),
    rpe: text(set.rpe),
    restSeconds: text(set.restSeconds),
    durationSeconds: text(set.durationSeconds),
    distanceMeters: text(set.distanceMeters),
  };
}

/** A draft exercise from a saved one; see {@link PlanFields} for what a copy from a workout carries. */
export function draftExerciseFrom(exercise: SessionExercise, planFields: PlanFields = 'drop'): DraftExercise {
  const keep = planFields === 'keep';
  return {
    key: newKey('x'),
    exerciseExternalId: exercise.exerciseExternalId ?? '',
    exerciseName: exercise.exerciseName ?? '',
    notes: exercise.notes ?? '',
    movementType: toEnum(MovementType, exercise.movementType, MovementType.Reps),
    slots: keep ? [...(exercise.slots ?? [])] : [],
    supersetGroup: keep ? (exercise.supersetGroup ?? null) : null,
    goal: keep ? (exercise.goal ?? '') : '',
    sets: (exercise.sets ?? []).map((set) => draftSetFrom(set, planFields)),
    restSeconds: exercise.restSeconds ?? undefined,
    format: toWorkoutFormat(exercise.format),
    formatConfig: exercise.formatConfig ?? undefined,
  };
}

function byOrder<T extends { order?: number }>(items: readonly T[] | undefined): T[] {
  return [...(items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function blockFromTrainingWorkout(
  workout: TrainingWorkout,
  sessionFormat: WorkoutFormat,
  sessionConfig: WodConfig | undefined,
  source: BlockSource | null,
): SessionBlock {
  const own = toWorkoutFormat(workout.format);
  return {
    key: newKey('b'),
    kind: 'workout',
    workoutId: workout.workoutId ?? newGuid(),
    name: workout.name ?? '',
    notes: workout.notes ?? '',
    format: own ?? sessionFormat,
    formatConfig: own ? (workout.formatConfig ?? undefined) : sessionConfig,
    source,
    exercises: byOrder(workout.exercises).map((exercise) => draftExerciseFrom(exercise)),
  };
}

function blockFromStandalone(exercise: SessionExercise): SessionBlock {
  const draft = draftExerciseFrom(exercise);
  return {
    key: newKey('b'),
    kind: 'exercise',
    workoutId: '',
    name: draft.exerciseName,
    notes: '',
    format: draft.format ?? WorkoutFormat.Standard,
    formatConfig: draft.formatConfig,
    source: null,
    exercises: [draft],
  };
}

/** The draft a saved session opens as: workouts and standalone exercises merged into one lettered order. */
export function draftFromDetail(detail: SessionTemplateDetailResponse): SessionDraft {
  const format = toEnum(WorkoutFormat, detail.format, WorkoutFormat.Standard);
  const formatConfig = detail.formatConfig ?? undefined;
  const sources = new Map<string, NonNullable<SessionTemplateDetailResponse['workoutSources']>[number]>();
  for (const source of detail.workoutSources ?? []) {
    if (source.workoutId) {
      sources.set(source.workoutId, source);
    }
  }
  const entries: { order: number; rank: number; block: SessionBlock }[] = [];
  for (const workout of detail.workouts ?? []) {
    const link = workout.workoutId ? sources.get(workout.workoutId) : undefined;
    const source: BlockSource | null = link?.sourceWorkoutId
      ? { sourceWorkoutId: link.sourceWorkoutId, sourceWorkoutName: link.sourceWorkoutName ?? '', isChanged: link.isChanged === true }
      : null;
    entries.push({ order: workout.order ?? 0, rank: 0, block: blockFromTrainingWorkout(workout, format, formatConfig, source) });
  }
  for (const exercise of detail.standaloneExercises ?? []) {
    entries.push({ order: exercise.order ?? 0, rank: 1, block: blockFromStandalone(exercise) });
  }
  entries.sort((a, b) => a.order - b.order || a.rank - b.rank);
  return {
    name: detail.name ?? '',
    description: detail.description ?? '',
    notes: detail.notes ?? '',
    difficulty: toEnum(ExerciseDifficulty, detail.difficulty, ExerciseDifficulty.Beginner),
    estimatedMinutes: text(detail.estimatedDurationMinutes),
    visibility: detail.visibility ?? LibraryVisibility.Private,
    localizedNames: detail.localizedNames ?? undefined,
    format,
    formatConfig,
    blocks: entries.map((entry) => entry.block),
  };
}

/** A block copied from a library workout, linked to it. The copy is a snapshot: editing it never touches the source. */
export function blockFromWorkout(workout: WorkoutTemplateResponse): SessionBlock {
  const known = toWorkoutFormat(workout.defaultFormat);
  const format = known ?? WorkoutFormat.Standard;
  const sourceWorkoutId = workout.templateId ?? '';
  return {
    key: newKey('b'),
    kind: 'workout',
    workoutId: newGuid(),
    name: workout.name ?? '',
    notes: workout.notes ?? '',
    format,
    // The config of a format name this app does not know is dropped with the name.
    formatConfig: known ? (workout.defaultFormatConfig ?? undefined) : undefined,
    source: sourceWorkoutId ? { sourceWorkoutId, sourceWorkoutName: workout.name ?? '', isChanged: false } : null,
    exercises: byOrder(workout.defaultExercises).map((exercise) => draftExerciseFrom(exercise)),
  };
}

/** A block for one library exercise, planned as three sets of ten like a new row in the workout editor. */
export function blockFromExercise(ref: ExerciseRef): SessionBlock {
  return {
    key: newKey('b'),
    kind: 'exercise',
    workoutId: '',
    name: ref.name,
    notes: '',
    format: WorkoutFormat.Standard,
    formatConfig: undefined,
    source: null,
    exercises: [
      {
        key: newKey('x'),
        exerciseExternalId: ref.exerciseId,
        exerciseName: ref.name,
        notes: '',
        movementType: MovementType.Reps,
        slots: [],
        supersetGroup: null,
        goal: '',
        sets: defaultSets(WorkoutFormat.Standard),
      },
    ],
  };
}

// --- Editing -----------------------------------------------------------------------------------------------

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** A, B, C … Z, AA, AB … */
export function blockLetter(index: number): string {
  let rest = index;
  let letters = '';
  do {
    letters = LETTERS.charAt(rest % 26) + letters;
    rest = Math.floor(rest / 26) - 1;
  } while (rest >= 0);
  return letters;
}

function insertAt<T>(items: readonly T[], item: T, at: number): T[] {
  const index = Math.min(Math.max(at, 0), items.length);
  return [...items.slice(0, index), item, ...items.slice(index)];
}

export function addBlock(draft: SessionDraft, block: SessionBlock, at: number = draft.blocks.length): SessionDraft {
  return { ...draft, blocks: insertAt(draft.blocks, block, at) };
}

export function removeBlock(draft: SessionDraft, key: string): SessionDraft {
  return { ...draft, blocks: draft.blocks.filter((block) => block.key !== key) };
}

/** The draft with the block at `from` moved to `to`. */
export function moveBlock(draft: SessionDraft, from: number, to: number): SessionDraft {
  const { blocks } = draft;
  if (from === to || from < 0 || to < 0 || from >= blocks.length || to >= blocks.length) {
    return draft;
  }
  const next = [...blocks];
  const [moved] = next.splice(from, 1);
  if (!moved) {
    return draft;
  }
  next.splice(to, 0, moved);
  return { ...draft, blocks: next };
}

/** The block's rows as a workout draft, so the workout editor's row, set table and note editors work on it as they are. */
export function blockView(block: SessionBlock): WorkoutDraft {
  return {
    name: block.name,
    notes: block.notes,
    format: block.format,
    visibility: LibraryVisibility.Private,
    fields: fieldsFromConfig(block.format, block.formatConfig),
    scoring: scoringOf(block.formatConfig),
    restBetweenSets: '',
    restBetweenExercises: '',
    exercises: block.exercises,
  };
}

/**
 * Applies a workout-draft edit to one block's rows. A standalone-exercise block whose exercise is removed goes with it.
 * With `planFields` 'drop', slots, supersets and goals stay empty whatever the edit did, so a save can never send them.
 */
export function editBlockRows(
  draft: SessionDraft,
  blockKey: string,
  update: (view: WorkoutDraft) => WorkoutDraft,
  planFields: PlanFields = 'drop',
): SessionDraft {
  const block = draft.blocks.find((candidate) => candidate.key === blockKey);
  if (!block) {
    return draft;
  }
  const view = blockView(block);
  const next = update(view);
  if (next === view || next.exercises === view.exercises) {
    return draft;
  }
  if (block.kind === 'exercise' && next.exercises.length === 0) {
    return removeBlock(draft, blockKey);
  }
  const exercises =
    planFields === 'keep' ? next.exercises : next.exercises.map((exercise) => ({ ...exercise, slots: [], supersetGroup: null, goal: '' }));
  return { ...draft, blocks: draft.blocks.map((candidate) => (candidate.key === blockKey ? { ...candidate, exercises } : candidate)) };
}

// --- Summary and estimate ----------------------------------------------------------------------------------

function sumSeconds(exercises: readonly DraftExercise[]): number {
  let seconds = 0;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      const timed = MEASURE_TARGET[exercise.movementType] === 'durationSeconds' ? numberOrUndefined(set.durationSeconds) : undefined;
      seconds += (timed ?? DEFAULT_SET_SECONDS) + (numberOrUndefined(set.restSeconds) ?? exercise.restSeconds ?? DEFAULT_REST_SECONDS);
    }
  }
  return seconds;
}

/** How long a block takes, in seconds: the format's own numbers when it has them, the sets otherwise. */
export function blockSeconds(block: SessionBlock): number {
  const config = block.formatConfig;
  let configured: number | undefined;
  if (block.format === WorkoutFormat.AMRAP || block.format === WorkoutFormat.ForTime) {
    configured = config?.timeCapSeconds;
  } else if (block.format === WorkoutFormat.EMOM) {
    configured = config?.intervalSeconds !== undefined && config.totalRounds !== undefined ? config.intervalSeconds * config.totalRounds : undefined;
  } else if (block.format === WorkoutFormat.Tabata) {
    configured =
      config?.workSeconds !== undefined && config.restSeconds !== undefined && config.totalRounds !== undefined
        ? (config.workSeconds + config.restSeconds) * config.totalRounds
        : undefined;
  }
  return configured ?? sumSeconds(block.exercises);
}

/** The minutes the backend would work out for these blocks: the blocks' seconds added up, rounded up. */
export function estimateMinutes(blocks: readonly SessionBlock[]): number {
  return Math.ceil(blocks.reduce((total, block) => total + blockSeconds(block), 0) / 60);
}

export function blockMinutes(block: SessionBlock): number {
  return Math.ceil(blockSeconds(block) / 60);
}

export interface SessionSummary {
  blocks: number;
  exercises: number;
  formats: number;
}

export function summarizeSession(draft: SessionDraft): SessionSummary {
  return {
    blocks: draft.blocks.length,
    exercises: draft.blocks.reduce((total, block) => total + block.exercises.length, 0),
    formats: new Set(draft.blocks.map((block) => block.format)).size,
  };
}

/** The muscles one exercise works. */
export interface MuscleSet {
  main: readonly MuscleGroup[];
  also: readonly MuscleGroup[];
}

/** The distinct exercise ids of the draft's rows, in first-seen order. */
export function draftExerciseIds(draft: SessionDraft): string[] {
  const ids = new Set<string>();
  for (const block of draft.blocks) {
    for (const exercise of block.exercises) {
      if (exercise.exerciseExternalId) {
        ids.add(exercise.exerciseExternalId);
      }
    }
  }
  return [...ids];
}

/**
 * The body parts of the draft: the distinct union of its rows' muscles, main muscles first. `known` maps an exercise id
 * (library exercise or exercise copy) to its muscles; an id with no entry yet adds nothing.
 */
export function sessionBodyParts(draft: SessionDraft, known: ReadonlyMap<string, MuscleSet>): { main: MuscleGroup[]; also: MuscleGroup[] } {
  const main = new Set<MuscleGroup>();
  const also = new Set<MuscleGroup>();
  for (const id of draftExerciseIds(draft)) {
    const muscles = known.get(id);
    muscles?.main.forEach((muscle) => main.add(muscle));
    muscles?.also.forEach((muscle) => also.add(muscle));
  }
  return { main: [...main], also: [...also].filter((muscle) => !main.has(muscle)) };
}

/** The override as a number, or undefined when the field is empty or not a whole number above zero. */
export function overrideMinutes(draft: Pick<SessionDraft, 'estimatedMinutes'>): number | undefined {
  const typed = draft.estimatedMinutes.trim();
  return /^\d+$/.test(typed) && Number(typed) > 0 ? Number(typed) : undefined;
}

// --- Validation --------------------------------------------------------------------------------------------

const V = 'sessionsPage.editor.validation';

/** Every problem a save would be refused for, in reading order; empty means the draft can be sent. */
export function validateSession(draft: SessionDraft): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const name = draft.name.trim();
  if (name === '') issues.push({ path: 'name', messageKey: `${V}.nameRequired` });
  else if (name.length > MAX_NAME_LENGTH) issues.push({ path: 'name', messageKey: `${V}.nameTooLong` });
  if (draft.description.length > MAX_DESCRIPTION_LENGTH) issues.push({ path: 'description', messageKey: `${V}.descriptionTooLong` });
  if (draft.notes.length > MAX_NOTE_LENGTH) issues.push({ path: 'notes', messageKey: `${V}.notesTooLong` });
  if (draft.estimatedMinutes.trim() !== '' && overrideMinutes(draft) === undefined) {
    issues.push({ path: 'estimatedMinutes', messageKey: `${V}.estimateInvalid` });
  }
  for (const block of draft.blocks) {
    // Row problems only: the block's name and format numbers are not editable here.
    for (const issue of validateDraft(blockView(block))) {
      if (issue.path.startsWith('set:') || issue.path.startsWith('note:')) {
        issues.push(issue);
      }
    }
  }
  return issues;
}

// --- Request -----------------------------------------------------------------------------------------------

function buildSet(set: DraftSet, index: number, movementType: MovementType, planFields: PlanFields) {
  const target = MEASURE_TARGET[movementType];
  return {
    setNumber: index + 1,
    type: set.type,
    reps: target === 'reps' ? numberOrUndefined(set.reps) : undefined,
    ...(planFields === 'keep' && target === 'reps' ? { repsMax: numberOrUndefined(set.repsMax) } : {}),
    weightKg: numberOrUndefined(set.weightKg),
    durationSeconds: target === 'durationSeconds' ? numberOrUndefined(set.durationSeconds) : undefined,
    rpe: numberOrUndefined(set.rpe),
    distanceMeters: target === 'distanceMeters' ? numberOrUndefined(set.distanceMeters) : undefined,
    restSeconds: numberOrUndefined(set.restSeconds),
  } satisfies ExerciseSet;
}

function buildExercise(
  exercise: DraftExercise,
  order: number,
  format: WorkoutFormat,
  config: WodConfig | undefined,
  planFields: PlanFields,
): SessionExercise {
  const note = exercise.notes.trim();
  // A Sets & reps circuit (2+ rounds) plans one target per exercise, so only its first set goes.
  const circuit = format === WorkoutFormat.Standard && (config?.totalRounds ?? 0) >= 2;
  // A client's plan can hold several sets in a single-set format (EMOM, Tabata): editing one must not drop the rest.
  const allSets = !circuit && (planFields === 'keep' || FORMAT_CAPABILITIES[format].multiSet);
  const sets = allSets ? exercise.sets : exercise.sets.slice(0, 1);
  const kept: Pick<SessionExercise, 'slots' | 'supersetGroup' | 'goal'> =
    planFields === 'keep'
      ? {
          slots: exercise.slots.length > 0 ? exercise.slots : undefined,
          supersetGroup: exercise.supersetGroup ?? undefined,
          goal: exercise.goal === '' ? undefined : exercise.goal,
        }
      : {};
  return {
    ...kept,
    exerciseExternalId: exercise.exerciseExternalId,
    exerciseName: exercise.exerciseName,
    order,
    notes: note === '' ? undefined : note,
    restSeconds: exercise.restSeconds,
    movementType: exercise.movementType,
    format: exercise.format,
    formatConfig: exercise.formatConfig,
    sets: sets.map((set, index) => buildSet(set, index, exercise.movementType, planFields)),
  };
}

/**
 * The update request for a valid draft. The save replaces the whole session, so everything the editor does not edit
 * goes back as it came: visibility, localized names, the session format and the rows that point at exercise copies.
 * Blocks are numbered 1..n in one sequence over workouts and standalone exercises; `slots`, `goal`, `supersetGroup`
 * and `repsMax` are sent only with `planFields` 'keep'. `allExercises` is read-only and never sent.
 */
export function buildUpdateRequest(draft: SessionDraft, version: number, planFields: PlanFields = 'drop'): UpdateSessionTemplateRequest {
  const workouts: TrainingWorkout[] = [];
  const standaloneExercises: SessionExercise[] = [];
  const workoutSources: NonNullable<UpdateSessionTemplateRequest['workoutSources']> = [];
  draft.blocks.forEach((block, index) => {
    const order = index + 1;
    if (block.kind === 'exercise') {
      const [exercise] = block.exercises;
      if (exercise) {
        standaloneExercises.push(buildExercise(exercise, order, block.format, block.formatConfig, planFields));
      }
      return;
    }
    const note = block.notes.trim();
    workouts.push({
      workoutId: block.workoutId,
      order,
      name: block.name,
      format: block.format,
      formatConfig: block.formatConfig,
      notes: note === '' ? undefined : note,
      exercises: block.exercises.map((exercise, rowIndex) => buildExercise(exercise, rowIndex + 1, block.format, block.formatConfig, planFields)),
    });
    if (block.source) {
      workoutSources.push({ workoutId: block.workoutId, sourceWorkoutId: block.source.sourceWorkoutId });
    }
  });
  const description = draft.description.trim();
  // Always sent: the update replaces the whole document, so a missing note would clear it.
  const sessionNote = draft.notes.trim();
  return {
    name: draft.name.trim(),
    localizedNames: draft.localizedNames,
    description: description === '' ? undefined : description,
    notes: sessionNote === '' ? undefined : sessionNote,
    difficulty: draft.difficulty,
    // Cleared override: left out, which the server reads as "worked out from the blocks" (JSON has no undefined).
    estimatedDurationMinutes: overrideMinutes(draft),
    format: draft.format,
    formatConfig: draft.formatConfig,
    workouts,
    standaloneExercises,
    workoutSources,
    visibility: draft.visibility,
    version,
  };
}

/** What dirty-checking compares: the draft without its client-only keys. */
export function sessionSignature(draft: SessionDraft): string {
  return JSON.stringify(draft, (key, value: unknown) => (key === 'key' ? undefined : value));
}

/** The blocks without their client-only keys, to tell whether the server's duration still describes them. */
export function blocksSignature(blocks: readonly SessionBlock[]): string {
  return JSON.stringify(blocks, (key, value: unknown) => (key === 'key' ? undefined : value));
}

// --- Undo / redo -------------------------------------------------------------------------------------------

export interface EditorState {
  doc: SessionDraft;
  baseline: SessionDraft;
  baselineSignature: string;
  past: SessionDraft[];
  /** Undone snapshots, newest last; any fresh edit clears it. */
  future: SessionDraft[];
  /** Key of the last edit, so consecutive edits with the same key (typing) share one undo step. */
  lastKey: string | null;
}

export type EditorAction =
  | { type: 'edit'; update: (doc: SessionDraft) => SessionDraft; coalesceKey: string | null }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'saved'; baseline: SessionDraft; sent: SessionDraft };

export function initialState(doc: SessionDraft): EditorState {
  return { doc, baseline: doc, baselineSignature: sessionSignature(doc), past: [], future: [], lastKey: null };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'edit': {
      const next = action.update(state.doc);
      if (next === state.doc) {
        return state;
      }
      const merge = action.coalesceKey !== null && action.coalesceKey === state.lastKey;
      const past = merge ? state.past : [...state.past, state.doc].slice(-MAX_UNDO_STEPS);
      return { ...state, doc: next, past, future: [], lastKey: action.coalesceKey };
    }
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) {
        return state;
      }
      return { ...state, doc: previous, past: state.past.slice(0, -1), future: [...state.future, state.doc].slice(-MAX_UNDO_STEPS), lastKey: null };
    }
    case 'redo': {
      const next = state.future[state.future.length - 1];
      if (!next) {
        return state;
      }
      return { ...state, doc: next, past: [...state.past, state.doc].slice(-MAX_UNDO_STEPS), future: state.future.slice(0, -1), lastKey: null };
    }
    case 'saved':
      return {
        ...state,
        // The server copy replaces the document only if nothing changed while the save was in flight.
        doc: state.doc === action.sent ? action.baseline : state.doc,
        baseline: action.baseline,
        baselineSignature: sessionSignature(action.baseline),
        lastKey: null,
      };
  }
}
