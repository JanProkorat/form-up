import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { LibraryVisibility } from '@/api/generated';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { serveWorkoutDetail } from '@/test/msw/workouts';
import { serveCreateSession, sessionDetail } from '@/test/msw/sessions';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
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

async function openPopover(user: ReturnType<typeof renderEditor>['user'], name: string) {
  await user.click(await screen.findByRole('button', { name: `Open ${name}` }));
  return screen.findByTestId('session-popover');
}

describe('Training template editor: session popover', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    serveExerciseDetail();
  });

  it('opens beside the tile without leaving the Program view, and shows the session as text', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');

    // The view stays Program: the grid is still there and the toggle still says Program.
    expect(screen.getByRole('table', { name: 'Training program' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Program' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('template-day-view')).not.toBeInTheDocument();

    expect(within(popover).getByText('Fri · week 1')).toBeInTheDocument();
    expect(within(popover).getByRole('heading', { name: 'Pull day · 2 min' })).toBeInTheDocument();
    const blocks = within(popover).getAllByTestId('popover-block');
    expect(blocks).toHaveLength(2);
    // Sets, reps and weight are text on the exercise line, not inputs.
    expect(within(blocks[0]).getByTestId('popover-exercise')).toHaveTextContent('Pull day 0 · 1 × 8 · 60 kg');
    expect(within(popover).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(popover).getByTestId('popover-drop')).toHaveTextContent('Drag more workouts or exercises here, or press + in the library');
    expect(within(popover).getByText('2 blocks')).toBeInTheDocument();
    expect(within(popover).getByText('2 exercises')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Pull day' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes with its X button, and clicking the tile again toggles it', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('session-popover')).not.toBeInTheDocument());

    await openPopover(user, 'Pull day');
    await user.click(screen.getByRole('button', { name: 'Open Pull day' }));
    await waitFor(() => expect(screen.queryByTestId('session-popover')).not.toBeInTheDocument());
  });

  it('removes a block and edits the note, and both reach the saved template', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Remove block B' }));
    expect(within(popover).getAllByTestId('popover-block')).toHaveLength(1);

    await user.type(within(popover).getByRole('textbox', { name: 'Note for the client' }), 'Warm up first');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const pull = api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0];
    expect(pull?.workouts).toHaveLength(1);
    expect(pull?.notes).toBe('Warm up first');
  });

  it('copies the session to the same weekday of the chosen weeks; the current week cannot be chosen', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    expect(within(popover).getByText('Copy this session to Friday of week')).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'Week 1' })).toBeDisabled();
    const copy = within(popover).getByRole('button', { name: 'Copy' });
    expect(copy).toBeDisabled();

    await user.click(within(popover).getByRole('button', { name: 'Week 2' }));
    expect(within(popover).getByRole('button', { name: 'Week 2' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(copy);

    expect(within(screen.getByTestId('day-2-5')).getByText('Pull day')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it('saves the session to my sessions and links it only after the request succeeds', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const created = serveCreateSession(sessionDetail({ templateId: 'c0000000-0000-4000-8000-0000000000aa' }));
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Save to my sessions' }));

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    expect(created.bodies).toHaveLength(1);
    expect(created.bodies[0]).toMatchObject({ name: 'Pull day' });

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    expect(api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0]?.sourceSessionTemplateId).toBe('c0000000-0000-4000-8000-0000000000aa');
  });

  it('shows an error toast and stays put when saving to my sessions fails', async () => {
    serveTemplateEditorApi(templateDetail());
    serveCreateSession(sessionDetail(), () => templateProblem(400, 'VALIDATION_ERROR'));
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Save to my sessions' }));

    await waitFor(() => expect(useToastStore.getState().toasts.some((toast) => toast.type === 'error')).toBe(true));
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    expect(screen.getByTestId('session-popover')).toBeInTheDocument();
    expect(within(screen.getByTestId('session-popover')).getByRole('button', { name: 'Save to my sessions' })).toBeEnabled();
  });

  it('"Open Friday in Day view" switches to that day, and the edit icon opens that block for editing there', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    let popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Open Friday in Day view' }));
    const view = await screen.findByTestId('template-day-view');
    expect(within(view).getByRole('tab', { name: /Fri/ })).toHaveAttribute('aria-selected', 'true');
    expect(within(view).getByRole('heading', { name: 'Pull day' })).toBeInTheDocument();
    expect(screen.queryByTestId('session-popover')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Program' }));
    popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Edit block B' }));
    const day = await screen.findByTestId('template-day-view');
    expect(await within(day).findByLabelText('Pull day 1, set 1: reps')).toBeInTheDocument();
    expect(within(day).queryByLabelText('Pull day 0, set 1: reps')).not.toBeInTheDocument();
  });

  it('library "+" on a workout adds a block to the open session', async () => {
    serveTemplateEditorApi(templateDetail());
    serveWorkoutDetail();
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(screen.getByRole('tab', { name: 'Workouts' }));
    const add = await screen.findByRole('button', { name: /^Add Upper push A/ });
    expect(add).toBeEnabled();
    await user.click(add);

    await waitFor(() => expect(within(popover).getAllByTestId('popover-block')).toHaveLength(3));
    // The popover stays open: the library is outside it, but clicking there does not close it.
    expect(screen.getByTestId('session-popover')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Training program' })).toBeInTheDocument();
  });

  it('clicking another tile moves the popover to it', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    await openPopover(user, 'Pull day');
    await user.click(within(screen.getByTestId('day-1-1')).getByRole('button', { name: 'Open Mobility reset' }));

    const popover = await screen.findByTestId('session-popover');
    expect(within(popover).getByRole('heading', { name: 'Mobility reset · 1 min' })).toBeInTheDocument();
    expect(screen.getAllByTestId('session-popover')).toHaveLength(1);
  });

  describe('read-only (another coach\'s template)', () => {
    it('shows the session without edit actions or Save to my sessions, and still opens the Day view', async () => {
      serveTemplateEditorApi(templateDetail({ isOwnedByCurrentUser: false, visibility: LibraryVisibility.Public }));
      const { user } = renderEditor();

      const popover = await openPopover(user, 'Pull day');

      expect(within(popover).getAllByTestId('popover-block')).toHaveLength(2);
      expect(within(popover).queryByRole('button', { name: /^Edit block/ })).not.toBeInTheDocument();
      expect(within(popover).queryByRole('button', { name: /^Remove block/ })).not.toBeInTheDocument();
      expect(within(popover).queryByTestId('popover-drop')).not.toBeInTheDocument();
      expect(within(popover).queryByRole('button', { name: 'Save to my sessions' })).not.toBeInTheDocument();
      expect(within(popover).queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
      expect(within(popover).queryByRole('textbox')).not.toBeInTheDocument();

      await user.click(within(popover).getByRole('button', { name: 'Open Friday in Day view' }));
      expect(await screen.findByTestId('template-day-view')).toBeInTheDocument();
    });
  });
});
