import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LibraryVisibility, MuscleGroup, SetType } from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { renderWithProviders } from '@/test/render';
import { TEMPLATE_ID, exercise, serveTemplateEditorApi, session, templateDetail, templateProblem } from '@/test/trainingTemplateEditor';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };

function renderEditor() {
  return renderWithProviders(
    [
      { path: '/training-templates/:templateId', element: <TrainingTemplateEditorPage /> },
      { path: '/training-templates', element: <div data-testid="list-route" /> },
    ],
    { ...trainer, initialEntries: [`/training-templates/${TEMPLATE_ID}`] },
  );
}

describe('TrainingTemplateEditorPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('renders the week grid: sessions, rest days, the live minutes with their change and the Add week row', async () => {
    serveTemplateEditorApi(templateDetail());
    renderEditor();

    expect(await screen.findByRole('heading', { name: 'Strength base — 8 weeks' })).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');

    const weekOne = screen.getByTestId('week-1');
    expect(within(weekOne).getByText('Week 1')).toBeInTheDocument();
    // Monday holds two stacked sessions; Tuesday is not a training day, so it reads as rest.
    expect(within(screen.getByTestId('day-1-1')).getAllByTestId('template-session-chip')).toHaveLength(2);
    expect(within(screen.getByTestId('day-1-2')).getByText('Rest')).toBeInTheDocument();
    // Wednesday is a training day with nothing on it: a "+" instead of rest.
    expect(within(screen.getByTestId('day-1-3')).getByRole('button', { name: 'Add a session to week 1, Wed' })).toBeInTheDocument();
    expect(screen.getByTestId('load-1')).toHaveTextContent('5 min');
    expect(screen.getByTestId('load-2')).toHaveTextContent('2 min');
    expect(within(screen.getByTestId('week-2')).getByText('−3 min vs week 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add week' })).toBeInTheDocument();
  });

  it('counts an exercise the last save does not know in the week\'s body parts', async () => {
    const user = userEvent.setup();
    serveTemplateEditorApi(templateDetail({ exerciseBodyParts: {} }));
    server.use(
      http.get(apiUrl('/exercises/:exerciseId'), ({ params }) =>
        params.exerciseId === 'search' ? undefined : HttpResponse.json(params.exerciseId === 'e-Pull day 0' ? { mainMuscles: [MuscleGroup.Biceps] } : {}),
      ),
    );
    renderEditor();

    await user.click(await screen.findByRole('tab', { name: 'Template info' }));
    expect(await within(await screen.findByRole('list', { name: 'Body parts trained' })).findByText('Biceps')).toBeInTheDocument();
  });

  it('shows a tile\'s workout bar, totals and body parts, and a hovered workout\'s details', async () => {
    const user = userEvent.setup();
    serveTemplateEditorApi(templateDetail());
    renderEditor();

    const [tile] = within(await screen.findByTestId('day-1-1')).getAllByTestId('template-session-chip');
    expect(within(tile!).getAllByTestId('session-bar-segment')).toHaveLength(2);
    expect(tile).toHaveTextContent(/2 min\s*· 2 blocks/);
    expect(within(tile!).getByText('Quadriceps')).toBeInTheDocument();
    expect(within(tile!).getByText('Glutes')).toBeInTheDocument();
    expect(within(tile!).getByText('+1')).toHaveAttribute('title', 'Back');

    await user.hover(within(tile!).getAllByTestId('session-bar-segment')[1]!);
    const popup = await screen.findByTestId('session-bar-popup');
    // The card never catches the pointer, its popper wrapper included, so leaving the segment always closes it.
    expect(popup.closest('[data-radix-popper-content-wrapper]')).toHaveStyle({ pointerEvents: 'none' });
    expect(popup).toHaveTextContent('Block 2');
    expect(popup).toHaveTextContent('1 min');
    expect(within(popup).getByText('Back')).toBeInTheDocument();

    await user.unhover(within(tile!).getByTestId('session-bar'));
    await waitFor(() => expect(screen.queryByTestId('session-bar-popup')).not.toBeInTheDocument());
  });

  it('sends exactly one PUT on Save with the template info, training days and version, then reads Saved', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    // The Save button names the state itself: "Saved" until there is something to save, then "Save".
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeDisabled();
    await user.click(await screen.findByRole('button', { name: 'Add week' }));
    await user.click(await screen.findByRole('menuitem', { name: /Empty week/ }));
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
    await user.click(screen.getByRole('button', { name: 'Save', description: 'Unsaved changes' }));

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
    expect(api.updates).toHaveLength(1);
    const body = api.updates[0];
    expect(body).toMatchObject({ name: 'Strength base — 8 weeks', trainingDays: [1, 3, 5], version: 4, goal: 'Performance' });
    expect(body?.weeks.map((week) => week.weekNumber)).toEqual([1, 2, 3]);
    expect(JSON.stringify(body)).not.toContain('allExercises');
    expect(screen.getByTestId('week-3')).toBeInTheDocument();
  });

  it('adds a day note in a cell, a week note from the week menu, and fills a weekday in every week, then saves them', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();
    await screen.findByTestId('week-1');

    // A day note: the cell's note button opens a popover; the note then shows as a line in that cell only.
    await user.click(within(screen.getByTestId('day-2-1')).getByRole('button', { name: 'Note: Mon, week 2' }));
    await user.type(await screen.findByRole('textbox', { name: 'Note: Mon, week 2' }), 'Own note');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(within(screen.getByTestId('day-2-1')).getByRole('button', { name: 'Note: Mon, week 2' })).toHaveTextContent('Own note');
    expect(within(screen.getByTestId('day-1-1')).getByRole('button', { name: 'Note: Mon, week 1' })).toHaveTextContent('');

    // A week note: the week menu opens an empty strip under the week, focused.
    await user.click(screen.getByRole('button', { name: 'Week 1 menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add week note' }));
    const weekNote = await screen.findByRole('textbox', { name: 'Week 1 note' });
    await waitFor(() => expect(weekNote).toHaveFocus());
    await user.type(weekNote, 'Deload');

    // The weekday header fills Monday in every week, warning first about the different note it replaces.
    await user.click(screen.getByRole('button', { name: 'Mon: note in every week' }));
    await user.type(await screen.findByRole('textbox', { name: 'Mon: note for every week' }), 'Walk');
    expect(screen.getByText('Replaces a different note in 1 week.')).toHaveAttribute('role', 'status');
    await user.click(screen.getByRole('button', { name: 'Add to every week' }));
    expect(within(screen.getByTestId('day-1-1')).getByRole('button', { name: 'Note: Mon, week 1' })).toHaveTextContent('Walk');
    expect(within(screen.getByTestId('day-2-1')).getByRole('button', { name: 'Note: Mon, week 2' })).toHaveTextContent('Walk');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const weeks = api.updates[0]?.weeks;
    expect(weeks?.map((week) => week.note)).toEqual(['Deload', undefined]);
    expect(weeks?.map((week) => week.days?.[0]?.note)).toEqual(['Walk', 'Walk']);
    expect(weeks?.[0]?.days?.slice(1).every((day) => day.note === undefined)).toBe(true);
  });

  it('shows a translated toast on a version conflict, keeps the edits and never reloads', async () => {
    const api = serveTemplateEditorApi(templateDetail(), {
      updateResponder: () => templateProblem(409, 'TRAINING_PLAN_TEMPLATE_VERSION_CONFLICT'),
    });
    const { user } = renderEditor();

    await user.click(await screen.findByRole('button', { name: 'Add week' }));
    await user.click(await screen.findByRole('menuitem', { name: /Empty week/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual([
        'This template was changed elsewhere. Your edits are still here — load the latest version to continue.',
      ]),
    );
    expect(api.updates).toHaveLength(1);
    expect(api.detailRequests.count).toBe(1);
    // The edit is still on screen and still unsaved.
    expect(screen.getByTestId('week-3')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it('keeps slots, supersets, goals and rep ranges when a session is edited and saved', async () => {
    const ranged = (name: string, order: number) => ({
      ...exercise(name, order),
      supersetGroup: 1,
      slots: [1],
      goal: 'Leave two reps',
      sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8, weightKg: 40 }],
    });
    const supersets = session('s-super', 'Supersets', 1, 1);
    supersets.workouts![0]!.exercises = [ranged('Press', 1), ranged('Row', 2)];
    const api = serveTemplateEditorApi(
      templateDetail({ weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [supersets] }] }], weekCount: 1 }),
    );
    // The editing rows look up each exercise's muscles.
    server.use(http.get(apiUrl('/exercises/:exerciseId'), () => HttpResponse.json({})));
    const { user } = renderEditor();

    await user.click(await screen.findByRole('button', { name: 'Open Supersets' }));
    const popover = await screen.findByTestId('session-popover');
    await user.click(within(popover).getByRole('button', { name: 'Edit block A' }));
    const weight = within(popover).getByRole('textbox', { name: 'Weight in kg for Press' });
    await user.clear(weight);
    await user.type(weight, '45');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(api.updates).toHaveLength(1));
    const sent = api.updates[0]!.weeks[0]!.days![0]!.sessions![0]!.workouts![0]!.exercises!;
    expect(sent.map((item) => [item.supersetGroup, item.slots, item.goal, item.sets![0]!.repsMax])).toEqual([
      [1, [1], 'Leave two reps', 8],
      [1, [1], 'Leave two reps', 8],
    ]);
    expect(sent[0]!.sets![0]!.weightKg).toBe(45);
  });

  it('blocks Save before the request when the guard fails', async () => {
    const detail = templateDetail();
    detail.weeks = [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [{ sessionId: 'empty', name: 'Empty one', order: 1, workouts: [], standaloneExercises: [] }] }] }];
    const api = serveTemplateEditorApi(detail);
    const { user } = renderEditor();

    await user.click(await screen.findByRole('button', { name: 'Add week' }));
    await user.click(await screen.findByRole('menuitem', { name: /Empty week/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(useToastStore.getState().toasts[0]?.message).toBe('"Empty one" in week 1 has no workout or exercise yet.');
    expect(api.updates).toHaveLength(0);
  });

  it('says a session name is missing, with its week and day', async () => {
    const api = serveTemplateEditorApi(templateDetail({ weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 3, sessions: [session('s', '', 1)] }] }], weekCount: 1, exerciseBodyParts: { 'e- 0': [] } }));
    const { user } = renderEditor();

    await user.click(await screen.findByRole('button', { name: 'Add week' }));
    await user.click(await screen.findByRole('menuitem', { name: /Empty week/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(useToastStore.getState().toasts[0]?.message).toBe('A session in week 1 (Wednesday) has no name.');
    expect(api.updates).toHaveLength(0);
  });

  it('names the place of a field the server refuses and outlines its tile, without reloading', async () => {
    const api = serveTemplateEditorApi(templateDetail(), {
      updateResponder: (call) =>
        call === 1
          ? HttpResponse.json(
              { status: 400, errors: [{ name: 'name', reason: 'Required.', code: 'REQUIRED' }, { name: 'weeks[0].days[0].sessions[1].workouts[0].exercises[0].sets[0].rpe', reason: 'RPE must be between 1 and 10.', code: 'OUT_OF_RANGE' }] },
              { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
            )
          : undefined,
    });
    const { user } = renderEditor();

    await user.click(await screen.findByRole('button', { name: 'Add week' }));
    await user.click(await screen.findByRole('menuitem', { name: /Empty week/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual([
        'Week 1, Monday, Mobility reset, exercise Mobility reset 0: Value is out of the allowed range.',
      ]),
    );
    const tiles = () => within(screen.getByTestId('day-1-1')).getAllByTestId('template-session-chip');
    expect(tiles().map((tile) => tile.closest('[data-conflict]') !== null)).toEqual([false, true]);
    expect(api.detailRequests.count).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(tiles().some((tile) => tile.closest('[data-conflict]') !== null)).toBe(false);
  });

  it('announces a keyboard drag in words, without ids', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const handle = await screen.findByRole('button', { name: /^Week 1: drag/ });
    expect(document.body).toHaveTextContent('Press space to pick the item up');
    handle.focus();
    await user.keyboard(' ');
    await waitFor(() => expect(document.querySelector('[id^="dnd-kit-announcement"]')).toHaveTextContent('Picked up: Week 1'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('[id^="dnd-kit-announcement"]')).toHaveTextContent('Move cancelled: Week 1'));
  });

  it('opens read-only for a template the caller does not own', async () => {
    serveTemplateEditorApi(templateDetail({ isOwnedByCurrentUser: false, visibility: LibraryVisibility.Public }));
    renderEditor();

    expect(await screen.findByRole('heading', { name: 'Strength base — 8 weeks' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent("another trainer's template");
    expect(screen.queryByRole('button', { name: /^Saved?$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add week' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add a session to week/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Library' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('save-status')).not.toBeInTheDocument();
  });

  it('shows a not-found state with a way back when the template does not exist', async () => {
    serveTemplateEditorApi(templateDetail());
    server.use(
      http.get(apiUrl('/training/plan-templates/:templateId'), () =>
        HttpResponse.json({ status: 404, title: 'Not Found', errorCode: 'TRAINING_PLAN_TEMPLATE_NOT_FOUND' }, { status: 404, headers: { 'Content-Type': 'application/problem+json' } }),
      ),
    );
    renderEditor();

    expect(await screen.findByText('Template not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to training templates' })).toHaveAttribute('href', '/training-templates');
  });
});
