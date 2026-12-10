import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import {
  ExerciseCategory,
  ExerciseDifficulty,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
} from '@/api/generated';
import ExerciseDrawerSlot from '@/components/training/exercises/ExerciseDrawerSlot';
import { HttpResponse, problem } from '@/test/msw/handlers';
import {
  NEW_EXERCISE_ID,
  OWN_EXERCISE_ID,
  TAG_COMPOUND,
  TAG_REHAB,
  exerciseDetail,
  exerciseUsedInPublicWorkout,
  exerciseUsedInWorkouts,
  serveExerciseDrawerApi,
} from '@/test/msw/exerciseDrawer';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };
const SYSTEM_EXERCISE_ID = 'e0000000-0000-4000-8000-000000000011';
const SHARED_EXERCISE_ID = 'e0000000-0000-4000-8000-000000000012';

beforeAll(() => {
  // jsdom has no object URLs; the media preview creates one per picked file.
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
});

function renderDrawer(exerciseId: string | null) {
  const onClose = vi.fn();
  const view = renderWithProviders(<ExerciseDrawerSlot open exerciseId={exerciseId} onClose={onClose} />, trainer);
  return { ...view, onClose };
}

const toasts = () => useToastStore.getState().toasts.map((toast) => toast.message);

const FILE_INPUT_COVER = 'Cover picture file';
const mp4 = () => new File(['video'], 'rdl-demo.mp4', { type: 'video/mp4' });
const VIDEO_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const SHORT_LINK = 'https://youtu.be/abcdefghijk';
const SHORT_LINK_CANONICAL = 'https://www.youtube.com/watch?v=abcdefghijk';
const LEGACY_BLOB = 'https://storage.test/blob/exercises/videos/old.mp4';
const png = () => new File(['png'], 'cover.png', { type: 'image/png' });

/** Answers each upload-url call with its own upload and blob URL, so a test can tell the two files apart. */
const numberedUploads = (failCalls: number[] = []) => (call: number) => {
  const id = NEW_EXERCISE_ID;
  if (failCalls.includes(call)) {
    return new Response(null, { status: 500 });
  }
  return HttpResponse.json({
    uploadUrl: `https://storage.test/upload/${id}/file`,
    blobUrl: `https://storage.test/blob/${id}/upload-${call}`,
  });
};
const blobUrl = (call: number) => `https://storage.test/blob/${NEW_EXERCISE_ID}/upload-${call}`;
const COVER_URL = `https://storage.test/blob/${OWN_EXERCISE_ID}/cover`;

/** The outlined wrapper of a media area, found through one of its buttons. */
const areaOf = (buttonName: string) => screen.getByRole('button', { name: buttonName }).closest('[data-invalid]');

const youtubeField = () => screen.getByRole('textbox', { name: 'YouTube link' });
const openTab = (user: UserEvent, name: string) => user.click(screen.getByRole('tab', { name }));
const expectTab = (name: string) => expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');

const nameField = () => screen.getByRole('textbox', { name: /^Name/ });
const saveButton = () => screen.getByRole('button', { name: 'Save Exercise' });

/** Picks the named options in a chip dropdown and closes it. */
async function pick(user: UserEvent, field: string, names: string[]) {
  await user.click(screen.getByRole('button', { name: field }));
  for (const name of names) {
    await user.click(await screen.findByRole('checkbox', { name }));
  }
  await user.keyboard('{Escape}');
}

/** The minimum a create needs: a name, a category and one main muscle. Leaves the Details tab open. */
async function fillRequired(user: UserEvent, name = 'Romanian deadlift') {
  await user.type(await screen.findByRole('textbox', { name: /^Name/ }), name);
  await user.selectOptions(screen.getByRole('combobox', { name: /^Category/ }), 'Strength');
  await pick(user, 'Main muscles', ['Hamstrings']);
}

/** Opens the tag picker, then the full create dialog, and submits the given name, a colour and a description. */
async function createTagFromPicker(user: UserEvent, name: string) {
  await user.click(screen.getByRole('button', { name: 'Assign tags' }));
  await user.click(await screen.findByRole('button', { name: 'Create tag' }));
  const dialog = await screen.findByRole('dialog', { name: 'Create a new tag' });
  await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), name);
  await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'Warm-up work');
  await user.click(within(dialog).getByRole('radio', { name: 'Red' }));
  await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));
}

async function openOwnExercise() {
  const api = serveExerciseDrawerApi({ detail: exerciseDetail() });
  const view = renderDrawer(OWN_EXERCISE_ID);
  await screen.findByDisplayValue('Bench press');
  return { api, ...view };
}

function stepValues() {
  return screen.getAllByRole('textbox', { name: /^Step \d+$/ }).map((field) => (field as HTMLTextAreaElement).value);
}

