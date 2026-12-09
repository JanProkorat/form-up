import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { serveCreateSession, sessionDetail } from '@/test/msw/sessions';
import { TEMPLATE_ID, serveTemplateEditorApi, templateDetail, templateProblem } from '@/test/trainingTemplateEditor';
import { exerciseSummary } from '@/test/exercises';
import { useToastStore } from '@/stores/toast';

function renderEditor() {
  return renderWithProviders(
    [
      { path: '/training-templates/:templateId', element: <TrainingTemplateEditorPage /> },
      { path: '/training-templates', element: <div /> },
    ],
    { auth: { roles: ['Trainer'] }, initialEntries: [`/training-templates/${TEMPLATE_ID}`] },
  );
}

/** The exercise detail the body-part tags read; `search` falls through to the list handler. */
function serveExerciseDetail() {
  server.use(
    http.get(apiUrl('/exercises/:exerciseId'), ({ params }) =>
      params.exerciseId === 'search' ? undefined : HttpResponse.json({ ...exerciseSummary(), exerciseId: String(params.exerciseId) }),
    ),
  );
}

async function openSession(user: ReturnType<typeof renderEditor>['user'], name: string) {
  await user.click(await screen.findByRole('button', { name: `Open ${name}` }));
  return screen.getByTestId('template-session-view');
}

describe('Training template editor: Session view', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('opens a session from its chip, writes block edits back to the document and survives undo', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    const { user } = renderEditor();

    const view = await openSession(user, 'Pull day');
    expect(within(view).getByTestId('session-crumb')).toHaveTextContent('Week 1 · Friday · Pull day');
    expect(within(view).getAllByTestId('session-block')).toHaveLength(2);

    // Edit the reps of block A: the number input keeps what was typed, the document gets the number.
    await user.click(within(view).getByRole('button', { name: 'Edit block A' }));
    const reps = within(view).getByLabelText('Pull day 0, set 1: reps');
    await user.clear(reps);
    await user.type(reps, '20');
    expect(reps).toHaveValue('20');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');

    // Removing a block and undoing it brings the block back (the local draft re-derives from the document).
    await user.click(within(view).getByRole('button', { name: 'Remove block B' }));
    expect(within(view).getAllByTestId('session-block')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(within(view).getAllByTestId('session-block')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const pull = api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0];
    expect(pull?.sessionId).toBe('s-pull');
    expect(pull?.workouts?.map((workout) => workout.workoutId)).toEqual(['s-pull-w0', 's-pull-w1']);
    expect(pull?.workouts?.[0]?.exercises?.[0]).toMatchObject({ exerciseId: 'i-Pull day 0', sets: [{ reps: 20 }] });
  });

  it('copies the open session to another week and shows it there', async () => {
    serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    const { user } = renderEditor();

    const view = await openSession(user, 'Pull day');
    await user.click(within(view).getByRole('button', { name: 'Copy to other weeks' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Week 2' }));
    await user.click(screen.getByRole('button', { name: 'Copy' }));

    await user.click(within(view).getByRole('button', { name: 'Week 2' }));
    expect(within(view).getByTestId('session-day-5')).toHaveTextContent('Pull day');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it('builds a custom session: the name is required, the first block puts it into the week, undo falls back to Program', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    const { user } = renderEditor();

    await user.click(await screen.findByRole('button', { name: 'Add a session to week 1, Wed' }));
    const view = screen.getByTestId('template-session-view');
    expect(within(view).getByTestId('session-crumb')).toHaveTextContent('Week 1 · Wednesday · new session');
    expect(within(view).getByRole('button', { name: 'Copy to other weeks' })).toBeDisabled();
    expect(within(view).getByRole('button', { name: 'Save to my sessions' })).toBeDisabled();

    await user.click(screen.getByRole('tab', { name: 'Library' }));
    await user.click(await screen.findByRole('tab', { name: 'Exercises' }));
    await user.click(await screen.findByRole('button', { name: 'Add Barbell back squat' }));
    // No name yet: nothing is added to the week.
    expect(within(view).getByText('Give the session a name.')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');

    await user.type(within(view).getByLabelText(/Session name/), 'Friday conditioning');
    await user.click(screen.getByRole('button', { name: 'Add Barbell back squat' }));

    expect(await within(view).findByTestId('session-block')).toBeInTheDocument();
    expect(within(view).getByTestId('session-crumb')).toHaveTextContent('Week 1 · Wednesday · Friday conditioning');
    expect(within(view).getByRole('button', { name: 'Copy to other weeks' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const created = api.updates[0]?.weeks[0]?.days?.[2]?.sessions?.[0];
    expect(created).toMatchObject({ name: 'Friday conditioning', order: 1, workouts: [] });
    expect(created?.standaloneExercises).toHaveLength(1);
    expect(created?.standaloneExercises?.[0]).toMatchObject({ exerciseExternalId: exerciseSummary().exerciseId, order: 0 });

    // Undo removes the committed session: the view cannot show it any more and goes back to the Program grid.
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: 'Add week' })).toBeInTheDocument();
    expect(screen.queryByTestId('template-session-view')).not.toBeInTheDocument();
  });

  it('saves the session to my sessions without a visibility and links it only after the request succeeds', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    const created = serveCreateSession(sessionDetail({ templateId: 'c0000000-0000-4000-8000-0000000000aa' }));
    const { user } = renderEditor();

    const view = await openSession(user, 'Pull day');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    await user.click(within(view).getByRole('button', { name: 'Save to my sessions' }));

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    expect(created.bodies).toHaveLength(1);
    expect(created.bodies[0]).toMatchObject({ name: 'Pull day' });
    expect(created.bodies[0]?.workouts).toHaveLength(2);
    expect(created.bodies[0]).not.toHaveProperty('visibility');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    expect(api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0]?.sourceSessionTemplateId).toBe('c0000000-0000-4000-8000-0000000000aa');
  });

  it('leaves the session unlinked and shows an error when saving to my sessions fails', async () => {
    serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    serveCreateSession(sessionDetail(), () => templateProblem(400, 'VALIDATION_ERROR'));
    const { user } = renderEditor();

    const view = await openSession(user, 'Pull day');
    await user.click(within(view).getByRole('button', { name: 'Save to my sessions' }));

    await waitFor(() => expect(useToastStore.getState().toasts.some((toast) => toast.type === 'error')).toBe(true));
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    expect(within(view).getByRole('button', { name: 'Save to my sessions' })).toBeEnabled();
  });
});
