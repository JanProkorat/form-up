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
    expect(within(popover).getByRole('heading', { name: 'Pull day' })).toBeInTheDocument();
    const blocks = within(popover).getAllByTestId('popover-block');
    expect(blocks).toHaveLength(2);
    // Sets, reps and weight are text on the exercise line, not inputs.
    // Laid out like the Day view: the figure column first, then the name.
    const row = within(blocks[0]!).getByTestId('popover-exercise');
    const figure = row.children[0]!;
    // The weight sits on its own line under the figure (W2), not on the far right.
    expect([...figure.children].map((line) => line.textContent)).toEqual(['1 × 8', '60 kg']);
    expect(within(row).getByText('Pull day 0')).toBeInTheDocument();
    expect(within(popover).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(popover).getByTestId('popover-drop')).toHaveTextContent('Drag more workouts or exercises here, or press + in the library');
    // The summary reads like the Day total card: time as the figure, then the counts as one muted line.
    const summary = within(popover).getByRole('region', { name: 'Session summary' });
    expect(summary).toHaveTextContent(/\d+ min/);
    expect(within(summary).getByText('2 blocks · 2 exercises')).toBeInTheDocument();
    // Body parts sit on each exercise row as chips (main filled, also outlined), not in the summary.
    expect(summary).not.toHaveTextContent(/Mainly|Also/);
    const rowParts = await within(row).findByRole('list', { name: 'Body parts' });
    expect(within(rowParts).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Quadriceps', 'Glutes', 'Hamstrings']);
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

    // Undo and Redo sit outside the popover, which stays open for them.
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(within(screen.getByTestId('session-popover')).getAllByTestId('popover-block')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Redo' }));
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
    // Now linked to the library, the session has nothing left to save there.
    expect(within(screen.getByTestId('session-popover')).queryByRole('button', { name: 'Save to my sessions' })).not.toBeInTheDocument();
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

  it('"Open Friday in Day view" switches to that day', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Open Friday in Day view' }));
    const view = await screen.findByTestId('template-day-view');
    expect(within(view).getByRole('tab', { name: /Fri/ })).toHaveAttribute('aria-selected', 'true');
    expect(within(view).getByRole('heading', { name: 'Pull day' })).toBeInTheDocument();
    expect(screen.queryByTestId('session-popover')).not.toBeInTheDocument();
  });

  it('the pencil edits a block in place: sets, reps and weight for all sets, library exercises join it, rows go', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    await user.click(within(popover).getByRole('button', { name: 'Edit block B' }));
    // The popover stays on the Program view; only block B opens its rows.
    expect(screen.queryByTestId('template-day-view')).not.toBeInTheDocument();
    expect(within(popover).queryByRole('textbox', { name: 'Reps for Pull day 0' })).not.toBeInTheDocument();

    const sets = within(popover).getByRole('combobox', { name: 'Sets for Pull day 1' });
    expect(sets).toHaveValue('1');
    await user.selectOptions(sets, '3');
    const reps = within(popover).getByRole('textbox', { name: 'Reps for Pull day 1' });
    await user.clear(reps);
    await user.type(reps, '5');
    const weight = within(popover).getByRole('textbox', { name: 'Weight in kg for Pull day 1' });
    await user.clear(reps);
    await user.type(reps, '0');
    expect(reps).toHaveAttribute('aria-invalid', 'true');
    expect(within(popover).getByText('Reps must be a whole number from 1 to 1000.')).toBeInTheDocument();
    await user.clear(reps);
    await user.type(reps, '5');
    expect(reps).not.toHaveAttribute('aria-invalid', 'true');
    await user.clear(weight);
    await user.type(weight, '45');

    // A library exercise joins the edited block instead of becoming a block of its own.
    await user.click(await screen.findByRole('tab', { name: 'Exercises' }));
    await user.click(await screen.findByRole('button', { name: 'Add Barbell back squat' }));
    expect(within(popover).getAllByTestId('popover-block')).toHaveLength(2);
    const rows = within(popover).getByRole('list', { name: 'Exercises of block B' });
    expect(within(rows).getByText('Barbell back squat')).toBeInTheDocument();
    await user.click(within(rows).getByRole('button', { name: 'Remove Barbell back squat' }));
    expect(within(rows).queryByText('Barbell back squat')).not.toBeInTheDocument();

    await user.click(within(popover).getByRole('button', { name: 'Finish editing block B' }));
    const blockB = within(popover).getAllByTestId('popover-block')[1]!;
    const figure = within(blockB).getByTestId('popover-exercise').children[0]!;
    expect([...figure.children].map((line) => line.textContent)).toEqual(['3 × 5', '45 kg']);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const saved = api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0]?.workouts?.[1]?.exercises;
    expect(saved).toHaveLength(1);
    expect(saved?.[0]?.sets?.map((set) => [set.reps, set.weightKg])).toEqual([
      [5, 45],
      [5, 45],
      [5, 45],
    ]);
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

  it('shows the name as a heading; the pencil renames it, Escape takes the typing back and Enter confirms', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const popover = await openPopover(user, 'Pull day');
    expect(within(popover).queryByRole('textbox', { name: 'Session name' })).not.toBeInTheDocument();

    await user.click(within(popover).getByRole('button', { name: 'Rename session Pull day' }));
    const name = within(popover).getByRole('textbox', { name: 'Session name' });
    expect(name).toHaveFocus();
    await user.clear(name);
    expect(within(popover).getByText('Give the session a name.')).toBeInTheDocument();
    await user.type(name, 'Typo{Escape}');
    // Escape restores the name and keeps the popover open.
    expect(within(screen.getByTestId('session-popover')).getByRole('heading', { name: 'Pull day' })).toBeInTheDocument();

    await user.click(within(popover).getByRole('button', { name: 'Rename session Pull day' }));
    const field = within(popover).getByRole('textbox', { name: 'Session name' });
    await user.clear(field);
    await user.type(field, 'Back day');
    await user.click(within(popover).getByRole('button', { name: 'Save name' }));
    expect(within(popover).getByRole('heading', { name: 'Back day' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Open Back day/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    // The tile and the open popover are back to the old name.
    await waitFor(() => expect(screen.getByRole('button', { name: /^Open Pull day/ })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('clicking another tile moves the popover to it', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    await openPopover(user, 'Pull day');
    await user.click(within(screen.getByTestId('day-1-1')).getByRole('button', { name: 'Open Mobility reset' }));

    const popover = await screen.findByTestId('session-popover');
    expect(within(popover).getByRole('heading', { name: 'Mobility reset' })).toBeInTheDocument();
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
