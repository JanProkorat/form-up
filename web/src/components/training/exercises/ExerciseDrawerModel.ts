/**
 * The exercise drawer's form model: the Zod schema, the mapping between the API shapes and the form, and the
 * request builders. Kept out of the components so the save flow reads from one place.
 */
import { z } from 'zod';
import {
  ExerciseCategory,
  ExerciseDifficulty,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
  PublicWorkoutResolution,
  type CreateExerciseRequest,
  type ExerciseDetail,
  type UpdateExerciseRequest,
} from '@/api/generated';
import { getApiErrorMessage, getErrorCode, getProblemBody } from '@/lib/api-errors';

export const MAX_STEPS = 20;
export const MAX_STEP_LENGTH = 500;
export const MAX_TAGS_PER_EXERCISE = 20;

export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const VIDEO_PICKER_ACCEPT = VIDEO_CONTENT_TYPES.join(',');

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);

/** Mirrors the backend rule: an https link on one of the YouTube hosts. */
export function isYoutubeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && YOUTUBE_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * The video area: a typed YouTube link, an uploaded video blob, or a file the coach just picked and that has not
 * been uploaded yet. Setting one clears the others; the cover picture is a separate area.
 */
export interface VideoValue {
  youtubeUrl: string;
  blobUrl: string | null;
  file: File | null;
}

/** The cover picture area: the stored picture URL, or a file picked and not uploaded yet. */
export interface CoverValue {
  url: string | null;
  file: File | null;
}

export const EMPTY_VIDEO: VideoValue = { youtubeUrl: '', blobUrl: null, file: null };
export const EMPTY_COVER: CoverValue = { url: null, file: null };

/** Which of the two media areas an upload or a server error belongs to. */
export type MediaSlot = 'video' | 'cover';

const message = (name: string) => ({ message: `exercisesPage.drawer.validation.${name}` });

const CATEGORY_VALUES: string[] = Object.values(ExerciseCategory);

const videoSchema = z
  .object({
    youtubeUrl: z.string(),
    blobUrl: z.string().nullable(),
    file: z.custom<File | null>(),
  })
  .refine((video) => video.youtubeUrl.trim() === '' || isYoutubeUrl(video.youtubeUrl.trim()), message('youtubeInvalid'));

const coverSchema = z.object({
  url: z.string().nullable(),
  file: z.custom<File | null>(),
});

/** Validation messages are i18n keys; the drawer translates the first one into its toast. */
export const exerciseFormSchema = z
  .object({
    name: z.string().trim().min(1, message('nameRequired')),
    category: z.string().refine((value) => CATEGORY_VALUES.includes(value), message('categoryRequired')),
    equipment: z
      .array(z.enum(ExerciseEquipment))
      .refine((items) => new Set(items).size === items.length, message('equipmentDuplicate')),
    mainMuscles: z.array(z.enum(MuscleGroup)).min(1, message('mainMusclesRequired')),
    alsoWorkedMuscles: z.array(z.enum(MuscleGroup)),
    steps: z
      .array(z.string().trim().min(1, message('stepEmpty')).max(MAX_STEP_LENGTH, message('stepTooLong')))
      .max(MAX_STEPS, message('stepsTooMany')),
    tagIds: z.array(z.string()).max(MAX_TAGS_PER_EXERCISE, message('tagsTooMany')),
    /** The owner's Mine / Shared choice, in the same Private / Public shape the recipe drawer uses. */
    visibility: z.enum(['Private', 'Public']),
    video: videoSchema,
    cover: coverSchema,
  })
  .refine((values) => !values.alsoWorkedMuscles.some((muscle) => values.mainMuscles.includes(muscle)), {
    ...message('muscleOverlap'),
    path: ['alsoWorkedMuscles'],
  });

export type ExerciseFormValues = z.infer<typeof exerciseFormSchema>;

export const EMPTY_VALUES: ExerciseFormValues = {
  name: '',
  category: '',
  equipment: [],
  mainMuscles: [],
  alsoWorkedMuscles: [],
  steps: [],
  tagIds: [],
  visibility: 'Private',
  video: EMPTY_VIDEO,
  cover: EMPTY_COVER,
};

/** Form value to API enum: Private is Mine, Public is Shared. */
function visibilityOf(values: ExerciseFormValues): ExerciseVisibility {
  return values.visibility === 'Public' ? ExerciseVisibility.Shared : ExerciseVisibility.Mine;
}

/** The fields the form does not edit; a full-replace update echoes them back from the loaded exercise. */
export interface ExerciseMeta {
  visibility: ExerciseVisibility;
  difficulty: ExerciseDifficulty;
  isOwner: boolean;
  nameEn?: string;
  nameCs?: string;
  nameDe?: string;
  description?: string;
}

