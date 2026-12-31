import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import {
  LibraryVisibility,
  MovementType,
  SetType,
  WorkoutAttentionReason,
  WorkoutFormat,
  type SessionExercise,
  type WorkoutTemplateResponse,
} from '@/api/generated';
import WorkoutEditorPage from '@/pages/WorkoutEditorPage';
import { HttpResponse, apiUrl, http, problem, rfc7807 } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { serveDismissAttention, serveSaveExerciseCopy, updateRuleViolation, workoutDetail } from '@/test/msw/workouts';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';
import { SQUAT } from '@/test/exercises';
import { TAG_FINISHER, TAG_HYPERTROPHY, serveWorkoutEditorApi } from '@/test/workouts';

const trainer = { auth: { roles: ['Trainer'] } };
const ROUTE = '/workouts/b0000000-0000-4000-8000-000000000009';

function exercise(name: string, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, weightKg: 80 }],
    ...overrides,
  };
}

function detail(overrides: Partial<WorkoutTemplateResponse> = {}): WorkoutTemplateResponse {
  return workoutDetail({
    defaultExercises: [exercise('Bench', { order: 1 }), exercise('Row', { order: 2 })],
    version: 4,
    ...overrides,
  });
}

function renderEditor() {
  return renderWithProviders(
    [
      { path: '/workouts/:templateId', element: <WorkoutEditorPage /> },
      { path: '/workouts', element: <div data-testid="library-route" /> },
    ],
    { ...trainer, initialEntries: [ROUTE] },
  );
}

async function save(user: ReturnType<typeof renderEditor>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Save' }));
}

