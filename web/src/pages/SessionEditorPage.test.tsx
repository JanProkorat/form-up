import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import {
  LibraryVisibility,
  MovementType,
  MuscleGroup,
  SessionAttentionReason,
  SetType,
  WorkoutFormat,
  type SessionExercise,
  type SessionTemplateDetailResponse,
} from '@/api/generated';
import SessionEditorPage from '@/pages/SessionEditorPage';
import { HttpResponse, apiUrl, http, rfc7807 } from '@/test/msw/handlers';
import { sessionConflict, sessionDetail, serveCopySession, serveDismissSessionAttention, serveSessionDetail } from '@/test/msw/sessions';
import { serveExercisesApi } from '@/test/exercises';
import { server } from '@/test/msw/server';
import { workoutDetail } from '@/test/msw/workouts';
import { renderWithProviders } from '@/test/render';
import { serveSessionEditorApi } from '@/test/sessions';
import { OTHER_AMRAP } from '@/test/workouts';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };
const SESSION_ID = 'c0000000-0000-4000-8000-000000000009';
const ROUTE = `/sessions/${SESSION_ID}`;
const COPY_ID = 'c0000000-0000-4000-8000-00000000000a';
const SOURCE_ID = 'b0000000-0000-4000-8000-000000000001';

function exercise(name: string, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, weightKg: 80, restSeconds: 120 }],
    ...overrides,
  };
}

/** Three lettered blocks: a linked workout, a linked workout changed for this session, and a standalone exercise. */
function detail(overrides: Partial<SessionTemplateDetailResponse> = {}): SessionTemplateDetailResponse {
  return sessionDetail({
    name: 'Full body C',
    version: 4,
    computedDurationMinutes: 50,
    workouts: [
      { workoutId: 'w-strength', order: 1, name: 'Strength', format: WorkoutFormat.Standard, exercises: [exercise('Back squat', { order: 1 }), exercise('Bench press', { order: 2 })] },
      {
        workoutId: 'w-cond',
        order: 2,
        name: 'Conditioning',
        format: WorkoutFormat.AMRAP,
        formatConfig: { timeCapSeconds: 720 },
        exercises: [exercise('Kettlebell swing', { order: 1, sets: [{ setNumber: 1, type: SetType.Normal, reps: 10, weightKg: 24 }] })],
      },
    ],
    standaloneExercises: [exercise('Plank', { order: 3 })],
    workoutSources: [
      { workoutId: 'w-strength', sourceWorkoutId: SOURCE_ID, sourceWorkoutName: 'Lower strength', isChanged: false },
      { workoutId: 'w-cond', sourceWorkoutId: OTHER_AMRAP.templateId, sourceWorkoutName: 'Conditioning', isChanged: true },
    ],
    ...overrides,
  });
}

const LIBRARY_AMRAP = workoutDetail({
  templateId: OTHER_AMRAP.templateId,
  name: 'Conditioning',
  defaultFormat: WorkoutFormat.EMOM,
  defaultFormatConfig: { intervalSeconds: 60, totalRounds: 10 },
  defaultExercises: [exercise('Swing', { order: 1, slots: [1], goal: 'Max reps', supersetGroup: 1, sets: [{ setNumber: 1, type: SetType.Normal, reps: 8, repsMax: 10 }] })],
});

function renderEditor() {
  return renderWithProviders(
    [
      { path: '/sessions/:templateId', element: <SessionEditorPage /> },
      { path: '/sessions', element: <div data-testid="library-route" /> },
    ],
    { ...trainer, initialEntries: [ROUTE] },
  );
}

type Rendered = ReturnType<typeof renderEditor>;

async function save(user: Rendered['user']) {
  await user.click(await screen.findByRole('button', { name: 'Save' }));
}

async function renameTo(user: Rendered['user'], name: string) {
  const field = await screen.findByRole('textbox', { name: /^Session name/ });
  await user.clear(field);
  await user.type(field, name);
}