describe('ExerciseDrawer', () => {
  it('creates a new exercise as Mine with the typed fields, the default difficulty and no media, then closes', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    expect(await screen.findByRole('heading', { name: 'New Exercise' })).toBeInTheDocument();
    await fillRequired(user);
    await pick(user, 'Also worked', ['Lower Back']);
    await openTab(user, 'Steps');
    await user.click(screen.getByRole('button', { name: 'Add step' }));
    await user.type(screen.getByRole('textbox', { name: 'Step 1' }), 'Stand tall.');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates).toEqual([
      {
        name: 'Romanian deadlift',
        mainMuscles: [MuscleGroup.Hamstrings],
        alsoWorkedMuscles: [MuscleGroup.LowerBack],
        equipment: [],
        category: ExerciseCategory.Strength,
        difficulty: ExerciseDifficulty.Beginner,
        instructionSteps: ['Stand tall.'],
        visibility: ExerciseVisibility.Mine,
      },
    ]);
    expect(api.updates).toEqual([]);
    expect(api.tagPuts).toEqual([]);
  });

  it('creates a Shared exercise when the owner switches the visibility before saving', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Details');
    expect(await screen.findByRole('radio', { name: 'Mine' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Shared' }));
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates.map((request) => request.visibility)).toEqual([ExerciseVisibility.Shared]);
  });

  it('updates an own Shared exercise back to Mine, and sends the chosen visibility on the update', async () => {
    const api = serveExerciseDrawerApi({ detail: exerciseDetail({ visibility: ExerciseVisibility.Shared }) });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    expect(screen.getByRole('radio', { name: 'Shared' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Mine' }));
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates.map((update) => update.body.visibility)).toEqual([ExerciseVisibility.Mine]);
  });

  it('sends every field with the loaded version on an edit, and no tags call when the tags are unchanged', async () => {
    const { api, user, onClose } = await openOwnExercise();

    await user.clear(nameField());
    await user.type(nameField(), 'Incline bench press');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates).toEqual([
      {
        exerciseId: OWN_EXERCISE_ID,
        body: {
          version: 3,
          name: 'Incline bench press',
          nameEn: 'Bench press EN',
          description: 'Keep the shoulder blades pinched.',
          mainMuscles: [MuscleGroup.Chest],
          alsoWorkedMuscles: [MuscleGroup.Triceps],
          equipment: [ExerciseEquipment.Barbell, ExerciseEquipment.Bench],
          category: ExerciseCategory.Strength,
          difficulty: ExerciseDifficulty.Intermediate,
          instructionSteps: ['Lie back on the bench.', 'Press the bar up.'],
          visibility: ExerciseVisibility.Mine,
          videoUrl: VIDEO_URL,
        },
      },
    ]);
    expect(api.creates).toEqual([]);
    expect(api.tagPuts).toEqual([]);
  });

  it('saves the exercise first and then replaces the tags when the tag set changed', async () => {
    const { api, user, onClose } = await openOwnExercise();

    await pick(user, 'Assign tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.calls).toEqual(['update', 'tags']);
    expect(api.tagPuts).toEqual([
      { exerciseId: OWN_EXERCISE_ID, body: { tagIds: [TAG_COMPOUND.tagId, TAG_REHAB.tagId] } },
    ]);
  });

  it('keeps the saved exercise open in edit mode with the tags field highlighted when only the tags call fails', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail(),
      tagsPutResponder: () => problem(404, 'FOOD_TAG_NOT_FOUND'),
    });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await pick(user, 'Assign tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toContain('This tag could not be found.'));
    expect(api.updates).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Edit Exercise' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign tags' })).toHaveAttribute('data-invalid', 'true');
  });

  it('after a create whose cover upload failed, the retry sends an update with the created id and version, never a second create', async () => {
    const api = serveExerciseDrawerApi({ uploadUrlResponder: numberedUploads([1]) });
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), png());
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(api.creates).toHaveLength(1);
    expect(api.creates[0].thumbnailUrl).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Edit Exercise' })).toBeInTheDocument();

    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates).toHaveLength(1);
    expect(api.updates).toHaveLength(1);
    expect(api.updates[0].exerciseId).toBe(NEW_EXERCISE_ID);
    expect(api.updates[0].body.version).toBe(1);
    expect(api.updates[0].body.thumbnailUrl).toBe(blobUrl(2));
  });

  it('uploads a picked cover after the create, then sends one update with its URL', async () => {
    const api = serveExerciseDrawerApi({ uploadUrlResponder: numberedUploads() });
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), png());
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.calls).toEqual(['create', 'upload-url', 'blob-put', 'update']);
    expect(api.uploadUrls.map((call) => call.body.contentType)).toEqual(['image/png']);
    expect(api.blobPuts.map((put) => put.contentType)).toEqual(['image/png']);
    expect(api.creates[0].thumbnailUrl).toBeUndefined();
    expect(api.updates).toHaveLength(1);
    expect(api.updates[0].body.thumbnailUrl).toBe(blobUrl(1));
  });

  it('sends a YouTube link with the create and attaches a picked cover in the update, keeping the link', async () => {
    const api = serveExerciseDrawerApi({ uploadUrlResponder: numberedUploads() });
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.type(youtubeField(), SHORT_LINK);
    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), png());
    expect(youtubeField()).toHaveValue(SHORT_LINK);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates[0].videoUrl).toBe(SHORT_LINK_CANONICAL);
    expect(api.creates[0].thumbnailUrl).toBeUndefined();
    expect(api.uploadUrls).toHaveLength(1);
    expect(api.updates[0].body.videoUrl).toBe(SHORT_LINK_CANONICAL);
    expect(api.updates[0].body.thumbnailUrl).toBe(blobUrl(1));
  });

  it('removing the cover keeps the video, and removing the video keeps the cover', async () => {
    const api = serveExerciseDrawerApi({ detail: exerciseDetail({ thumbnailUrl: COVER_URL }) });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    await user.click(screen.getByRole('button', { name: 'Remove cover picture' }));
    expect(youtubeField()).toHaveValue(VIDEO_URL);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates[0].body.videoUrl).toBe(VIDEO_URL);
    expect(api.updates[0].body).not.toHaveProperty('thumbnailUrl');

    onClose.mockClear();
    await user.click(screen.getByRole('button', { name: 'Remove video' }));
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates).toHaveLength(2);
    expect(api.updates[1].body).not.toHaveProperty('videoUrl');
    expect(api.updates[1].body).not.toHaveProperty('thumbnailUrl');
  });

  it('replaces the video with a typed link and leaves the cover alone', async () => {
    const api = serveExerciseDrawerApi({ detail: exerciseDetail({ thumbnailUrl: COVER_URL }) });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    await user.click(screen.getByRole('button', { name: 'Remove video' }));
    await user.type(youtubeField(), SHORT_LINK);
    expect(screen.getByRole('button', { name: 'Remove cover picture' })).toBeInTheDocument();
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates[0].body.videoUrl).toBe(SHORT_LINK_CANONICAL);
    expect(api.updates[0].body.thumbnailUrl).toBe(COVER_URL);
  });

  it('shows the video thumbnail for a YouTube link, never the link as text, and offers no video upload', async () => {
    serveExerciseDrawerApi({ detail: exerciseDetail() });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    const thumbnail = screen.getByRole('img', { name: 'Video thumbnail' });
    expect(thumbnail).toHaveAttribute('src', 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(thumbnail.closest('[data-invalid]')).not.toHaveTextContent('youtube.com');
    expect(screen.queryByText(VIDEO_URL)).not.toBeInTheDocument();
    expect(youtubeField()).toHaveValue(VIDEO_URL);
    expect(screen.queryByRole('button', { name: 'Upload video' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Replace video' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Video file')).not.toBeInTheDocument();
  });

  it('has three tabs and keeps the body-part fields under Details', async () => {
    serveExerciseDrawerApi({ detail: exerciseDetail() });
    renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Details', 'Steps', 'Media']);
    expectTab('Details');
    expect(screen.getByRole('button', { name: 'Main muscles' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Also worked' })).toBeInTheDocument();
  });

  it('plays the video inline only after the play button is clicked', async () => {
    serveExerciseDrawerApi({ detail: exerciseDetail() });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    expect(document.querySelector('iframe')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Play video' }));

    const player = screen.getByTitle('Exercise video');
    expect(player.tagName).toBe('IFRAME');
    expect(player).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1');
    expect(screen.queryByRole('button', { name: 'Play video' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove video' })).toBeInTheDocument();
  });

  it('lets a read-only exercise play its video without edit controls', async () => {
    serveExerciseDrawerApi({
      detail: exerciseDetail({ exerciseId: SYSTEM_EXERCISE_ID, visibility: ExerciseVisibility.System, isOwner: false }),
    });
    const { user } = renderDrawer(SYSTEM_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    expect(screen.queryByRole('button', { name: 'Remove video' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play video' }));
    expect(screen.getByTitle('Exercise video')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1',
    );
  });

  it('shows no play button for a legacy uploaded video', async () => {
    serveExerciseDrawerApi({ detail: exerciseDetail({ videoUrl: LEGACY_BLOB }) });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    expect(screen.queryByRole('button', { name: 'Play video' })).not.toBeInTheDocument();
  });

  it('shows a legacy uploaded video as an empty slot with a hint and clears it on save', async () => {
    const api = serveExerciseDrawerApi({ detail: exerciseDetail({ videoUrl: LEGACY_BLOB }) });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    expect(screen.getByText(/uploaded video can no longer be shown/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Video thumbnail' })).not.toBeInTheDocument();
    expect(screen.queryByText(LEGACY_BLOB)).not.toBeInTheDocument();
    expect(youtubeField()).toHaveValue('');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates[0].body).not.toHaveProperty('videoUrl');
  });

  it('refuses a video file and an oversized cover in the cover picker, and keeps the area empty', async () => {
    serveExerciseDrawerApi();
    const { user } = renderDrawer(null);
    await screen.findByRole('heading', { name: 'New Exercise' });
    await openTab(user, 'Media');

    // fireEvent skips the picker's accept filter, which is what a drag or a renamed file would do.
    fireEvent.change(screen.getByLabelText(FILE_INPUT_COVER), { target: { files: [mp4()] } });
    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(areaOf('Upload cover picture')).toHaveAttribute('data-invalid', 'true');

    const huge = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(huge, 'size', { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(screen.getByLabelText(FILE_INPUT_COVER), { target: { files: [huge] } });
    await waitFor(() => expect(toasts()).toHaveLength(2));

    expect(screen.getByRole('button', { name: 'Upload cover picture' })).toBeInTheDocument();
  });

  it('replaces a stored cover picture with a new upload', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail({ thumbnailUrl: COVER_URL }),
      uploadUrlResponder: numberedUploads(),
    });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    expect(screen.getByRole('img', { name: 'Exercise cover picture' })).toHaveAttribute('src', COVER_URL);
    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), png());
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.uploadUrls).toHaveLength(1);
    expect(api.updates[0].body.thumbnailUrl).toBe(blobUrl(1));
  });

  it('shows and saves the second picture when a picked cover is replaced again before saving', async () => {
    // RHF compares form values by own keys, so two different File objects look equal to it.
    vi.mocked(URL.createObjectURL).mockImplementation((file) => `blob:${(file as File).name}`);
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail({ thumbnailUrl: COVER_URL }),
      uploadUrlResponder: numberedUploads(),
    });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), new File(['a'], 'first.png', { type: 'image/png' }));
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Exercise cover picture' })).toHaveAttribute('src', 'blob:first.png'),
    );
    await user.click(screen.getByRole('button', { name: 'Replace cover picture' }));
    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), new File(['b'], 'second.jpg', { type: 'image/jpeg' }));

    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Exercise cover picture' })).toHaveAttribute('src', 'blob:second.jpg'),
    );
    await user.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.uploadUrls).toHaveLength(1);
    expect(api.uploadUrls[0].body.contentType).toBe('image/jpeg');
  });

  it('switches to the Media tab and outlines the cover or the video when the server refuses its URL', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail({ thumbnailUrl: COVER_URL }),
      updateResponder: (call) => problem(400, call === 1 ? 'INVALID_EXERCISE_THUMBNAIL_URL' : 'INVALID_EXERCISE_VIDEO_URL'),
    });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    expectTab('Details');

    await user.click(saveButton());
    await waitFor(() => expect(api.updates).toHaveLength(1));
    await waitFor(() => expect(areaOf('Remove cover picture')).toHaveAttribute('data-invalid', 'true'));
    expectTab('Media');
    expect(youtubeField()).toHaveAttribute('aria-invalid', 'false');

    await user.click(saveButton());
    await waitFor(() => expect(api.updates).toHaveLength(2));
    await waitFor(() => expect(youtubeField()).toHaveAttribute('aria-invalid', 'true'));
  });

  it('switches to the Media tab and outlines the cover when the server refuses the upload content type', async () => {
    const api = serveExerciseDrawerApi({
      uploadUrlResponder: () => problem(400, 'INVALID_EXERCISE_UPLOAD_CONTENT_TYPE'),
    });
    const { user } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.upload(screen.getByLabelText(FILE_INPUT_COVER), png());
    await openTab(user, 'Details');
    await user.click(saveButton());

    await waitFor(() => expect(api.uploadUrls).toHaveLength(1));
    await waitFor(() => expectTab('Media'));
    expect(areaOf('Replace cover picture')).toHaveAttribute('data-invalid', 'true');
  });

  it('locks every field of a System exercise except the tags, saves only the tags and offers no Delete', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail({ exerciseId: SYSTEM_EXERCISE_ID, visibility: ExerciseVisibility.System, isOwner: false }),
    });
    const { user, onClose } = renderDrawer(SYSTEM_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    expect(screen.getByRole('heading', { name: 'Exercise' })).toBeInTheDocument();
    expect(nameField()).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /^Category/ })).toBeDisabled();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign tags' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Main muscles' })).toBeDisabled();
    await openTab(user, 'Steps');
    expect(screen.queryByRole('button', { name: 'Add step' })).not.toBeInTheDocument();
    await openTab(user, 'Media');
    expect(youtubeField()).toBeDisabled();
    expect(screen.getByText('No cover picture')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upload cover picture' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove video' })).not.toBeInTheDocument();
    await openTab(user, 'Details');

    await pick(user, 'Assign tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.tagPuts).toEqual([
      { exerciseId: SYSTEM_EXERCISE_ID, body: { tagIds: [TAG_COMPOUND.tagId, TAG_REHAB.tagId] } },
    ]);
    expect(api.updates).toEqual([]);
    expect(api.creates).toEqual([]);
  });

  it('saves only the tags of a read-only exercise whose stored video link is malformed', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail({
        exerciseId: SYSTEM_EXERCISE_ID,
        visibility: ExerciseVisibility.System,
        isOwner: false,
        videoUrl: 'https://www.youtube.com/channel/UC1234567890',
      }),
    });
    const { user, onClose } = renderDrawer(SYSTEM_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await pick(user, 'Assign tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(toasts()).toEqual([]);
    expect(api.tagPuts).toHaveLength(1);
    expect(api.updates).toEqual([]);
  });

  it('hides the YouTube field of a read-only exercise that has no link', async () => {
    serveExerciseDrawerApi({
      detail: exerciseDetail({
        exerciseId: SYSTEM_EXERCISE_ID,
        visibility: ExerciseVisibility.System,
        isOwner: false,
        videoUrl: undefined,
      }),
    });
    const { user } = renderDrawer(SYSTEM_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');
    await openTab(user, 'Media');

    expect(screen.getByText('No video')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'YouTube link' })).not.toBeInTheDocument();
  });

  it('shows the localised name of a read-only exercise, as the table does, not the stored one', async () => {
    serveExerciseDrawerApi({
      detail: exerciseDetail({
        exerciseId: SYSTEM_EXERCISE_ID,
        visibility: ExerciseVisibility.System,
        isOwner: false,
        name: 'Air bike',
        rawName: 'Air Bike',
      }),
    });
    renderDrawer(SYSTEM_EXERCISE_ID);

    expect(await screen.findByDisplayValue('Air bike')).toBe(nameField());
  });

  it('keeps the stored name in an editable exercise and sends it back on an untouched save', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail({ name: 'Air bike', rawName: 'Air Bike' }),
    });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);

    expect(await screen.findByDisplayValue('Air Bike')).toBe(nameField());
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates.map((update) => update.body.name)).toEqual(['Air Bike']);
  });

  it("locks another coach's Shared exercise the same way: only the tags stay editable, no Delete", async () => {
    serveExerciseDrawerApi({
      detail: exerciseDetail({ exerciseId: SHARED_EXERCISE_ID, visibility: ExerciseVisibility.Shared, isOwner: false }),
    });
    renderDrawer(SHARED_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    expect(nameField()).toBeDisabled();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign tags' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Also worked' })).toBeDisabled();
  });

  it('on a duplicate tag name shows a toast, keeps the create dialog open and selects nothing', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail(),
      tagCreateResponder: () => problem(409, 'FOOD_TAG_NAME_ALREADY_EXISTS'),
    });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await createTagFromPicker(user, 'rehab');

    await waitFor(() => expect(toasts()).toContain('A tag with this name already exists.'));
    expect(api.tagCreates).toHaveLength(1);
    expect(api.updates).toEqual([]);
    expect(api.creates).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Create a new tag' })).toBeInTheDocument();
    // The open dialog hides the drawer behind it from the accessibility tree.
    const trigger = screen.getByRole('button', { name: 'Assign tags', hidden: true });
    expect(within(trigger).queryByText('rehab')).not.toBeInTheDocument();
  });

  it('creates a tag through the full dialog, sends its colour and description, and selects it', async () => {
    const api = serveExerciseDrawerApi({ detail: exerciseDetail() });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await createTagFromPicker(user, 'Mobility');

    expect(await within(screen.getByRole('button', { name: 'Assign tags' })).findByText('Mobility')).toBeInTheDocument();
    expect(api.tagCreates).toEqual([{ name: 'Mobility', colorHex: '#EF4444', description: 'Warm-up work' }]);
    // The create dialog's submit must not leak into the drawer's own form.
    expect(api.updates).toEqual([]);
    expect(api.creates).toEqual([]);
    expect(api.tagPuts).toEqual([]);
    expect(screen.queryByRole('dialog', { name: 'Create a new tag' })).not.toBeInTheDocument();
    expect(toasts()).toEqual([]);
  });

  it('answers a stale version with a translated toast, keeps the drawer and the edits, and does not reload', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail(),
      updateResponder: () => problem(409, 'EXERCISE_VERSION_CONFLICT'),
    });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await user.clear(nameField());
    await user.type(nameField(), 'Edited name');
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(toasts()[0]).toContain('changed by someone else');
    expect(onClose).not.toHaveBeenCalled();
    expect(nameField()).toHaveValue('Edited name');
    expect(api.detailRequests()).toBe(1);
  });

  it('adds, edits, reorders and removes steps', async () => {
    serveExerciseDrawerApi();
    const { user } = renderDrawer(null);
    await screen.findByRole('heading', { name: 'New Exercise' });
    await openTab(user, 'Steps');

    for (const text of ['A', 'B', 'C']) {
      await user.click(screen.getByRole('button', { name: 'Add step' }));
      await user.type(screen.getAllByRole('textbox', { name: /^Step \d+$/ }).at(-1) as HTMLElement, text);
    }
    expect(stepValues()).toEqual(['A', 'B', 'C']);

    await user.click(screen.getByRole('button', { name: 'Move step 1 down' }));
    expect(stepValues()).toEqual(['B', 'A', 'C']);

    await user.click(screen.getByRole('button', { name: 'Remove step 2' }));
    expect(stepValues()).toEqual(['B', 'C']);
  });

  it('stops adding steps at 20', async () => {
    serveExerciseDrawerApi();
    const { user } = renderDrawer(null);
    await screen.findByRole('heading', { name: 'New Exercise' });
    await openTab(user, 'Steps');

    for (let count = 0; count < 20; count += 1) {
      await user.click(screen.getByRole('button', { name: 'Add step' }));
    }

    expect(screen.getByRole('button', { name: 'Add step' })).toBeDisabled();
    expect(screen.getByText('Up to 20 steps')).toBeInTheDocument();
    expect(stepValues()).toHaveLength(20);
  });

  it('does not offer a muscle in one list once it is picked in the other', async () => {
    serveExerciseDrawerApi();
    const { user } = renderDrawer(null);
    await screen.findByRole('heading', { name: 'New Exercise' });

    await pick(user, 'Main muscles', ['Chest']);
    await user.click(screen.getByRole('button', { name: 'Also worked' }));
    expect(await screen.findByRole('checkbox', { name: 'Chest' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Back' })).toBeEnabled();
    await user.click(screen.getByRole('checkbox', { name: 'Triceps' }));
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Main muscles' }));
    expect(await screen.findByRole('checkbox', { name: 'Triceps' })).toBeDisabled();
  });

  it('sends a pasted YouTube link with the create', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.type(youtubeField(), SHORT_LINK);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates[0].videoUrl).toBe(SHORT_LINK_CANONICAL);
    expect(api.creates[0].thumbnailUrl).toBeUndefined();
    expect(api.updates).toEqual([]);
  });

  it('sends a link typed as http as the https watch link', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.type(youtubeField(), 'http://youtu.be/abcdefghijk');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates[0].videoUrl).toBe(SHORT_LINK_CANONICAL);
  });

  it('sends a www.youtu.be link, which the backend refuses as typed, as the watch link', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.type(youtubeField(), 'https://www.youtu.be/abcdefghijk');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates[0].videoUrl).toBe(SHORT_LINK_CANONICAL);
  });

  it('shows a neutral state for a link that is not YouTube, never the link, and refuses the save on the Media tab', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.type(youtubeField(), 'https://example.com/video');
    expect(screen.queryByRole('img', { name: 'Video thumbnail' })).not.toBeInTheDocument();
    expect(screen.queryByText('https://example.com/video')).not.toBeInTheDocument();
    expect(screen.getByText('This link is not a valid YouTube video')).toBeInTheDocument();
    await openTab(user, 'Details');
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toContain('Paste a valid YouTube link (youtube.com or youtu.be).'));
    expectTab('Media');
    expect(youtubeField()).toHaveAttribute('aria-invalid', 'true');
    expect(api.creates).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('refuses a YouTube link that has no video id, such as a channel link', async () => {
    const api = serveExerciseDrawerApi();
    const { user } = renderDrawer(null);

    await fillRequired(user);
    await openTab(user, 'Media');
    await user.type(youtubeField(), 'https://www.youtube.com/channel/UC1234567890');
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toContain('Paste a valid YouTube link (youtube.com or youtu.be).'));
    expect(api.creates).toEqual([]);
  });

  it('asks for a name, category and main muscle with a toast and an outlined field, and sends nothing', async () => {
    const api = serveExerciseDrawerApi();
    const { user } = renderDrawer(null);
    await screen.findByRole('heading', { name: 'New Exercise' });

    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toEqual(['Enter a name for the exercise.']));
    expect(nameField()).toHaveAttribute('aria-invalid', 'true');
    expect(api.creates).toEqual([]);
  });

  it('switches to the tab that holds the first invalid field', async () => {
    const api = serveExerciseDrawerApi();
    const { user } = renderDrawer(null);

    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Romanian deadlift');
    await user.selectOptions(screen.getByRole('combobox', { name: /^Category/ }), 'Strength');
    await openTab(user, 'Media');
    await user.click(saveButton());
    await waitFor(() => expectTab('Details'));
    expect(screen.getByRole('button', { name: 'Main muscles' })).toHaveAttribute('data-invalid', 'true');

    await pick(user, 'Main muscles', ['Hamstrings']);
    await user.click(screen.getByRole('tab', { name: 'Steps' }));
    await user.click(screen.getByRole('button', { name: 'Add step' }));
    await openTab(user, 'Details');
    await user.click(saveButton());
    await waitFor(() => expectTab('Steps'));
    expect(api.creates).toEqual([]);
  });

  it('deletes an own exercise with its version after a confirmation, then closes', async () => {
    const { api, user, onClose } = await openOwnExercise();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const detailRequestsBefore = api.detailRequests();
    await user.click(await screen.findByRole('button', { name: 'Delete exercise' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.deletes).toEqual([{ exerciseId: OWN_EXERCISE_ID, version: '3', body: '' }]);
    // The deleted exercise is not fetched again (it would 404).
    expect(api.detailRequests()).toBe(detailRequestsBefore);
  });

  describe('deleting an exercise while own workouts use it', () => {
    const WORKOUTS = [
      { workoutId: 'b0000000-0000-4000-8000-000000000001', name: 'Upper push A', isPublic: true },
      { workoutId: 'b0000000-0000-4000-8000-000000000002', name: 'Chest day', isPublic: false },
    ];
    const PROMPT = 'Your workouts use this exercise';

    /** Opens an own exercise and confirms the delete; the first delete answers with `responder`. */
    async function confirmDelete(responder: (call: number) => Response | undefined) {
      const api = serveExerciseDrawerApi({ detail: exerciseDetail(), deleteResponder: responder });
      const view = renderDrawer(OWN_EXERCISE_ID);
      await screen.findByDisplayValue('Bench press');
      await view.user.click(screen.getByRole('button', { name: 'Delete' }));
      await view.user.click(await screen.findByRole('button', { name: 'Delete exercise' }));
      return { api, ...view };
    }

    const refuseOnce = (workouts: unknown) => (call: number) =>
      call === 1 ? exerciseUsedInWorkouts(workouts) : undefined;

    it('closes the confirmation, lists every workout marking the Public one, and deletes nothing yet', async () => {
      const { api, onClose } = await confirmDelete(refuseOnce(WORKOUTS));

      const dialog = await screen.findByRole('dialog', { name: PROMPT });
      const links = within(dialog).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['Upper push A', 'Chest day']);
      expect(links[0]).toHaveAttribute('href', `/workouts/${WORKOUTS[0]?.workoutId}`);
      expect(within(dialog).getAllByText('Public')).toHaveLength(1);
      expect(within(dialog).getByRole('button', { name: 'Keep a copy in my workouts' })).toBeEnabled();
      expect(within(dialog).getByRole('button', { name: 'Remove from all workouts' })).toBeEnabled();
      expect(screen.queryByRole('dialog', { name: 'Delete this exercise?' })).not.toBeInTheDocument();
      expect(api.deletes).toHaveLength(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
    });

    it('lists the sessions too, under their own heading, and words the choices for workouts and sessions', async () => {
      const sessions = [{ sessionId: 'c0000000-0000-4000-8000-000000000001', name: 'Full body C', isPublic: true }];
      const { api, user, onClose, queryClient } = await confirmDelete((call) =>
        call === 1 ? exerciseUsedInWorkouts(WORKOUTS, sessions) : undefined,
      );
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      const dialog = await screen.findByRole('dialog', { name: 'Your workouts or sessions use this exercise' });
      const sessionList = within(dialog).getByRole('list', { name: 'Sessions using this exercise' });
      const link = within(sessionList).getByRole('link', { name: 'Full body C' });
      expect(link).toHaveAttribute('href', `/sessions/${sessions[0]?.sessionId}`);
      expect(within(sessionList).getByText('Public')).toBeInTheDocument();
      expect(within(dialog).getByText('Workouts using this exercise')).toBeInTheDocument();
      expect(within(dialog).getByText('Public workouts and sessions become private.')).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Keep a copy in my workouts and sessions' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(api.deleteResolutions).toEqual([null, 'MakeWorkoutsPrivate']);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions'] });
    });

    it('resends the delete with the same version and MakeWorkoutsPrivate, refetches the workouts and closes', async () => {
      const { api, user, onClose, queryClient } = await confirmDelete(refuseOnce(WORKOUTS));
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      await user.click(await screen.findByRole('button', { name: 'Keep a copy in my workouts' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(api.deletes.map((entry) => entry.version)).toEqual(['3', '3']);
      expect(api.deleteResolutions).toEqual([null, 'MakeWorkoutsPrivate']);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['workouts'] });
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
    });

    it('resends with RemoveFromWorkouts when the coach removes the exercise from the workouts', async () => {
      const { api, user, onClose } = await confirmDelete(refuseOnce(WORKOUTS));

      await user.click(await screen.findByRole('button', { name: 'Remove from all workouts' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(api.deleteResolutions).toEqual([null, 'RemoveFromWorkouts']);
    });

    it('sends nothing more on Cancel and keeps the drawer open', async () => {
      const { api, user, onClose } = await confirmDelete(refuseOnce(WORKOUTS));

      const dialog = await screen.findByRole('dialog', { name: PROMPT });
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
      expect(api.deletes).toHaveLength(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
    });

    it('shows a toast, closes the prompt and never asks again when the resend fails', async () => {
      const { api, user, onClose } = await confirmDelete((call) =>
        call === 1 ? exerciseUsedInWorkouts(WORKOUTS) : problem(409, 'WORKOUT_TEMPLATE_VERSION_CONFLICT'),
      );

      await user.click(await screen.findByRole('button', { name: 'Keep a copy in my workouts' }));

      await waitFor(() => expect(toasts()).toHaveLength(1));
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
      expect(api.deletes).toHaveLength(2);
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each([
      ['missing', undefined],
      ['empty', []],
      ['malformed', [{ workoutId: 'b0000000-0000-4000-8000-000000000001', name: 'Upper push A' }]],
    ])('shows the generic delete-failed toast and no prompt when the workouts list is %s', async (_label, workouts) => {
      const { onClose } = await confirmDelete(refuseOnce(workouts));

      await waitFor(() => expect(toasts()).toEqual(["Couldn't delete the exercise."]));
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('making an exercise private while own public workouts use it', () => {
    const WORKOUTS = [
      { workoutId: 'b0000000-0000-4000-8000-000000000001', name: 'Upper push A' },
      { workoutId: 'b0000000-0000-4000-8000-000000000002', name: 'Chest day' },
    ];
    const PROMPT = 'Your public workouts use this exercise';

    /** Opens an own Shared exercise, switches it to Mine and saves; the first update answers the 409. */
    async function saveAsPrivate(updateResponder: (call: number) => Response | undefined) {
      const api = serveExerciseDrawerApi({
        detail: exerciseDetail({ visibility: ExerciseVisibility.Shared }),
        updateResponder,
      });
      const view = renderDrawer(OWN_EXERCISE_ID);
      await screen.findByDisplayValue('Bench press');
      await view.user.click(screen.getByRole('radio', { name: 'Mine' }));
      await view.user.click(saveButton());
      return { api, ...view };
    }

    const refuseOnce = (workouts: unknown) => (call: number) =>
      call === 1 ? exerciseUsedInPublicWorkout(workouts) : undefined;

    it('lists the workouts as links to new tabs and writes nothing until a choice is made', async () => {
      const { api, onClose } = await saveAsPrivate(refuseOnce(WORKOUTS));

      const dialog = await screen.findByRole('dialog', { name: PROMPT });
      const links = within(dialog).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['Upper push A', 'Chest day']);
      expect(links[0]).toHaveAttribute('href', `/workouts/${WORKOUTS[0]?.workoutId}`);
      expect(links[0]).toHaveAttribute('target', '_blank');
      expect(within(dialog).getByRole('button', { name: 'Make them My library' })).toBeEnabled();
      expect(within(dialog).getByRole('button', { name: 'Remove from all workouts' })).toBeEnabled();
      expect(api.updates).toHaveLength(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
    });

    it('asks when only own public sessions use the exercise, and removes it from them on request', async () => {
      const sessions = [{ sessionId: 'c0000000-0000-4000-8000-000000000001', name: 'Full body C' }];
      const { api, user, onClose } = await saveAsPrivate((call) => (call === 1 ? exerciseUsedInPublicWorkout([], sessions) : undefined));

      const dialog = await screen.findByRole('dialog', { name: 'Your public workouts or sessions use this exercise' });
      expect(within(dialog).getAllByRole('link').map((link) => link.textContent)).toEqual(['Full body C']);
      expect(within(dialog).getByRole('link', { name: 'Full body C' })).toHaveAttribute('href', `/sessions/${sessions[0]?.sessionId}`);
      // One list only, so no headings.
      expect(within(dialog).queryByText('Public sessions using this exercise')).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Remove from all workouts and sessions' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(api.updates).toHaveLength(2);
    });

    it('resends the same update with the same version and MakeWorkoutsPrivate, refetches the workouts and closes', async () => {
      const { api, user, onClose, queryClient } = await saveAsPrivate(refuseOnce(WORKOUTS));
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      await user.click(await screen.findByRole('button', { name: 'Make them My library' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(api.updates).toHaveLength(2);
      expect(api.updates[1]?.body).toEqual({
        ...api.updates[0]?.body,
        publicWorkoutResolution: 'MakeWorkoutsPrivate',
      });
      expect(api.updates[1]?.body.version).toBe(3);
      expect(api.updates[0]?.body.publicWorkoutResolution).toBeUndefined();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['workouts'] });
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
    });

    it('resends with RemoveFromWorkouts when the coach removes the exercise from all of them', async () => {
      const { api, user, onClose } = await saveAsPrivate(refuseOnce(WORKOUTS));

      await user.click(await screen.findByRole('button', { name: 'Remove from all workouts' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(api.updates[1]?.body.publicWorkoutResolution).toBe('RemoveFromWorkouts');
    });

    it('keeps the drawer and its edits and sends nothing more on "Edit the workouts first"', async () => {
      const { api, user, onClose } = await saveAsPrivate(refuseOnce(WORKOUTS));

      await user.click(await screen.findByRole('button', { name: 'Edit the workouts first' }));

      await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('radio', { name: 'Mine' })).toBeChecked();
      expect(api.updates).toHaveLength(1);
    });

    it('treats Escape like cancel', async () => {
      const { api, user, onClose } = await saveAsPrivate(refuseOnce(WORKOUTS));

      await screen.findByRole('dialog', { name: PROMPT });
      await user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
      expect(onClose).not.toHaveBeenCalled();
      expect(api.updates).toHaveLength(1);
    });

    it.each([
      ['no list', undefined],
      ['an unusable list', [{ name: 'No id' }]],
      ['an empty list', []],
    ])('shows the generic toast instead of an empty prompt when the 409 carries %s', async (_label, workouts) => {
      const { api, onClose } = await saveAsPrivate(refuseOnce(workouts));

      await waitFor(() => expect(toasts()).toHaveLength(1));
      expect(toasts()[0]).toContain('Your public workouts use this exercise');
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(api.updates).toHaveLength(1);
    });

    it('closes the prompt with a toast and keeps the drawer when the resend loses the workout race', async () => {
      const { api, user, onClose } = await saveAsPrivate((call) =>
        call === 1 ? exerciseUsedInPublicWorkout(WORKOUTS) : problem(409, 'WORKOUT_TEMPLATE_VERSION_CONFLICT'),
      );

      await user.click(await screen.findByRole('button', { name: 'Remove from all workouts' }));

      await waitFor(() => expect(toasts()).toHaveLength(1));
      expect(toasts()[0]).toContain('changed elsewhere');
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(api.updates).toHaveLength(2);
    });

    it('closes the prompt with the existing stale-version toast when the resend hits EXERCISE_VERSION_CONFLICT', async () => {
      const { user, onClose } = await saveAsPrivate((call) =>
        call === 1 ? exerciseUsedInPublicWorkout(WORKOUTS) : problem(409, 'EXERCISE_VERSION_CONFLICT'),
      );

      await user.click(await screen.findByRole('button', { name: 'Make them My library' }));

      await waitFor(() => expect(toasts()).toHaveLength(1));
      expect(toasts()[0]).toContain('changed by someone else');
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});