describe('WorkoutEditorPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  describe('loading states', () => {
    it('shows the workout once it is loaded', async () => {
      serveWorkoutEditorApi(detail());
      renderEditor();
      expect(await screen.findByRole('heading', { name: 'Upper push B' })).toBeInTheDocument();
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    });

    it('shows a not-found state with a link back to the library on a 404', async () => {
      server.use(http.get(apiUrl('/training/workout-templates/:templateId'), () => rfc7807(404, 'WORKOUT_TEMPLATE_NOT_FOUND')));
      renderEditor();
      expect(await screen.findByText('Workout not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to workouts' })).toHaveAttribute('href', '/workouts');
    });

    it('offers a retry when the load fails', async () => {
      let calls = 0;
      serveWorkoutEditorApi(detail());
      server.use(
        http.get(apiUrl('/training/workout-templates/:templateId'), () => {
          calls += 1;
          return calls === 1 ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(detail());
        }),
      );
      const { user } = renderEditor();
      expect(await screen.findByText("Couldn't load this workout.")).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByRole('heading', { name: 'Upper push B' })).toBeInTheDocument();
    });
  });

  describe('a failed background refetch', () => {
    it('keeps the editor, the edited value and the leave guard', async () => {
      let fail = false;
      serveWorkoutEditorApi(detail());
      server.use(
        http.get(apiUrl('/training/workout-templates/:templateId'), () => (fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(detail()))),
      );
      const { user, router, queryClient } = renderEditor();

      const name = await screen.findByRole('textbox', { name: /^Name/ });
      await user.type(name, ' edited');
      fail = true;
      await queryClient.refetchQueries({ queryKey: ['workouts', 'detail'] });
      await waitFor(() => expect(queryClient.getQueryState(['workouts', 'detail', 'b0000000-0000-4000-8000-000000000009'])?.status).toBe('error'));

      expect(screen.queryByText("Couldn't load this workout.")).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue('Upper push B edited');
      await user.click(screen.getByRole('button', { name: 'Back to workouts' }));
      expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(ROUTE);
    });
  });

  describe('read-only workout of another trainer', () => {
    it('offers no save, visibility, library or editing, but still takes tags', async () => {
      const api = serveWorkoutEditorApi(detail({ isOwn: false, visibility: LibraryVisibility.Public }));
      const { user } = renderEditor();

      await screen.findByRole('heading', { name: 'Upper push B' });
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Private ·/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Exercises' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Reorder / })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Remove Bench/ })).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: /^Name/ })).toBeDisabled();
      expect(screen.getByRole('note')).toHaveTextContent('belongs to another trainer');
      for (const row of screen.getAllByTestId('workout-exercise-row')) {
        expect(row).not.toHaveAttribute('role');
        expect(row).not.toHaveAttribute('aria-roledescription');
      }

      const tags = screen.getByRole('button', { name: 'Assign tags' });
      await waitFor(() => expect(tags).toBeEnabled());
      await user.click(tags);
      await user.click(await screen.findByText('Finisher'));
      await waitFor(() => expect(api.tagRequests).toEqual([[TAG_FINISHER.tagId]]));
    });
  });

  describe('saving', () => {
    // The request shape per format is proven in workoutEditorModel.test.ts; here only that the UI edits reach it.
    it('saves one request with the edits made in the UI and the loaded version', async () => {
      const api = serveWorkoutEditorApi(detail({ restBetweenSetsSeconds: 90 }));
      const { user } = renderEditor();

      await user.type(await screen.findByRole('textbox', { name: 'Bench, set 1: reps up to' }), '8');
      await user.click(screen.getByRole('button', { name: 'Superset Row with the exercise above' }));
      const rest = screen.getByRole('textbox', { name: 'Rest between sets' });
      await user.clear(rest);
      await user.type(rest, '75');
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const body = api.updates.bodies[0];
      expect(body).toMatchObject({ version: 4, restBetweenSetsSeconds: 75 });
      expect(body?.defaultExercises?.map((item) => item.supersetGroup)).toEqual([1, 1]);
      expect(body?.defaultExercises?.[0]?.sets?.[0]).toMatchObject({ repsMax: 8 });
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    });

    it('sends the next version after a second save', async () => {
      const api = serveWorkoutEditorApi(detail());
      const { user } = renderEditor();

      const name = await screen.findByRole('textbox', { name: /^Name/ });
      await user.type(name, '!');
      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
      await user.type(name, '?');
      await save(user);
      await waitFor(() => expect(api.updates.bodies).toHaveLength(2));
      expect(api.updates.bodies.map((body) => body.version)).toEqual([4, 5]);
    });

    it('sends an edited AMRAP time cap in seconds', async () => {
      const api = serveWorkoutEditorApi(
        detail({
          defaultFormat: WorkoutFormat.AMRAP,
          defaultFormatConfig: { timeCapSeconds: 720 },
        }),
      );
      const { user } = renderEditor();

      const cap = await screen.findByRole('textbox', { name: 'Time cap' });
      expect(screen.getByRole('button', { name: 'Rounds + reps' })).toHaveAttribute('aria-pressed', 'true');
      await user.clear(cap);
      await user.type(cap, '15');
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const body = api.updates.bodies[0];
      expect(body).toMatchObject({ defaultFormat: 'AMRAP', defaultFormatConfig: { timeCapSeconds: 900 } });
    });

    it('sends a For time step with the measure and target picked in the UI', async () => {
      const api = serveWorkoutEditorApi(
        detail({
          defaultFormat: WorkoutFormat.ForTime,
          defaultFormatConfig: { timeCapSeconds: 1200 },
          defaultExercises: [exercise('Run', { order: 1, sets: [{ setNumber: 1, type: SetType.Normal }] })],
        }),
      );
      const { user } = renderEditor();

      await user.selectOptions(await screen.findByRole('combobox', { name: 'Measure for Run' }), 'Distance');
      await user.type(screen.getByRole('textbox', { name: 'Target for Run' }), '800');
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const step = api.updates.bodies[0]?.defaultExercises?.[0];
      expect(step).toMatchObject({ movementType: 'Distance' });
      expect(step?.sets?.[0]).toMatchObject({ distanceMeters: 800 });
    });

    it('lets each EMOM minute go to one exercise and sends the picked minutes as slots', async () => {
      const api = serveWorkoutEditorApi(
        detail({
          defaultFormat: WorkoutFormat.EMOM,
          defaultFormatConfig: { intervalSeconds: 60, totalRounds: 4 },
          defaultExercises: [exercise('Swing', { order: 1, slots: [1, 3] }), exercise('Burpee', { order: 2, slots: [2] })],
        }),
      );
      const { user } = renderEditor();

      const burpee = await screen.findByRole('group', { name: 'Runs in minutes: Burpee' });
      expect(within(burpee).getByRole('button', { name: 'Minute 1' })).toBeDisabled();
      expect(within(burpee).getByRole('button', { name: 'Minute 2' })).toHaveAttribute('aria-pressed', 'true');
      const strip = screen.getByRole('img', { name: 'EMOM minute plan' });
      expect(within(strip).getAllByText('Rest')).toHaveLength(1);

      await user.click(within(burpee).getByRole('button', { name: 'Minute 4' }));
      expect(within(strip).queryByText('Rest')).not.toBeInTheDocument();
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]?.defaultExercises?.map((item) => item.slots)).toEqual([[1, 3], [2, 4]]);
      expect(api.updates.bodies[0]?.defaultFormatConfig).toEqual({ intervalSeconds: 60, totalRounds: 4 });
    });

    it('sends the Tabata rounds as slots and a trimmed goal, and leaves a blank goal out', async () => {
      const api = serveWorkoutEditorApi(
        detail({
          defaultFormat: WorkoutFormat.Tabata,
          defaultFormatConfig: { workSeconds: 20, restSeconds: 10, totalRounds: 4 },
          defaultExercises: [exercise('Air bike', { order: 1, slots: [1], goal: 'Max calories' }), exercise('Row', { order: 2, slots: [2] })],
        }),
      );
      const { user } = renderEditor();

      const rounds = await screen.findByRole('group', { name: 'Runs in rounds: Air bike' });
      await user.click(within(rounds).getByRole('button', { name: 'Round 3' }));
      const goal = screen.getByRole('textbox', { name: 'Goal for Air bike' });
      expect(goal).toHaveValue('Max calories');
      await user.type(goal, '  ');
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const [bike, row] = api.updates.bodies[0]?.defaultExercises ?? [];
      expect(bike?.slots).toEqual([1, 3]);
      expect(bike?.goal).toBe('Max calories');
      expect(row?.goal).toBeUndefined();
      expect(api.updates.bodies[0]?.defaultFormatConfig).toEqual({ workSeconds: 20, restSeconds: 10, totalRounds: 4 });
    });

    it('shows the Tabata goal disabled on another trainer’s workout', async () => {
      serveWorkoutEditorApi(
        detail({
          isOwn: false,
          defaultFormat: WorkoutFormat.Tabata,
          defaultFormatConfig: { workSeconds: 20, restSeconds: 10, totalRounds: 4 },
          defaultExercises: [exercise('Air bike', { order: 1, slots: [1], goal: 'Max calories' })],
        }),
      );
      renderEditor();

      expect(await screen.findByRole('textbox', { name: 'Goal for Air bike' })).toBeDisabled();
    });

    it('never sends a goal outside Tabata, even when the workout had one before the format was switched', async () => {
      const api = serveWorkoutEditorApi(
        detail({
          defaultFormat: WorkoutFormat.Tabata,
          defaultFormatConfig: { workSeconds: 20, restSeconds: 10, totalRounds: 4 },
          defaultExercises: [exercise('Air bike', { order: 1, slots: [1], goal: 'Max calories' })],
        }),
      );
      const { user } = renderEditor();

      await user.click(await screen.findByRole('button', { name: 'AMRAP' }));
      expect(screen.queryByRole('textbox', { name: 'Goal for Air bike' })).not.toBeInTheDocument();
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]?.defaultExercises?.every((item) => item.goal === undefined)).toBe(true);
    });

    it('caps the Tabata goal input at 60 characters', async () => {
      serveWorkoutEditorApi(
        detail({
          defaultFormat: WorkoutFormat.Tabata,
          defaultFormatConfig: { workSeconds: 20, restSeconds: 10, totalRounds: 4 },
          defaultExercises: [exercise('Air bike', { order: 1, slots: [1] })],
        }),
      );
      renderEditor();

      expect(await screen.findByRole('textbox', { name: 'Goal for Air bike' })).toHaveAttribute('maxlength', '60');
    });

    it('hides the rest defaults and saves the new format when the format is switched', async () => {
      const api = serveWorkoutEditorApi(detail({ restBetweenSetsSeconds: 90 }));
      const { user } = renderEditor();

      await user.click(await screen.findByRole('button', { name: 'AMRAP' }));
      expect(screen.queryByRole('textbox', { name: 'Rest between sets' })).not.toBeInTheDocument();
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      expect(api.updates.bodies[0]).toMatchObject({ defaultFormat: 'AMRAP', defaultFormatConfig: { timeCapSeconds: 720 } });
    });

    it('adds a library exercise with + and saves it with default sets', async () => {
      const api = serveWorkoutEditorApi(detail({ defaultExercises: [] }));
      const { user } = renderEditor();

      const add = await screen.findByRole('button', { name: 'Add Barbell back squat' });
      expect(add.closest('[role="button"]')).toBeNull();
      await user.click(add);
      expect(screen.getAllByTestId('workout-exercise-row')).toHaveLength(1);
      await save(user);

      await waitFor(() => expect(api.updates.bodies).toHaveLength(1));
      const added = api.updates.bodies[0]?.defaultExercises?.[0];
      expect(added).toMatchObject({ exerciseExternalId: SQUAT.exerciseId, exerciseName: 'Barbell back squat', order: 1 });
      expect(added?.sets).toHaveLength(3);
    });

    it('blocks the save and names the field when a rep range tops out at its bottom', async () => {
      const api = serveWorkoutEditorApi(detail());
      const { user } = renderEditor();

      const max = await screen.findByRole('textbox', { name: 'Bench, set 1: reps up to' });
      await user.type(max, '6');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('The top of a rep range must be higher than the bottom');
      expect(max).toHaveAttribute('aria-invalid', 'true');
      expect(api.updates.bodies).toHaveLength(0);
    });

    it('says what is wrong with a later set while the row is collapsed', async () => {
      const sets = [1, 2].map((setNumber) => ({ setNumber, type: SetType.Normal, reps: 6, weightKg: 80 }));
      serveWorkoutEditorApi(detail({ defaultExercises: [exercise('Bench', { order: 1, sets })] }));
      const { user } = renderEditor();

      const rpe = await screen.findByRole('textbox', { name: 'Bench, set 2: RPE' });
      await user.type(rpe, '15');
      await save(user);
      // The page's own error line repeats the message, so only the exercise's row counts here.
      const row = within(rpe.closest('li')!);
      const message = 'RPE must be between 1 and 10.';
      expect(await row.findByText(message)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Collapse Bench' }));
      expect(screen.queryByRole('textbox', { name: 'Bench, set 2: RPE' })).not.toBeInTheDocument();
      expect(row.getByText(message)).toBeInTheDocument();
    });

    it('blocks the save when a rest value is above 600 seconds', async () => {
      const api = serveWorkoutEditorApi(detail());
      const { user } = renderEditor();

      await user.type(await screen.findByRole('textbox', { name: 'Rest between exercises' }), '601');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('Rest must be between 0 and 600 seconds.');
      expect(api.updates.bodies).toHaveLength(0);
    });
  });

  describe('save errors', () => {
    it('keeps the edits on a version conflict, says so, and reloads the server copy on request', async () => {
      const api = serveWorkoutEditorApi(detail(), {
        updateResponder: () => rfc7807(409, 'WORKOUT_TEMPLATE_VERSION_CONFLICT'),
      });
      const { user } = renderEditor();

      const name = await screen.findByRole('textbox', { name: /^Name/ });
      await user.type(name, ' edited');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('was changed elsewhere');
      expect(name).toHaveValue('Upper push B edited');
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(api.updates.bodies).toHaveLength(1);

      await user.click(screen.getByRole('button', { name: 'Discard my edits and reload' }));
      await waitFor(() => expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue('Upper push B'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    describe('making the workout private while own public sessions use it', () => {
      const SESSIONS = [{ sessionId: 'c0000000-0000-4000-8000-000000000001', name: 'Full body C' }];
      const PROMPT = 'Your public sessions use this workout';

      function usedInPublicSession(sessions: unknown) {
        return HttpResponse.json(
          {
            status: 409,
            title: 'Problem',
            errorCode: 'WORKOUT_USED_IN_PUBLIC_SESSION',
            publicSessions: sessions,
            resolutions: ['MakeSessionsPrivate', 'RemoveFromSessions'],
          },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }

      async function saveAsPrivate(updateResponder: (call: number) => Response | undefined) {
        const api = serveWorkoutEditorApi(detail({ visibility: LibraryVisibility.Public }), { updateResponder });
        const view = renderEditor();
        await view.user.click(await screen.findByRole('button', { name: 'Private · only you' }));
        await save(view.user);
        return { api, ...view };
      }

      it('lists the sessions, then resends the same save with the chosen resolution', async () => {
        const { api, user } = await saveAsPrivate((call) => (call === 1 ? usedInPublicSession(SESSIONS) : undefined));

        const dialog = await screen.findByRole('dialog', { name: PROMPT });
        const link = within(dialog).getByRole('link', { name: 'Full body C' });
        expect(link).toHaveAttribute('href', `/sessions/${SESSIONS[0]?.sessionId}`);
        expect(link).toHaveAttribute('target', '_blank');
        expect(api.updates.bodies).toHaveLength(1);
        expect(api.updates.bodies[0]?.publicSessionResolution).toBeUndefined();

        await user.click(within(dialog).getByRole('button', { name: 'Make them My library' }));

        await waitFor(() => expect(api.updates.bodies).toHaveLength(2));
        expect(api.updates.bodies[1]).toMatchObject({ visibility: 'Private', version: 4, publicSessionResolution: 'MakeSessionsPrivate' });
        await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      });

      it('resends with RemoveFromSessions when the coach removes the workout from the sessions', async () => {
        const removed = await saveAsPrivate((call) => (call === 1 ? usedInPublicSession(SESSIONS) : undefined));
        await removed.user.click(await screen.findByRole('button', { name: 'Remove from all sessions' }));
        await waitFor(() => expect(removed.api.updates.bodies).toHaveLength(2));
        expect(removed.api.updates.bodies[1]?.publicSessionResolution).toBe('RemoveFromSessions');
      });

      it('sends nothing more when the coach edits the sessions first', async () => {
        const { api, user } = await saveAsPrivate((call) => (call === 1 ? usedInPublicSession(SESSIONS) : undefined));

        await user.click(await screen.findByRole('button', { name: 'Edit the sessions first' }));

        await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
        expect(api.updates.bodies).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
      });
    });

    it('lists the private exercises on a refused public save, keeps the edits and offers no reload', async () => {
      // Row is an exercise copy: the refusal lists it by its stored name, like a private exercise.
      const api = serveWorkoutEditorApi(detail({ visibility: LibraryVisibility.Public, exerciseCopies: [{ copyId: 'e-Row', name: 'Row' }] }), {
        updateResponder: () =>
          HttpResponse.json(
            {
              status: 409,
              title: 'Problem',
              errorCode: 'WORKOUT_TEMPLATE_HAS_PRIVATE_EXERCISES',
              privateExercises: [
                { exerciseId: 'e-Bench', name: 'Bench' },
                { exerciseId: 'e-Row', name: 'Row' },
              ],
            },
            { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
          ),
      });
      const { user } = renderEditor();

      const name = await screen.findByRole('textbox', { name: /^Name/ });
      await user.type(name, ' edited');
      await save(user);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('These exercises are private: Bench, Row.');
      expect(alert).toHaveTextContent('make them shared');
      expect(screen.queryByRole('button', { name: 'Discard my edits and reload' })).not.toBeInTheDocument();
      expect(name).toHaveValue('Upper push B edited');
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
      expect(api.updates.bodies).toHaveLength(1);
    });

    it.each([
      ['WORKOUT_SLOT_CONFLICT', 'Two exercises claim the same minute or round'],
      ['WORKOUT_SLOTS_INVALID', 'must be between 1 and the total number of rounds'],
      ['WORKOUT_SUPERSET_INVALID', 'A superset needs at least two exercises next to each other.'],
      ['WORKOUT_EXERCISE_ORDER_DUPLICATE', 'Two exercises ended up in the same position'],
      ['WORKOUT_FORMAT_FIELD_NOT_ALLOWED', "doesn't apply to this workout format"],
      ['OUT_OF_RANGE', 'Value is out of the allowed range.'],
    ])('maps the 400 code %s to a message', async (code, message) => {
      serveWorkoutEditorApi(detail(), { updateResponder: () => updateRuleViolation(code) });
      const { user } = renderEditor();

      await user.type(await screen.findByRole('textbox', { name: /^Name/ }), '!');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
    });

    it('says a workout is not the caller’s own on a 403', async () => {
      serveWorkoutEditorApi(detail(), { updateResponder: () => problem(403, 'WORKOUT_TEMPLATE_NOT_OWNED') });
      const { user } = renderEditor();

      await user.type(await screen.findByRole('textbox', { name: /^Name/ }), '!');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('You can only change your own workouts.');
    });
  });

  describe('exercise changes that need attention', () => {
    const TEMPLATE_ID = 'b0000000-0000-4000-8000-000000000009';
    const COPY_ID = 'c0000000-0000-4000-8000-0000000000c1';
    const AT = '2026-12-06T10:00:00Z';
    const JSON_BODY = { contentType: expect.stringContaining('application/json') as unknown, body: '{}' };

    /** The owner's workout whose first row is a copy of a now-private exercise, with the three kinds of note. */
    function flagged(overrides: Partial<WorkoutTemplateResponse> = {}) {
      return detail({
        defaultExercises: [exercise('Bench', { order: 1, exerciseExternalId: COPY_ID }), exercise('Row', { order: 2 })],
        exerciseCopies: [{ copyId: COPY_ID, name: 'Bench' }],
        attention: [
          { reason: WorkoutAttentionReason.ExerciseCopied, exerciseName: 'Bench', copyId: COPY_ID, createdAt: AT },
          { reason: WorkoutAttentionReason.MadePrivate, exerciseName: 'Squat', createdAt: AT },
          { reason: WorkoutAttentionReason.ExerciseRemoved, exerciseName: 'Curl', createdAt: AT },
        ],
        ...overrides,
      });
    }

    /** Serves the editor with `first`; the returned setter swaps what the next GET answers. */
    function serveFlagged(first: WorkoutTemplateResponse) {
      let current = first;
      serveWorkoutEditorApi(first);
      server.use(http.get(apiUrl('/training/workout-templates/:templateId'), () => HttpResponse.json(current)));
      return (next: WorkoutTemplateResponse) => {
        current = next;
      };
    }

    const benchRow = () => screen.getAllByTestId('workout-exercise-row')[0] as HTMLElement;

    it('shows one line per note without naming anyone else, and dismisses them with an empty JSON body', async () => {
      const first = flagged();
      const setNext = serveFlagged(first);
      const posts = serveDismissAttention(() => {
        setNext({ ...first, attention: [] });
        return undefined;
      });
      const { user } = renderEditor();

      const banner = await screen.findByTestId('workout-attention-banner');
      expect(within(banner).getAllByRole('listitem').map((line) => line.textContent)).toEqual([
        '"Bench" is no longer available to you. This workout keeps a copy of it.',
        'This workout moved to My library because it holds a copy of "Squat".',
        '"Curl" was removed from this workout.',
      ]);

      await user.click(within(banner).getByRole('button', { name: 'Dismiss' }));

      await waitFor(() => expect(screen.queryByTestId('workout-attention-banner')).not.toBeInTheDocument());
      expect(posts).toEqual([{ id: TEMPLATE_ID, ...JSON_BODY }]);
    });

    it('keeps the banner and says why when the dismiss fails', async () => {
      serveFlagged(flagged());
      serveDismissAttention(() => problem(404, 'WORKOUT_TEMPLATE_NOT_FOUND'));
      const { user } = renderEditor();

      await user.click(await screen.findByRole('button', { name: 'Dismiss' }));

      await waitFor(() => expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual(['This workout no longer exists.']));
      expect(screen.getByTestId('workout-attention-banner')).toBeInTheDocument();
    });

    it('marks a copy row with a Copy chip, saves it as an own exercise with an empty JSON body and reloads the workout', async () => {
      const first = flagged();
      const setNext = serveFlagged(first);
      const posts = serveSaveExerciseCopy(() => {
        setNext(detail({ version: 5 }));
        return undefined;
      });
      const { user } = renderEditor();

      await screen.findByTestId('workout-attention-banner');
      const [bench, row] = screen.getAllByTestId('workout-exercise-row') as [HTMLElement, HTMLElement];
      expect(within(bench).getByText('Copy')).toBeInTheDocument();
      expect(within(row).queryByText('Copy')).not.toBeInTheDocument();
      expect(within(row).queryByRole('button', { name: 'Save as my exercise' })).not.toBeInTheDocument();
      expect(within(bench).queryByRole('link')).not.toBeInTheDocument();

      await user.click(within(bench).getByRole('button', { name: 'Save as my exercise' }));

      await waitFor(() => expect(screen.queryByTestId('workout-attention-banner')).not.toBeInTheDocument());
      expect(within(benchRow()).queryByText('Copy')).not.toBeInTheDocument();
      expect(posts).toEqual([{ id: COPY_ID, ...JSON_BODY }]);
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual(['"Bench press" is now in your exercises.']);
    });

    it('holds "Save as my exercise" back while the draft has unsaved changes, and offers it again once saved', async () => {
      serveFlagged(flagged());
      const posts = serveSaveExerciseCopy();
      const { user } = renderEditor();

      await user.type(await screen.findByRole('textbox', { name: /^Name/ }), ' edited');
      const button = within(benchRow()).getByRole('button', { name: 'Save as my exercise' });
      expect(button).toBeDisabled();
      expect(within(benchRow()).getByText('Save your changes first.')).toBeInTheDocument();
      expect(button).toHaveAccessibleDescription('Save your changes first.');

      await save(user);

      await waitFor(() => expect(within(benchRow()).getByRole('button', { name: 'Save as my exercise' })).toBeEnabled());
      expect(within(benchRow()).queryByText('Save your changes first.')).not.toBeInTheDocument();
      expect(posts).toEqual([]);
    });

    it('says so and reloads when the copy is already gone', async () => {
      const first = flagged();
      const setNext = serveFlagged(first);
      serveSaveExerciseCopy(() => {
        setNext(detail({ version: 5 }));
        return new HttpResponse(null, { status: 404 });
      });
      const { user } = renderEditor();

      await user.click(await screen.findByRole('button', { name: 'Save as my exercise' }));

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Save as my exercise' })).not.toBeInTheDocument());
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual(["Couldn't save the exercise."]);
    });

    it('shows another trainer’s workout as plain rows: no banner, no chip, no save action', async () => {
      serveFlagged(flagged({ isOwn: false, visibility: LibraryVisibility.Public }));
      renderEditor();

      await screen.findByRole('heading', { name: 'Upper push B' });
      expect(screen.queryByTestId('workout-attention-banner')).not.toBeInTheDocument();
      expect(screen.queryByText('Copy')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save as my exercise' })).not.toBeInTheDocument();
    });
  });

  describe('tags and leaving', () => {
    it('takes the workout’s tags from the workout itself and replaces them on the tags endpoint', async () => {
      const api = serveWorkoutEditorApi(detail({ tags: [TAG_HYPERTROPHY] }));
      const { user } = renderEditor();

      const tags = await screen.findByRole('button', { name: 'Assign tags' });
      await waitFor(() => expect(tags).toBeEnabled());
      await user.click(tags);
      await user.click(await screen.findByText('Finisher'));

      // The picked tag is added to the one the workout came with; no workout list is requested (it is not served).
      await waitFor(() => expect(api.tagRequests).toEqual([[TAG_HYPERTROPHY.tagId, TAG_FINISHER.tagId]]));
      expect(api.updates.bodies).toHaveLength(0);
    });

    it('creates a tag through the full dialog, sends its colour and description, and assigns it to the workout', async () => {
      const api = serveWorkoutEditorApi(detail({ tags: [TAG_HYPERTROPHY] }));
      const { user } = renderEditor();

      const tags = await screen.findByRole('button', { name: 'Assign tags' });
      await waitFor(() => expect(tags).toBeEnabled());
      await user.click(tags);
      await user.click(await screen.findByRole('button', { name: 'Create tag' }));
      const dialog = await screen.findByRole('dialog', { name: 'Create a new tag' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Mobility');
      await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'Range of motion');
      await user.click(within(dialog).getByRole('radio', { name: 'Purple' }));
      await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));

      await waitFor(() =>
        expect(api.tagCreates).toEqual([{ name: 'Mobility', colorHex: '#8B5CF6', description: 'Range of motion' }]),
      );
      await waitFor(() => expect(api.tagRequests).toEqual([[TAG_HYPERTROPHY.tagId, 'a0000000-0000-4000-8000-0000000000bb']]));
      expect(api.updates.bodies).toHaveLength(0);
    });

    it('on a duplicate tag name from the create dialog shows a toast, keeps the dialog open and assigns nothing', async () => {
      const api = serveWorkoutEditorApi(detail({ tags: [TAG_HYPERTROPHY] }));
      server.use(http.post(apiUrl('/trainer/food-tags'), () => problem(409, 'FOOD_TAG_NAME_ALREADY_EXISTS')));
      useToastStore.setState({ toasts: [] });
      const { user } = renderEditor();

      const tags = await screen.findByRole('button', { name: 'Assign tags' });
      await waitFor(() => expect(tags).toBeEnabled());
      await user.click(tags);
      await user.click(await screen.findByRole('button', { name: 'Create tag' }));
      const dialog = await screen.findByRole('dialog', { name: 'Create a new tag' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'finisher');
      await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));

      await waitFor(() =>
        expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual(['A tag with this name already exists.']),
      );
      expect(screen.getByRole('dialog', { name: 'Create a new tag' })).toBeInTheDocument();
      expect(api.tagRequests).toEqual([]);
      expect(api.updates.bodies).toHaveLength(0);
    });

    it('asks before leaving with unsaved edits and leaves silently once saved', async () => {
      serveWorkoutEditorApi(detail());
      const { user, router } = renderEditor();

      await user.type(await screen.findByRole('textbox', { name: /^Name/ }), '!');
      await user.click(screen.getByRole('button', { name: 'Back to workouts' }));
      expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(ROUTE);

      await user.click(screen.getByRole('button', { name: 'Keep editing' }));
      await save(user);
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
      await user.click(screen.getByRole('button', { name: 'Back to workouts' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/workouts'));
    });
  });
});
