import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import {
  ExerciseCategory,
  ExerciseDifficulty,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
} from '@/api/generated';
import ExerciseDrawerSlot from '@/components/training/exercises/ExerciseDrawerSlot';
import { problem } from '@/test/msw/handlers';
import {
  NEW_EXERCISE_ID,
  OWN_EXERCISE_ID,
  TAG_COMPOUND,
  TAG_REHAB,
  exerciseDetail,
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

/** The minimum a create needs: a name, a category and one main muscle. */
async function fillRequired(user: UserEvent, name = 'Romanian deadlift') {
  await user.type(await screen.findByRole('textbox', { name: /^Name/ }), name);
  await user.selectOptions(screen.getByRole('combobox', { name: /^Category/ }), 'Strength');
  await pick(user, 'Main muscles', ['Hamstrings']);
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
          videoUrl: 'https://www.youtube.com/watch?v=abc123',
        },
      },
    ]);
    expect(api.creates).toEqual([]);
    expect(api.tagPuts).toEqual([]);
  });

  it('saves the exercise first and then replaces the tags when the tag set changed', async () => {
    const { api, user, onClose } = await openOwnExercise();

    await pick(user, 'My tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.calls).toEqual(['update', 'tags']);
    expect(api.tagPuts).toEqual([
      { exerciseId: OWN_EXERCISE_ID, body: { tagIds: [TAG_COMPOUND.id, TAG_REHAB.id] } },
    ]);
  });

  it('keeps the saved exercise open in edit mode with the tags field highlighted when only the tags call fails', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail(),
      tagsPutResponder: () => problem(404, 'TRAINING_TAG_NOT_FOUND'),
    });
    const { user, onClose } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await pick(user, 'My tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toContain('One of the tags no longer exists.'));
    expect(api.updates).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Edit Exercise' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'My tags' })).toHaveAttribute('data-invalid', 'true');
  });

  it('after a create whose upload failed, the retry sends an update with the created id and version, never a second create', async () => {
    const api = serveExerciseDrawerApi({
      uploadUrlResponder: (call) => (call === 1 ? new Response(null, { status: 500 }) : undefined),
    });
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await user.upload(
      screen.getByLabelText('Video or picture file'),
      new File(['video'], 'rdl-demo.mp4', { type: 'video/mp4' }),
    );
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toHaveLength(1));
    expect(api.creates).toHaveLength(1);
    expect(api.creates[0].videoUrl).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Edit Exercise' })).toBeInTheDocument();

    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates).toHaveLength(1);
    expect(api.updates).toHaveLength(1);
    expect(api.updates[0].exerciseId).toBe(NEW_EXERCISE_ID);
    expect(api.updates[0].body.version).toBe(1);
    expect(api.updates[0].body.videoUrl).toBe(`https://storage.test/blob/${NEW_EXERCISE_ID}/file`);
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
    expect(screen.getByRole('button', { name: 'Main muscles' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'YouTube link' })).toBeDisabled();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add step' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'My tags' })).toBeEnabled();

    await pick(user, 'My tags', ['Rehab']);
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.tagPuts).toEqual([
      { exerciseId: SYSTEM_EXERCISE_ID, body: { tagIds: [TAG_COMPOUND.id, TAG_REHAB.id] } },
    ]);
    expect(api.updates).toEqual([]);
    expect(api.creates).toEqual([]);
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
    expect(screen.getByRole('button', { name: 'Also worked' })).toBeDisabled();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'My tags' })).toBeEnabled();
  });

  it('on a duplicate tag name shows a toast, highlights the tags field and selects the tag that already exists', async () => {
    const api = serveExerciseDrawerApi({
      detail: exerciseDetail(),
      tagCreateResponder: () => problem(409, 'TRAINING_TAG_NAME_ALREADY_EXISTS'),
    });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await user.click(screen.getByRole('button', { name: 'My tags' }));
    await user.type(await screen.findByRole('textbox', { name: 'New tag name' }), 'rehab');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(toasts()).toContain('You already have a tag with that name.'));
    expect(api.tagCreates).toEqual([{ name: 'rehab' }]);
    const trigger = screen.getByRole('button', { name: 'My tags' });
    expect(trigger).toHaveAttribute('data-invalid', 'true');
    expect(within(trigger).getByText('Rehab')).toBeInTheDocument();
  });

  it('creates a tag on the spot and selects it', async () => {
    const api = serveExerciseDrawerApi({ detail: exerciseDetail() });
    const { user } = renderDrawer(OWN_EXERCISE_ID);
    await screen.findByDisplayValue('Bench press');

    await user.click(screen.getByRole('button', { name: 'My tags' }));
    await user.type(await screen.findByRole('textbox', { name: 'New tag name' }), 'Mobility');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await within(screen.getByRole('button', { name: 'My tags' })).findByText('Mobility')).toBeInTheDocument();
    expect(api.tagCreates).toEqual([{ name: 'Mobility' }]);
    expect(api.tagPuts).toEqual([]);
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
    await user.type(screen.getByRole('textbox', { name: 'YouTube link' }), 'https://youtu.be/xyz789');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.creates[0].videoUrl).toBe('https://youtu.be/xyz789');
    expect(api.creates[0].thumbnailUrl).toBeUndefined();
    expect(api.updates).toEqual([]);
  });

  it('refuses a link that is not YouTube with a toast and an outlined field, and sends nothing', async () => {
    const api = serveExerciseDrawerApi();
    const { user, onClose } = renderDrawer(null);

    await fillRequired(user);
    await user.type(screen.getByRole('textbox', { name: 'YouTube link' }), 'https://example.com/video');
    await user.click(saveButton());

    await waitFor(() => expect(toasts()).toContain('Paste a valid YouTube link (youtube.com or youtu.be).'));
    expect(screen.getByRole('textbox', { name: 'YouTube link' })).toHaveAttribute('aria-invalid', 'true');
    expect(api.creates).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('removes the video from the exercise when the media slot is cleared', async () => {
    const { api, user, onClose } = await openOwnExercise();

    await user.click(screen.getByRole('button', { name: 'Remove video or picture' }));
    expect(screen.getByRole('textbox', { name: 'YouTube link' })).toHaveValue('');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.updates).toHaveLength(1);
    expect(api.updates[0].body).not.toHaveProperty('videoUrl');
    expect(api.updates[0].body).not.toHaveProperty('thumbnailUrl');
  });

  it('uploads a picked picture first, then updates with its blob URL in place of the video', async () => {
    const { api, user, onClose } = await openOwnExercise();

    await user.upload(screen.getByLabelText('Video or picture file'), new File(['png'], 'photo.png', { type: 'image/png' }));
    expect(screen.getByRole('textbox', { name: 'YouTube link' })).toHaveValue('');
    await user.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.calls).toEqual(['upload-url', 'blob-put', 'update']);
    expect(api.uploadUrls).toEqual([{ exerciseId: OWN_EXERCISE_ID, body: { contentType: 'image/png' } }]);
    expect(api.blobPuts).toEqual([{ url: `https://storage.test/upload/${OWN_EXERCISE_ID}/file`, contentType: 'image/png' }]);
    expect(api.updates[0].body.version).toBe(3);
    expect(api.updates[0].body.thumbnailUrl).toBe(`https://storage.test/blob/${OWN_EXERCISE_ID}/file`);
    expect(api.updates[0].body).not.toHaveProperty('videoUrl');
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
});
