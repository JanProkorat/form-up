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
  type CreateExerciseRequest,
  type ExerciseDetail,
  type UpdateExerciseRequest,
} from '@/api/generated';
import { getApiErrorMessage, getErrorCode } from '@/lib/api-errors';

export const MAX_STEPS = 20;
export const MAX_STEP_LENGTH = 500;
export const MAX_TAGS_PER_EXERCISE = 20;

export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MEDIA_PICKER_ACCEPT = [...VIDEO_CONTENT_TYPES, ...IMAGE_CONTENT_TYPES].join(',');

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
 * The single media slot. Either a typed YouTube link, an uploaded video blob, an uploaded picture, or a file
 * the coach just picked and that has not been uploaded yet. Setting one clears the others.
 */
export interface MediaValue {
  youtubeUrl: string;
  blobVideoUrl: string | null;
  thumbnailUrl: string | null;
  file: File | null;
}

export const EMPTY_MEDIA: MediaValue = { youtubeUrl: '', blobVideoUrl: null, thumbnailUrl: null, file: null };

export function isVideoFile(file: File): boolean {
  return VIDEO_CONTENT_TYPES.includes(file.type);
}

const message = (name: string) => ({ message: `exercisesPage.drawer.validation.${name}` });

const CATEGORY_VALUES: string[] = Object.values(ExerciseCategory);

const mediaSchema = z
  .object({
    youtubeUrl: z.string(),
    blobVideoUrl: z.string().nullable(),
    thumbnailUrl: z.string().nullable(),
    file: z.custom<File | null>(),
  })
  .refine((media) => media.youtubeUrl.trim() === '' || isYoutubeUrl(media.youtubeUrl.trim()), message('youtubeInvalid'));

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
    media: mediaSchema,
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
  media: EMPTY_MEDIA,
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
    media: {
      youtubeUrl: youtube ? videoUrl : '',
      blobVideoUrl: videoUrl !== '' && !youtube ? videoUrl : null,
      thumbnailUrl: detail.thumbnailUrl ?? null,
      file: null,
    },
  };
}

function categoryOf(value: string): ExerciseCategory | undefined {
  return Object.values(ExerciseCategory).find((category) => category === value);
}

/** The video and picture URLs a save sends: the freshly uploaded blob, or whatever the slot still holds. */
export function resolveMediaUrls(
  media: MediaValue,
  uploaded: { blobUrl: string; isVideo: boolean } | null,
): { videoUrl?: string; thumbnailUrl?: string } {
  if (uploaded) {
    return uploaded.isVideo ? { videoUrl: uploaded.blobUrl } : { thumbnailUrl: uploaded.blobUrl };
  }
  return {
    videoUrl: media.youtubeUrl.trim() || media.blobVideoUrl || undefined,
    thumbnailUrl: media.thumbnailUrl ?? undefined,
  };
}

/** A create sends no upload: a picked file is attached by the follow-up update. A YouTube link may go along. */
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
    videoUrl: values.media.file ? undefined : values.media.youtubeUrl.trim() || undefined,
  };
}

/** A full replace: every field goes back, and the version is the one the last response carried. */
export function buildUpdateRequest(
  values: ExerciseFormValues,
  meta: ExerciseMeta,
  version: number | undefined,
  urls: { videoUrl?: string; thumbnailUrl?: string },
): UpdateExerciseRequest {
  return {
    version,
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
    videoUrl: urls.videoUrl,
    thumbnailUrl: urls.thumbnailUrl,
  };
}

const MEDIA_ERROR_CODES = new Set([
  'INVALID_EXERCISE_VIDEO_URL',
  'INVALID_EXERCISE_THUMBNAIL_URL',
  'INVALID_EXERCISE_UPLOAD_CONTENT_TYPE',
]);

/** The translated toast text for a failed save step, and the field to outline when the code names one. */
export function describeSaveError(error: unknown): { message: string; field: 'media' | null } {
  const code = getErrorCode(error);
  return {
    message: getApiErrorMessage(error, 'exercisesPage.drawer.errors.saveFailed'),
    field: code !== null && MEDIA_ERROR_CODES.has(code) ? 'media' : null,
  };
}

export function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
}
