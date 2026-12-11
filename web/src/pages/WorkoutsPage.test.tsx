import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import WorkoutEditorPage from '@/pages/WorkoutEditorPage';
import WorkoutsPage from '@/pages/WorkoutsPage';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, problem, rfc7807 } from '@/test/msw/handlers';
import { serveCreateWorkout, serveDeleteWorkout, serveWorkoutDetail, workoutDetail } from '@/test/msw/workouts';
import { OTHER_AMRAP, OWN_PUSH, serveWorkoutsApi, workoutItem, type WorkoutsApi } from '@/test/workouts';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };

function lastList(api: WorkoutsApi): URL {
  const url = api.listRequests().at(-1);
  if (!url) {
    throw new Error('no list request was sent');
  }
  return url;
}

function toastMessages(): string[] {
  return useToastStore.getState().toasts.map((toast) => toast.message);
}

describe('WorkoutsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useToastStore.setState({ toasts: [] });
  });

  it('shows a workout as a card with its format, size, body parts and tags, and no session usage', async () => {
    serveWorkoutsApi();
    renderWithProviders(<WorkoutsPage />, trainer);

    const card = (await screen.findByRole('link', { name: 'Upper push A' })).closest('div.relative') as HTMLElement;
    const push = within(card);
    expect(push.getByText('4 exercises · 14 sets')).toBeInTheDocument();
    expect(push.getByText('Chest')).toBeInTheDocument();
    expect(push.getByText('Sets & reps')).toBeInTheDocument();
    expect(push.getByText('Hypertrophy')).toBeInTheDocument();
    expect(push.getByText('My library')).toBeInTheDocument();
    expect(screen.queryByText(/sessions?\b/i)).not.toBeInTheDocument();
  });

  it('marks only the workouts that need attention, on the card and in the table', async () => {
    const flagged = workoutItem({ templateId: 'b0000000-0000-4000-8000-000000000003', name: 'Legs and core', needsAttention: true });
    serveWorkoutsApi({ items: [OWN_PUSH, flagged, OTHER_AMRAP] });
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    const flaggedCard = (await screen.findByRole('link', { name: 'Legs and core' })).closest('div.relative') as HTMLElement;
    expect(within(flaggedCard).getByText('Needs attention')).toBeInTheDocument();
    expect(within(flaggedCard).getByText('My library')).toBeInTheDocument();
    const plainCard = screen.getByRole('link', { name: 'Upper push A' }).closest('div.relative') as HTMLElement;
    expect(within(plainCard).queryByText('Needs attention')).not.toBeInTheDocument();
    expect(screen.getAllByText('Needs attention')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Table' }));
    const flaggedRow = (await screen.findByRole('link', { name: 'Legs and core' })).closest('tr') as HTMLElement;
    expect(within(flaggedRow).getByText('Needs attention')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Upper push A' }).closest('tr') as HTMLElement).queryByText('Needs attention')).not.toBeInTheDocument();
  });

  it('counts each tab and asks for the inactive tabs one row at a time', async () => {
    const api = serveWorkoutsApi();
    renderWithProviders(<WorkoutsPage />, trainer);

    expect(await screen.findByRole('button', { name: 'All · 36' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('button', { name: 'My library · 24' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Public · 12' })).toBeInTheDocument();

    const countOwners = api.requests.filter((url) => url.searchParams.get('pageSize') === '1').map((url) => url.searchParams.get('owner'));
    expect(countOwners.sort()).toEqual(['Mine', 'Public']);
    expect(lastList(api).searchParams.get('owner')).toBe('All');
    expect(lastList(api).searchParams.get('pageSize')).toBe('12');
  });

  it('switches the tab from page 3 back to page 1 with that tab’s owner', async () => {
    const api = serveWorkoutsApi();
    const { user } = renderWithProviders(<WorkoutsPage />, { ...trainer, initialEntries: ['/workouts?page=3'] });

    await screen.findByRole('link', { name: 'Upper push A' });
    expect(lastList(api).searchParams.get('page')).toBe('3');

    await user.click(await screen.findByRole('button', { name: 'Public · 12' }));

    await waitFor(() => expect(lastList(api).searchParams.get('owner')).toBe('Public'));
    expect(lastList(api).searchParams.get('page')).toBe('1');
    expect(screen.getByRole('button', { name: /^Public · / })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sends a picked filter to the list and returns to page 1', async () => {
    const api = serveWorkoutsApi();
    const { user } = renderWithProviders(<WorkoutsPage />, { ...trainer, initialEntries: ['/workouts?page=2'] });

    await screen.findByRole('link', { name: 'Upper push A' });
    await user.click(screen.getByRole('button', { name: 'Format' }));
    await user.click(await screen.findByRole('checkbox', { name: 'AMRAP' }));

    await waitFor(() => expect(lastList(api).searchParams.getAll('format')).toEqual(['AMRAP']));
    expect(lastList(api).searchParams.get('page')).toBe('1');
    expect(screen.getByRole('button', { name: 'Format1' })).toBeInTheDocument();
  });

  it('sends several picked values of one filter as repeated parameters, and reads a legacy single value', async () => {
    const api = serveWorkoutsApi();
    const { user } = renderWithProviders(<WorkoutsPage />, { ...trainer, initialEntries: ['/workouts?body=Chest'] });

    await screen.findByRole('link', { name: 'Upper push A' });
    expect(lastList(api).searchParams.getAll('bodyPart')).toEqual(['Chest']);

    await user.click(screen.getByRole('button', { name: 'Body part1' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Back' }));

    await waitFor(() => expect(lastList(api).searchParams.getAll('bodyPart')).toEqual(['Back', 'Chest']));
    expect(screen.getByRole('button', { name: 'Body part2' })).toBeInTheDocument();
  });

  it('moves to the next page', async () => {
    const api = serveWorkoutsApi();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await screen.findByRole('link', { name: 'Upper push A' });
    await user.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(lastList(api).searchParams.get('page')).toBe('2'));
  });

  it('shows another trainer’s public workout read-only, with its owner and no delete', async () => {
    serveWorkoutsApi();
    renderWithProviders(<WorkoutsPage />, trainer);

    const card = (await screen.findByRole('link', { name: 'Conditioning' })).closest('div.relative') as HTMLElement;
    const conditioning = within(card);
    expect(conditioning.getByText('by Pat Example')).toBeInTheDocument();
    expect(conditioning.getByText('Public')).toBeInTheDocument();
    expect(conditioning.getByText('AMRAP · 12 min')).toBeInTheDocument();
    expect(conditioning.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete workout Upper push A' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete workout Conditioning' })).not.toBeInTheDocument();
  });

  it('lists the table view with translated body parts, format and library', async () => {
    serveWorkoutsApi();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await screen.findByRole('link', { name: 'Upper push A' });
    await user.click(screen.getByRole('button', { name: 'Table' }));

    const row = (await screen.findByRole('link', { name: 'Conditioning' })).closest('tr') as HTMLElement;
    const conditioning = within(row);
    expect(conditioning.getByText('3 exercises')).toBeInTheDocument();
    expect(conditioning.getByText('Glutes')).toBeInTheDocument();
    expect(conditioning.getByText('AMRAP · 12 min')).toBeInTheDocument();
    expect(conditioning.getByText('Public')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Format' })).toBeInTheDocument();
  });

  it('deletes after confirming and sends the version as a query parameter', async () => {
    const api = serveWorkoutsApi();
    const deletes = serveDeleteWorkout();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Delete workout Upper push A' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete this workout?')).toBeInTheDocument();
    const listRequestsBefore = api.listRequests().length;
    await user.click(within(dialog).getByRole('button', { name: 'Delete workout' }));

    await waitFor(() => expect(deletes.requests).toHaveLength(1));
    expect(deletes.requests[0].pathname).toBe(`/training/workout-templates/${OWN_PUSH.templateId}`);
    expect(deletes.requests[0].searchParams.get('version')).toBe('3');
    await waitFor(() => expect(api.listRequests().length).toBeGreaterThan(listRequestsBefore));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  describe('deleting a workout that own sessions use', () => {
    const SESSIONS = [
      { sessionId: 'c0000000-0000-4000-8000-000000000001', name: 'Full body C', isPublic: true },
      { sessionId: 'c0000000-0000-4000-8000-000000000002', name: 'Legs and core', isPublic: false },
    ];
    const PROMPT = 'Your sessions use this workout';

    function usedInSessions(sessions: unknown) {
      return HttpResponse.json(
        {
          status: 409,
          title: 'Problem',
          errorCode: 'WORKOUT_USED_IN_SESSIONS',
          sessions,
          resolutions: ['MakeSessionsPrivate', 'RemoveFromSessions'],
        },
        { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
      );
    }

    async function confirmDelete(responder: (call: number) => Response | undefined) {
      serveWorkoutsApi();
      const deletes = serveDeleteWorkout(responder);
      const view = renderWithProviders(<WorkoutsPage />, trainer);
      await view.user.click(await screen.findByRole('button', { name: 'Delete workout Upper push A' }));
      await view.user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete workout' }));
      return { deletes, ...view };
    }

    it('lists the sessions, marks the Public one, and resends the delete with the chosen resolution', async () => {
      const { deletes, user } = await confirmDelete((call) => (call === 1 ? usedInSessions(SESSIONS) : undefined));

      const dialog = await screen.findByRole('dialog', { name: PROMPT });
      const links = within(dialog).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['Full body C', 'Legs and core']);
      expect(links[0]).toHaveAttribute('href', `/sessions/${SESSIONS[0]?.sessionId}`);
      expect(links[0]).toHaveAttribute('target', '_blank');
      expect(within(dialog).getAllByText('Public')).toHaveLength(1);
      expect(deletes.requests).toHaveLength(1);

      await user.click(within(dialog).getByRole('button', { name: 'Keep the block in my sessions' }));

      await waitFor(() => expect(deletes.requests).toHaveLength(2));
      expect(deletes.requests.map((url) => url.searchParams.get('publicSessionResolution'))).toEqual([null, 'MakeSessionsPrivate']);
      expect(deletes.requests[1]?.searchParams.get('version')).toBe('3');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
      expect(toastMessages()).toEqual([]);
    });

    it('resends with RemoveFromSessions when the coach removes the block from the sessions', async () => {
      const first = await confirmDelete((call) => (call === 1 ? usedInSessions(SESSIONS) : undefined));
      await first.user.click(await screen.findByRole('button', { name: 'Remove from all sessions' }));
      await waitFor(() => expect(first.deletes.requests).toHaveLength(2));
      expect(first.deletes.requests[1]?.searchParams.get('publicSessionResolution')).toBe('RemoveFromSessions');
    });

    it('sends nothing more on Cancel', async () => {
      const { deletes, user } = await confirmDelete((call) => (call === 1 ? usedInSessions(SESSIONS) : undefined));

      const dialog = await screen.findByRole('dialog', { name: PROMPT });
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument());
      expect(deletes.requests).toHaveLength(1);
      expect(toastMessages()).toEqual([]);
    });

    it('shows the delete-failed message and no prompt when the sessions list is unusable', async () => {
      await confirmDelete((call) => (call === 1 ? usedInSessions([{ sessionId: 'x', name: 'No flag' }]) : undefined));

      await waitFor(() =>
        expect(toastMessages()).toEqual(['Your sessions use this workout. Delete again and choose what happens to them.']),
      );
      expect(screen.queryByRole('dialog', { name: PROMPT })).not.toBeInTheDocument();
    });
  });

  it('explains a version conflict and refetches the list', async () => {
    const api = serveWorkoutsApi();
    serveDeleteWorkout(() => rfc7807(409, 'WORKOUT_TEMPLATE_VERSION_CONFLICT'));
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Delete workout Upper push A' }));
    const listRequestsBefore = api.listRequests().length;
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete workout' }));

    await waitFor(() =>
      expect(toastMessages()).toEqual(['This workout was changed elsewhere. Please try again.']),
    );
    await waitFor(() => expect(api.listRequests().length).toBeGreaterThan(listRequestsBefore));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains that a workout that is not yours cannot be deleted', async () => {
    serveWorkoutsApi();
    serveDeleteWorkout(() => rfc7807(403, 'WORKOUT_TEMPLATE_NOT_OWNED'));
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Delete workout Upper push A' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete workout' }));

    await waitFor(() => expect(toastMessages()).toEqual(['You can only change your own workouts.']));
  });

  it('creates the workout with its format numbers and opens the editor route', async () => {
    serveWorkoutsApi();
    const created = workoutDetail({ templateId: 'b0000000-0000-4000-8000-0000000000aa', name: 'Finisher AMRAP' });
    const api = serveCreateWorkout(created);
    serveWorkoutDetail(created);
    serveExercisesApi();
    const { user, router } = renderWithProviders(
      [
        { path: '/workouts', element: <WorkoutsPage /> },
        { path: '/workouts/:templateId', element: <WorkoutEditorPage /> },
      ],
      { ...trainer, initialEntries: ['/workouts'] },
    );

    await user.click(await screen.findByRole('button', { name: 'New workout' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).queryByRole('tab')).not.toBeInTheDocument();
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Finisher AMRAP');
    await user.click(within(drawer).getByRole('button', { name: 'AMRAP' }));
    const timeCap = within(drawer).getByRole('textbox', { name: /^Time cap/ });
    expect(timeCap).toHaveValue('12');
    await user.clear(timeCap);
    await user.type(timeCap, '15');
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await screen.findByRole('heading', { name: 'Finisher AMRAP' })).toBeInTheDocument();
    expect(api.bodies).toEqual([
      {
        name: 'Finisher AMRAP',
        defaultFormat: 'AMRAP',
        defaultFormatConfig: { timeCapSeconds: 900 },
        visibility: 'Private',
      },
    ]);
    expect(router.state.location.pathname).toBe('/workouts/b0000000-0000-4000-8000-0000000000aa');
  });

  it('fills the drawer from the Circuit preset, keeps it editable and sends the setup', async () => {
    serveWorkoutsApi();
    const api = serveCreateWorkout();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'New workout' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Kettlebell circuit');
    const circuit = within(drawer).getByRole('button', { name: /^Circuit/ });
    await user.click(circuit);
    expect(circuit).toHaveAttribute('aria-pressed', 'true');
    expect(within(drawer).getByRole('button', { name: 'Each set' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(within(drawer).getByRole('button', { name: 'More rounds' }));
    expect(circuit).toHaveAttribute('aria-pressed', 'false');
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    await waitFor(() => expect(api.bodies).toHaveLength(1));
    expect(api.bodies[0]).toMatchObject({
      defaultFormat: 'Standard',
      defaultFormatConfig: { totalRounds: 4, restBetweenRoundsSeconds: 60, scoring: 'Sets' },
      restBetweenExercisesSeconds: 15,
    });
  });

  it('refuses an AMRAP without a cap with a translated error toast and no request', async () => {
    serveWorkoutsApi();
    const api = serveCreateWorkout();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'New workout' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Finisher');
    await user.click(within(drawer).getByRole('button', { name: 'AMRAP' }));
    await user.clear(within(drawer).getByRole('textbox', { name: /^Time cap/ }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    await waitFor(() => expect(toastMessages()).toHaveLength(1));
    expect(toastMessages()[0]).not.toMatch(/workoutsPage\./);
    expect(api.bodies).toHaveLength(0);
  });

  it('refuses an empty name without sending anything', async () => {
    serveWorkoutsApi();
    const api = serveCreateWorkout();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'New workout' }));
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent('Enter a name for the workout.');
    expect(within(drawer).getByRole('textbox', { name: /^Name/ })).toHaveAttribute('aria-invalid', 'true');
    expect(api.bodies).toHaveLength(0);
  });

  it('marks an invalid format number on the same screen and sends nothing', async () => {
    serveWorkoutsApi();
    const api = serveCreateWorkout();
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'New workout' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Finisher AMRAP');
    await user.click(within(drawer).getByRole('button', { name: 'AMRAP' }));
    await user.clear(within(drawer).getByRole('textbox', { name: /^Time cap/ }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await within(drawer).findByRole('alert')).toBeInTheDocument();
    expect(within(drawer).getByRole('textbox', { name: /^Time cap/ })).toHaveAttribute('aria-invalid', 'true');
    expect(api.bodies).toHaveLength(0);
  });

  it('keeps the drawer open and shows the error when the server rejects the create', async () => {
    serveWorkoutsApi();
    serveCreateWorkout(workoutDetail(), () => problem(400, 'INVALID_WORKOUT'));
    const { user, router } = renderWithProviders(<WorkoutsPage />, { ...trainer, initialEntries: ['/workouts'] });

    await user.click(await screen.findByRole('button', { name: 'New workout' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Upper push B');
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent("Couldn't create the workout.");
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(drawer).getByRole('textbox', { name: /^Name/ })).toHaveValue('Upper push B');
    expect(router.state.location.pathname).toBe('/workouts');
  });

  it('shows an error with Retry and recovers on retry', async () => {
    // Fail only the first full-page request; the one-row tab counts are not what this test is about.
    let pageRequests = 0;
    serveWorkoutsApi({
      listResponder: (_call, url) => {
        if (url.searchParams.get('pageSize') === '1') {
          return undefined;
        }
        pageRequests += 1;
        return pageRequests === 1 ? new HttpResponse(null, { status: 500 }) : undefined;
      },
      items: [OTHER_AMRAP],
    });
    const { user } = renderWithProviders(<WorkoutsPage />, trainer);

    expect(await screen.findByText("Couldn't load the workouts.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Conditioning' })).toBeInTheDocument();
  });
});