export const NEW_EXERCISE_META: ExerciseMeta = {
  visibility: ExerciseVisibility.Mine,
  difficulty: ExerciseDifficulty.Beginner,
  isOwner: true,
};

export function metaFromDetail(detail: ExerciseDetail): ExerciseMeta {
  return {
    visibility: detail.visibility ?? ExerciseVisibility.Mine,
    difficulty: detail.difficulty ?? ExerciseDifficulty.Beginner,
    isOwner: detail.isOwner ?? false,
    nameEn: detail.nameEn,
    nameCs: detail.nameCs,
    nameDe: detail.nameDe,
    description: detail.description,
  };
}

/** A System exercise or someone else's Shared one: every field is locked except the caller's own tags. */
export function isReadOnlyExercise(meta: ExerciseMeta): boolean {
  return meta.visibility === ExerciseVisibility.System || !meta.isOwner;
}

export function valuesFromDetail(detail: ExerciseDetail): ExerciseFormValues {
  const videoUrl = detail.videoUrl ?? '';
  const youtube = videoUrl !== '' && isYoutubeUrl(videoUrl);
  return {
    // An editable exercise shows `rawName`, the stored name: the localised `name` would overwrite it on an untouched save.
    // A read-only one never saves its name, so it shows what the table shows.
    name: (isReadOnlyExercise(metaFromDetail(detail)) ? detail.name : (detail.rawName ?? detail.name)) ?? '',
    category: detail.category ?? '',
    equipment: detail.equipment ?? [],
    mainMuscles: detail.mainMuscles ?? [],
    alsoWorkedMuscles: detail.alsoWorkedMuscles ?? [],
    steps: detail.instructionSteps ?? [],
    tagIds: (detail.tags ?? []).map((tag) => tag.id).filter((id): id is string => Boolean(id)),
    visibility: detail.visibility === ExerciseVisibility.Shared ? 'Public' : 'Private',
    video: {
      youtubeUrl: youtube ? videoUrl : '',
      blobUrl: videoUrl !== '' && !youtube ? videoUrl : null,
      file: null,
    },
    cover: { url: detail.thumbnailUrl ?? null, file: null },
  };
}

function categoryOf(value: string): ExerciseCategory | undefined {
  return Object.values(ExerciseCategory).find((category) => category === value);
}

/** A create carries no cover and no uploaded video: those are attached by the follow-up update. A YouTube link may go along. */
export function buildCreateRequest(values: ExerciseFormValues, meta: ExerciseMeta): CreateExerciseRequest {
  return {
    name: values.name,
    nameEn: meta.nameEn,
    nameCs: meta.nameCs,
    nameDe: meta.nameDe,
    description: meta.description,
    mainMuscles: values.mainMuscles,
    alsoWorkedMuscles: values.alsoWorkedMuscles,
    equipment: values.equipment,
    category: categoryOf(values.category),
    difficulty: meta.difficulty,
    instructionSteps: values.steps,
    visibility: visibilityOf(values),
    videoUrl: values.video.youtubeUrl.trim() || undefined,
  };
}

/** A full replace: every field goes back, and the version is the one the last response carried. */
export function buildUpdateRequest(
  values: ExerciseFormValues,
  meta: ExerciseMeta,
  version: number | undefined,
  publicWorkoutResolution?: PublicWorkoutResolution,
): UpdateExerciseRequest {
  return {
    version,
    publicWorkoutResolution,
    name: values.name,
    nameEn: meta.nameEn,
    nameCs: meta.nameCs,
    nameDe: meta.nameDe,
    description: meta.description,
    mainMuscles: values.mainMuscles,
    alsoWorkedMuscles: values.alsoWorkedMuscles,
    equipment: values.equipment,
    category: categoryOf(values.category),
    difficulty: meta.difficulty,
    instructionSteps: values.steps,
    visibility: visibilityOf(values),
    videoUrl: values.video.youtubeUrl.trim() || values.video.blobUrl || undefined,
    thumbnailUrl: values.cover.url ?? undefined,
  };
}

/**
 * The translated toast text for a failed save step, and the area to outline. The upload-url content-type error
 * carries no area, so the caller passes the one whose upload was running.
 */