describe('SessionEditorPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  describe('loading states', () => {
    it('shows lettered blocks, their source, the saved changed flag and the blocks-and-minutes chip', async () => {
      serveSessionEditorApi(detail());
      renderEditor();

      expect(await screen.findByRole('heading', { name: 'Full body C' })).toBeInTheDocument();
      expect(screen.getAllByTestId('block-letter').map((letter) => letter.textContent)).toEqual(['A', 'B', 'C']);
      expect(screen.getByTestId('session-chip')).toHaveTextContent('3 blocks · ~50 min');
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');

      const blockA = screen.getByRole('listitem', { name: 'Block A: Strength' });
      expect(within(blockA).getByText('Workout · Lower strength')).toBeInTheDocument();
      expect(within(blockA).queryByText('Changed for this session')).not.toBeInTheDocument();
      expect(within(blockA).getAllByText('1 set · 80 kg · rest 120 s')).toHaveLength(2);
      expect(within(blockA).getAllByText('6x')).toHaveLength(2);

      const blockB = screen.getByRole('listitem', { name: 'Block B: Conditioning' });
      expect(within(blockB).getByText('Changed for this session')).toBeInTheDocument();
      expect(within(blockB).getByText('AMRAP · 12 min')).toBeInTheDocument();
      expect(screen.getAllByText('Changed for this session')).toHaveLength(1);

      const blockC = screen.getByRole('listitem', { name: 'Block C: Plank' });
      expect(within(blockC).getByText('Exercise')).toBeInTheDocument();
    });

    it('keeps a long session name whole in the heading title for hover', async () => {
      const longName = 'Full body strength and conditioning circuit with a very long descriptive name '.repeat(3).trim();
      serveSessionEditorApi(detail({ name: longName }));
      renderEditor();

      const heading = await screen.findByRole('heading', { name: longName });
      expect(heading).toHaveAttribute('title', longName);
    });

    it('lists the distinct body parts of the rows, main muscles first, from library exercises and exercise copies', async () => {
      serveSessionEditorApi(
        detail({
          standaloneExercises: [exercise('Plank', { order: 3, exerciseExternalId: COPY_ID })],
          exerciseCopies: [{ copyId: COPY_ID, name: 'Plank', mainMuscles: [MuscleGroup.Abs], alsoWorkedMuscles: [MuscleGroup.Chest, MuscleGroup.Shoulders] }],
        }),
        {
          exerciseMuscles: {
            'e-Back squat': { main: [MuscleGroup.Quadriceps, MuscleGroup.Glutes], also: [MuscleGroup.Hamstrings] },
            'e-Bench press': { main: [MuscleGroup.Chest], also: [MuscleGroup.Glutes, MuscleGroup.Shoulders] },
          },
        },
      );
      renderEditor();

      const chips = within(await screen.findByRole('list', { name: 'Body parts' }));
      await waitFor(() => expect(chips.getAllByRole('listitem')).toHaveLength(6));
      expect(chips.getAllByRole('listitem').map((chip) => chip.textContent)).toEqual([
        'Quadriceps',
        'Glutes',
        'Chest',
        'Abs',
        'Hamstrings',
        'Shoulders',
      ]);
    });

    it('hides the body parts while no exercise muscles are known', async () => {
      serveSessionEditorApi(detail());
      renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      expect(screen.queryByRole('list', { name: 'Body parts' })).not.toBeInTheDocument();
    });

    it('shows a not-found state with a link back to the sessions on a 404', async () => {
      server.use(http.get(apiUrl('/training/session-templates/:templateId'), () => rfc7807(404, 'SESSION_TEMPLATE_NOT_FOUND')));
      renderEditor();
      expect(await screen.findByText('Session not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to sessions' })).toHaveAttribute('href', '/sessions');
    });
  });

  describe('an empty session', () => {
    it('offers to build it and opens the library on the sub-tab each Browse button names', async () => {
      serveSessionEditorApi(detail({ workouts: [], standaloneExercises: [], workoutSources: [], computedDurationMinutes: 0 }));
      const { user } = renderEditor();

      expect(await screen.findByText('Build the session')).toBeInTheDocument();
      expect(screen.getByTestId('session-chip')).toHaveTextContent('Empty');
      expect(await screen.findByRole('tab', { name: /^Workouts/, selected: true })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Browse exercises' }));
      expect(screen.getByRole('tab', { name: /^Exercises/, selected: true })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Browse workouts' }));
      expect(screen.getByRole('tab', { name: /^Workouts/, selected: true })).toBeInTheDocument();
    });
  });

  describe('the exercise library filters', () => {
    it('opens the filter popup on the Exercises tab and narrows the search', async () => {
      serveSessionEditorApi(detail({ workouts: [], standaloneExercises: [], workoutSources: [], computedDurationMinutes: 0 }));
      const api = serveExercisesApi();
      const { user } = renderEditor();

      await user.click(await screen.findByRole('button', { name: 'Browse exercises' }));
      await user.click(await screen.findByRole('button', { name: 'Filters' }));
      await user.click(within(await screen.findByTestId('library-filters')).getByRole('button', { name: 'Strength' }));

      await waitFor(() => expect(api.searches.at(-1)?.searchParams.getAll('category')).toEqual(['Strength']));
    });
  });

  describe('adding and editing blocks', () => {
    it('adds a library workout with + as the next letter, copies it without what sessions refuse, and saves it linked', async () => {
      const api = serveSessionEditorApi(detail(), { libraryWorkout: LIBRARY_AMRAP });
      const { user } = renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      await user.click(screen.getByRole('tab', { name: 'Library' }));
      await user.click(await screen.findByRole('button', { name: 'Add Conditioning' }));
      await screen.findByRole('listitem', { name: 'Block D: Conditioning' });
      expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');

      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const body = api.updates.bodies[0];
      expect(body?.version).toBe(4);
      expect(body?.workouts?.map((workout) => [workout.name, workout.order])).toEqual([
        ['Strength', 1],
        ['Conditioning', 2],
        ['Conditioning', 4],
      ]);
      expect(body?.standaloneExercises?.map((row) => [row.exerciseName, row.order])).toEqual([['Plank', 3]]);
      const added = body?.workouts?.[2];
      expect(body?.workoutSources).toContainEqual({ workoutId: added?.workoutId, sourceWorkoutId: OTHER_AMRAP.templateId });
      expect(body?.workoutSources).toHaveLength(3);
      const row = added?.exercises?.[0];
      expect(row).not.toHaveProperty('slots');
      expect(row).not.toHaveProperty('goal');
      expect(row).not.toHaveProperty('supersetGroup');
      expect(row?.sets?.[0]).not.toHaveProperty('repsMax');
      expect(row?.sets?.[0]?.reps).toBe(8);
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    });

    it('edits a block in place with the workout editor rows and saves the changed set', async () => {
      const api = serveSessionEditorApi(detail());
      const { user } = renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      await user.click(screen.getByRole('button', { name: 'Edit block A' }));
      expect(screen.queryByRole('textbox', { name: /reps up to/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Superset Bench press/ })).not.toBeInTheDocument();
      const reps = screen.getByRole('textbox', { name: 'Back squat, set 1: reps' });
      await user.clear(reps);
      await user.type(reps, '8');

      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]?.workouts?.[0]?.exercises?.[0]?.sets?.[0]?.reps).toBe(8);
    });

    it('adds and edits an exercise note without opening the block', async () => {
      const api = serveSessionEditorApi(detail());
      const { user } = renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      await user.click(screen.getByRole('button', { name: 'Add note for Bench press' }));
      await user.type(screen.getByRole('textbox', { name: 'Note for Bench press' }), 'Pause on the chest{Enter}');
      expect(screen.getByRole('button', { name: 'Edit note for Bench press' })).toHaveTextContent('Pause on the chest');

      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]?.workouts?.[0]?.exercises?.[1]?.notes).toBe('Pause on the chest');
    });

    it('removes a block, renumbers the rest, and undoes and redoes it from the header', async () => {
      const api = serveSessionEditorApi(detail());
      const { user } = renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Remove block A' }));
      expect(screen.getAllByTestId('block-letter').map((letter) => letter.textContent)).toEqual(['A', 'B']);
      expect(screen.getByRole('listitem', { name: 'Block A: Conditioning' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Undo' }));
      expect(screen.getAllByTestId('block-letter')).toHaveLength(3);
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
      await user.click(screen.getByRole('button', { name: 'Redo' }));
      expect(screen.getAllByTestId('block-letter')).toHaveLength(2);

      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]?.workouts?.map((workout) => workout.order)).toEqual([1]);
      expect(api.updates.bodies[0]?.standaloneExercises?.map((row) => row.order)).toEqual([2]);
    });
  });

  describe('session info', () => {
    it('shows the worked-out time with an AUTO tag, overrides it by typing and goes back to auto', async () => {
      const api = serveSessionEditorApi(detail());
      const { user } = renderEditor();

      const estimate = await screen.findByRole('textbox', { name: 'Estimated time' });
      expect(estimate).toHaveAttribute('placeholder', '~50');
      expect(screen.getByTestId('estimate-auto')).toBeInTheDocument();

      await user.type(estimate, '45');
      expect(screen.queryByTestId('estimate-auto')).not.toBeInTheDocument();
      expect(screen.getByTestId('session-chip')).toHaveTextContent('~45 min');
      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]?.estimatedDurationMinutes).toBe(45);

      await user.click(await screen.findByRole('button', { name: 'Back to auto' }));
      expect(screen.getByTestId('estimate-auto')).toBeInTheDocument();
      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(2));
      expect(api.updates.bodies[1]).not.toHaveProperty('estimatedDurationMinutes');
    });

    it('sends back the visibility, localized names and session format it does not edit', async () => {
      const api = serveSessionEditorApi(
        detail({ visibility: LibraryVisibility.Public, localizedNames: { cs: 'Celé tělo C' }, format: WorkoutFormat.AMRAP, formatConfig: { timeCapSeconds: 600 } }),
      );
      const { user } = renderEditor();

      await renameTo(user, 'Full body E');
      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const body = api.updates.bodies[0];
      expect(body).toMatchObject({
        name: 'Full body E',
        visibility: LibraryVisibility.Public,
        localizedNames: { cs: 'Celé tělo C' },
        format: WorkoutFormat.AMRAP,
        formatConfig: { timeCapSeconds: 600 },
      });
      expect(body).not.toHaveProperty('allExercises');
    });

    it('blocks the save and names the field when the name is empty', async () => {
      const api = serveSessionEditorApi(detail());
      const { user } = renderEditor();

      const name = await screen.findByRole('textbox', { name: /^Session name/ });
      await user.clear(name);
      await save(user);
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name for the session.');
      expect(name).toHaveAttribute('aria-invalid', 'true');
      expect(api.updates.bodies).toHaveLength(0);
    });
  });

  describe('save errors', () => {
    it('names the private workouts and exercises of a refused public save, and keeps the edits', async () => {
      const api = serveSessionEditorApi(detail(), {
        updateResponder: () =>
          sessionConflict('SESSION_TEMPLATE_HAS_PRIVATE_CONTENT', {
            privateWorkouts: [{ workoutId: 'w-1', name: 'Engine day' }],
            privateExercises: [{ exerciseId: 'e-1', name: 'Atlas stone' }],
          }),
      });
      const { user } = renderEditor();

      await renameTo(user, 'Full body E');
      await save(user);
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Workouts: Engine day.');
      expect(alert).toHaveTextContent('Exercises: Atlas stone.');
      expect(api.updates.bodies).toHaveLength(1);
      expect(screen.getByRole('textbox', { name: /^Session name/ })).toHaveValue('Full body E');
      expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    });

    it('keeps the edits on a version conflict, holds Save back, and reloads the server copy on request', async () => {
      const api = serveSessionEditorApi(detail(), { updateResponder: () => sessionConflict('SESSION_TEMPLATE_VERSION_CONFLICT') });
      const { user } = renderEditor();

      await renameTo(user, 'Full body E');
      await save(user);
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('changed elsewhere since you opened it');
      expect(screen.getByRole('textbox', { name: /^Session name/ })).toHaveValue('Full body E');
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(api.updates.bodies).toHaveLength(1);

      serveSessionDetail(detail({ name: 'Server name', version: 5 }));
      await user.click(within(alert).getByRole('button', { name: 'Discard my edits and reload' }));
      await waitFor(() => expect(screen.getByRole('textbox', { name: /^Session name/ })).toHaveValue('Server name'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('says a linked source workout is gone, with the edits kept', async () => {
      serveSessionEditorApi(detail(), { updateResponder: () => rfc7807(404, 'SESSION_SOURCE_WORKOUT_NOT_FOUND') });
      const { user } = renderEditor();

      await renameTo(user, 'Full body E');
      await save(user);
      expect(await screen.findByRole('alert')).toHaveTextContent('A workout this session was built from is gone');
      expect(screen.getByRole('textbox', { name: /^Session name/ })).toHaveValue('Full body E');
      expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
    });
  });

  describe('changes that need attention', () => {
    const AT = '2026-12-07T10:00:00Z';

    /** The owner's session with one note of each kind. */
    function flagged(overrides: Partial<SessionTemplateDetailResponse> = {}) {
      return detail({
        attention: [
          { reason: SessionAttentionReason.ExerciseCopied, exerciseName: 'Bench press', copyId: COPY_ID, createdAt: AT },
          { reason: SessionAttentionReason.MadePrivate, exerciseName: 'Back squat', createdAt: AT },
          { reason: SessionAttentionReason.ExerciseRemoved, exerciseName: 'Curl', createdAt: AT },
          { reason: SessionAttentionReason.WorkoutUnlinked, workoutName: 'Conditioning', createdAt: AT },
        ],
        ...overrides,
      });
    }

    it('shows one line per note above the blocks, and dismisses them with an empty JSON body', async () => {
      const first = flagged();
      let current = first;
      serveSessionEditorApi(first);
      server.use(http.get(apiUrl('/training/session-templates/:templateId'), () => HttpResponse.json(current)));
      const posts = serveDismissSessionAttention(() => {
        current = { ...first, attention: [] };
        return undefined;
      });
      const { user } = renderEditor();

      const banner = await screen.findByTestId('session-attention-banner');
      expect(within(banner).getAllByRole('listitem').map((line) => line.textContent)).toEqual([
        '"Bench press" is no longer available to you. This session keeps a copy of it.',
        'This session moved to My library because it holds a copy of "Back squat".',
        '"Curl" was removed from this session.',
        'The workout "Conditioning" is no longer available to you. Its block stays in this session, no longer linked to it.',
      ]);

      await user.click(within(banner).getByRole('button', { name: 'Dismiss' }));

      await waitFor(() => expect(screen.queryByTestId('session-attention-banner')).not.toBeInTheDocument());
      expect(posts).toEqual([
        { templateId: SESSION_ID, contentType: expect.stringContaining('application/json') as unknown, body: '{}' },
      ]);
    });

    it('keeps the banner and says why when the dismiss fails', async () => {
      serveSessionEditorApi(flagged());
      serveDismissSessionAttention(() => rfc7807(404, 'SESSION_TEMPLATE_NOT_FOUND'));
      const { user } = renderEditor();

      await user.click(await screen.findByRole('button', { name: 'Dismiss' }));

      await waitFor(() => expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual(['This session no longer exists.']));
      expect(screen.getByTestId('session-attention-banner')).toBeInTheDocument();
    });

    it("shows no banner on another trainer's session", async () => {
      serveSessionEditorApi(flagged({ isOwnedByCurrentUser: false, visibility: LibraryVisibility.Public }));
      renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      expect(screen.queryByTestId('session-attention-banner')).not.toBeInTheDocument();
    });
  });

  describe("another coach's public session", () => {
    it('opens read-only with a note, and Copy makes a copy and opens its editor', async () => {
      serveSessionEditorApi(detail({ isOwnedByCurrentUser: false, visibility: LibraryVisibility.Public }));
      const copies = serveCopySession(() => HttpResponse.json(sessionDetail({ templateId: COPY_ID }), { status: 201 }));
      const { user, router } = renderEditor();

      await screen.findByRole('heading', { name: 'Full body C' });
      expect(screen.getByRole('note')).toHaveTextContent('belongs to another trainer');
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Remove block/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Edit block/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Library' })).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: /^Session name/ })).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'Copy to my library' }));
      await waitFor(() => expect(router.state.location.pathname).toBe(`/sessions/${COPY_ID}`));
      expect(copies.paths).toEqual([`/training/session-templates/${SESSION_ID}/copy`]);
    });
  });

  describe('leaving', () => {
    it('asks before leaving with unsaved edits', async () => {
      serveSessionEditorApi(detail());
      const { user, router } = renderEditor();

      await renameTo(user, 'Full body E');
      await user.click(screen.getByRole('button', { name: 'Back to sessions' }));
      expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(ROUTE);
      await user.click(screen.getByRole('button', { name: 'Discard changes' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/sessions'));
    });
  });
});