export function describeSaveError(
  error: unknown,
  uploading: MediaSlot | null = null,
): { message: string; field: MediaSlot | null } {
  const code = getErrorCode(error);
  let field: MediaSlot | null = null;
  if (code === 'INVALID_EXERCISE_VIDEO_URL') {
    field = 'video';
  } else if (code === 'INVALID_EXERCISE_THUMBNAIL_URL') {
    field = 'cover';
  } else if (code === 'INVALID_EXERCISE_UPLOAD_CONTENT_TYPE') {
    field = uploading;
  }
  return { message: getApiErrorMessage(error, 'exercisesPage.drawer.errors.saveFailed'), field };
}

/** A Public workout of the caller that blocks an exercise from becoming private. */
export interface PublicWorkoutRef {
  workoutId: string;
  name: string;
}

/** A Public session of the caller that blocks an exercise or a workout from becoming private. */
export interface PublicSessionRef {
  sessionId: string;
  name: string;
}

/** The caller's own workouts and sessions a refused private switch or delete names. At least one list has an entry. */
export interface ExerciseUsage<W, S> {
  workouts: W[];
  sessions: S[];
}

export const EXERCISE_USED_IN_PUBLIC_WORKOUT = 'EXERCISE_USED_IN_PUBLIC_WORKOUT';

/**
 * Reads one list of a 409 body. A missing list is empty; a list with one unusable entry is null, so the caller shows
 * the generic message instead of a half-filled prompt.
 */
export function refsOf<T>(list: unknown, read: (entry: Record<string, unknown>) => T | null): T[] | null {
  if (list === undefined || list === null) {
    return [];
  }
  if (!Array.isArray(list)) {
    return null;
  }
  const refs: T[] = [];
  for (const entry of list as unknown[]) {
    if (typeof entry !== 'object' || entry === null) {
      return null;
    }
    const ref = read(entry as Record<string, unknown>);
    if (ref === null) {
      return null;
    }
    refs.push(ref);
  }
  return refs;
}

function readWorkoutRef(entry: Record<string, unknown>): PublicWorkoutRef | null {
  const { workoutId, name } = entry;
  return typeof workoutId === 'string' && workoutId !== '' && typeof name === 'string' ? { workoutId, name } : null;
}

export function readSessionRef(entry: Record<string, unknown>): PublicSessionRef | null {
  const { sessionId, name } = entry;
  return typeof sessionId === 'string' && sessionId !== '' && typeof name === 'string' ? { sessionId, name } : null;
}

function withIsPublic<T>(read: (entry: Record<string, unknown>) => T | null) {
  return (entry: Record<string, unknown>): (T & { isPublic: boolean }) | null => {
    const ref = read(entry);
    return ref !== null && typeof entry.isPublic === 'boolean' ? { ...ref, isPublic: entry.isPublic } : null;
  };
}

export const readSessionUsingRef = withIsPublic(readSessionRef);

/**
 * The workouts and sessions a refused private switch names, or null when the error is another one or the lists are
 * empty or unusable (the caller then shows the generic message instead of an empty prompt). The fields are not in the
 * generated client.
 */
export function publicWorkoutsOf(error: unknown): ExerciseUsage<PublicWorkoutRef, PublicSessionRef> | null {
  if (getErrorCode(error) !== EXERCISE_USED_IN_PUBLIC_WORKOUT) {
    return null;
  }
  const body = getProblemBody(error);
  const workouts = refsOf(body?.publicWorkouts, readWorkoutRef);
  const sessions = refsOf(body?.publicSessions, readSessionRef);
  if (workouts === null || sessions === null || workouts.length + sessions.length === 0) {
    return null;
  }
  return { workouts, sessions };
}

/** A workout of the caller that uses an exercise being deleted. */
export interface WorkoutUsingExercise extends PublicWorkoutRef {
  isPublic: boolean;
}

/** A session of the caller that uses an exercise or a workout being deleted. */
export interface SessionUsingRef extends PublicSessionRef {
  isPublic: boolean;
}

export const EXERCISE_USED_IN_WORKOUTS = 'EXERCISE_USED_IN_WORKOUTS';

/**
 * The workouts and sessions a refused delete names, or null when the error is another one or the lists are empty or
 * unusable (the caller then shows the generic delete-failed toast instead of an empty prompt).
 */
export function workoutsUsingExerciseOf(error: unknown): ExerciseUsage<WorkoutUsingExercise, SessionUsingRef> | null {
  if (getErrorCode(error) !== EXERCISE_USED_IN_WORKOUTS) {
    return null;
  }
  const body = getProblemBody(error);
  const workouts = refsOf(body?.workouts, withIsPublic(readWorkoutRef));
  const sessions = refsOf(body?.sessions, readSessionUsingRef);
  if (workouts === null || sessions === null || workouts.length + sessions.length === 0) {
    return null;
  }
  return { workouts, sessions };
}

export function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
}
