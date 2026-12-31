import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { LibraryVisibility } from '@/api/generated';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { serveWorkoutDetail } from '@/test/msw/workouts';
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

type Editor = ReturnType<typeof renderEditor>;

/** The exercise detail the body-part tags read; `search` falls through to the list handler. */
function serveExerciseDetail() {
  server.use(
    http.get(apiUrl('/exercises/:exerciseId'), ({ params }) =>
      params.exerciseId === 'search' ? undefined : HttpResponse.json({ ...exerciseSummary(), exerciseId: String(params.exerciseId) }),
    ),
  );
}

/** Opens the Day view through the toggle; it starts on the first day with a session (week 1, Monday). */
async function openDayView(user: Editor['user']) {
  await user.click(await screen.findByRole('button', { name: 'Day' }));
  return screen.findByTestId('template-day-view');
}

/** A session's name, the heading of its panel (the rename button sits beside it). */
function nameOf(panel: HTMLElement) {
  return within(panel).getByRole('heading', { level: 2 });
}

/** The names of the panels of the shown day, in order. */
function panelNames(view: HTMLElement) {
  return within(view).getAllByTestId('day-session-panel').map((panel) => nameOf(panel).textContent);
}

async function goToDay(user: Editor['user'], view: HTMLElement, name: RegExp) {
  await user.click(within(view).getByRole('tab', { name }));
}

describe('Training template editor: Day view', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    serveExerciseDetail();
  });

  it('shows the header of the board: week title, week dots, add week, and Mon-Sun pills with a dot only on days with sessions', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);

    expect(within(view).getByTestId('day-week-title')).toHaveTextContent('Week 1');
    expect(within(view).getByText('of 2 weeks')).toBeInTheDocument();
    expect(within(view).getByRole('button', { name: 'Add week' })).toBeInTheDocument();
    // No old chrome: the Program back button, the week pill strip and the day cards are gone.
    expect(screen.queryByTestId('session-crumb')).not.toBeInTheDocument();
    expect(within(view).queryByTestId('session-day-1')).not.toBeInTheDocument();

    const tabs = within(view).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(tabs.map((tab) => tab.getAttribute('data-has-sessions'))).toEqual(['true', null, null, null, 'true', null, null]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    await user.click(within(view).getByRole('button', { name: 'Next week' }));
    expect(within(view).getByTestId('day-week-title')).toHaveTextContent('Week 2');
    expect(within(view).getAllByRole('tab').map((tab) => tab.getAttribute('data-has-sessions'))).toEqual(['true', null, null, null, null, null, null]);
  });

  it('stacks every session of the day in its own panel with a Day total, and letters its blocks from A per session', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);

    const panels = within(view).getAllByTestId('day-session-panel');
    expect(panels.map((panel) => nameOf(panel).textContent)).toEqual(['Full body C', 'Mobility reset']);
    expect(within(panels[0]).getAllByTestId('block-letter').map((letter) => letter.textContent)).toEqual(['A', 'B']);
    expect(within(panels[1]).getAllByTestId('block-letter').map((letter) => letter.textContent)).toEqual(['A']);
    expect(within(panels[0]).getByTestId('panel-minutes')).toHaveTextContent('2 min');
    // The grip, not the panel, is the drag handle: a focusable button named for its session.
    expect(within(panels[0]).getByRole('button', { name: 'Drag Full body C to reorder' }).tagName).toBe('BUTTON');
    expect(panels[0]).not.toHaveAttribute('role');

    // Body parts sit on each exercise row, not as chips in the session header.
    await waitFor(() => expect(within(panels[0]).getAllByTestId('block-row-muscles').length).toBeGreaterThan(0));
    expect(within(within(panels[0]).getAllByTestId('block-row-muscles')[0]!).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(within(panels[0].querySelector('header')!).queryByRole('list', { name: 'Body parts' })).not.toBeInTheDocument();

    const total = within(view).getByRole('region', { name: 'Day total' });
    expect(total).toHaveTextContent('3 min');
    expect(total).toHaveTextContent('2 sessions');
    expect(total).toHaveTextContent('3 blocks');
    expect(total).toHaveTextContent('3 exercises');
    expect(within(total).getByTestId('day-body-parts')).toHaveTextContent(/^Mainly /);
    // Adding sessions lives under the sessions: the summary's only button adds the day note.
    expect(within(total).getAllByRole('button').map((button) => button.textContent)).toEqual(['Add note']);
    expect(within(view).getByRole('button', { name: 'Add session to Monday' })).toBeInTheDocument();
  });

  it('writes block edits back to the document, survives undo, and saves the numbers', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    await goToDay(user, view, /Fri/);
    const panel = within(view).getByTestId('day-session-panel');

    await user.click(within(panel).getByRole('button', { name: 'Edit block A' }));
    const reps = within(panel).getByLabelText('Pull day 0, set 1: reps');
    await user.clear(reps);
    await user.type(reps, '20');
    expect(reps).toHaveValue('20');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');

    // Removing a block and undoing it brings the block back (the local draft re-derives from the document).
    await user.click(within(panel).getByRole('button', { name: 'Remove block B' }));
    expect(within(panel).getAllByTestId('session-block')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(within(panel).getAllByTestId('session-block')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const pull = api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0];
    expect(pull?.sessionId).toBe('s-pull');
    expect(pull?.workouts?.map((workout) => workout.workoutId)).toEqual(['s-pull-w0', 's-pull-w1']);
    expect(pull?.workouts?.[0]?.exercises?.[0]).toMatchObject({ exerciseId: 'i-Pull day 0', sets: [{ reps: 20 }] });
  });

  it('marks an RPE out of range as soon as it is typed', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    await goToDay(user, view, /Fri/);
    const panel = within(view).getByTestId('day-session-panel');
    await user.click(within(panel).getByRole('button', { name: 'Edit block A' }));
    const rpe = within(panel).getByLabelText('Pull day 0, set 1: RPE');
    await user.type(rpe, '15');

    expect(rpe).toHaveAttribute('aria-invalid', 'true');
    expect(within(panel).getByText('RPE must be between 1 and 10.')).toBeInTheDocument();
  });

  it('edits the note of one session without touching the other', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    const [first, second] = within(view).getAllByTestId('day-session-panel');
    await user.type(within(second).getByRole('textbox', { name: 'Session note' }), 'Easy pace');
    expect(within(first).getByRole('textbox', { name: 'Session note' })).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const monday = api.updates[0]?.weeks[0]?.days?.[0]?.sessions;
    expect(monday?.map((item) => item.notes)).toEqual([undefined, 'Easy pace']);
  });

  it('adds a day note from the Day total, keeps its line open, saves it on that day only, and removes it with X', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    const total = within(view).getByRole('region', { name: 'Day total' });
    expect(within(total).queryByRole('textbox', { name: 'Day note' })).not.toBeInTheDocument();

    await user.click(within(total).getByRole('button', { name: 'Add note' }));
    await user.type(within(total).getByRole('textbox', { name: 'Day note' }), 'Walk only');
    expect(within(total).getByRole('button', { name: 'Add note' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const days = api.updates[0]?.weeks[0]?.days;
    expect(days?.map((day) => day.note)).toEqual(['Walk only', undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(api.updates[0]?.weeks[1]?.days?.[0]?.note).toBeUndefined();

    await user.click(within(total).getByRole('button', { name: 'Remove day note' }));
    expect(within(total).queryByRole('textbox', { name: 'Day note' })).not.toBeInTheDocument();
  });

  it('copies one session to other weeks from its panel and shows it there', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    await goToDay(user, view, /Fri/);
    await user.click(within(within(view).getByTestId('day-session-panel')).getByRole('button', { name: 'Copy to other weeks' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Week 2' }));
    await user.click(screen.getByRole('button', { name: 'Copy' }));

    await user.click(within(view).getByRole('button', { name: 'Next week' }));
    await goToDay(user, view, /Fri/);
    expect(panelNames(view)).toContain('Pull day');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it('the trash removes the session from the day only', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    await user.click(within(view).getByRole('button', { name: 'Remove Full body C from the day' }));

    const panels = within(view).getAllByTestId('day-session-panel');
    expect(panels).toHaveLength(1);
    expect(nameOf(panels[0]!)).toHaveTextContent('Mobility reset');
    expect(within(view).getByTestId('day-total')).toHaveTextContent('1 session');
    // The same session of week 2 is a different session.
    await user.click(within(view).getByRole('button', { name: 'Next week' }));
    expect(panelNames(view)).toContain('Full body C');
  });

  it('saves a session to my sessions without a visibility and links it only after the request succeeds', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const created = serveCreateSession(sessionDetail({ templateId: 'c0000000-0000-4000-8000-0000000000aa' }));
    const { user } = renderEditor();

    const view = await openDayView(user);
    await goToDay(user, view, /Fri/);
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    await user.click(within(view).getByRole('button', { name: 'Save to my sessions' }));

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    // Now linked to the library, the session has nothing left to save there.
    expect(within(view).queryByRole('button', { name: 'Save to my sessions' })).not.toBeInTheDocument();
    expect(created.bodies).toHaveLength(1);
    expect(created.bodies[0]).toMatchObject({ name: 'Pull day' });
    expect(created.bodies[0]).not.toHaveProperty('visibility');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    expect(api.updates[0]?.weeks[0]?.days?.[4]?.sessions?.[0]?.sourceSessionTemplateId).toBe('c0000000-0000-4000-8000-0000000000aa');
  });

  it('leaves the session unlinked and shows an error toast when saving to my sessions fails', async () => {
    serveTemplateEditorApi(templateDetail());
    serveCreateSession(sessionDetail(), () => templateProblem(400, 'VALIDATION_ERROR'));
    const { user } = renderEditor();

    const view = await openDayView(user);
    await goToDay(user, view, /Fri/);
    await user.click(within(view).getByRole('button', { name: 'Save to my sessions' }));

    await waitFor(() => expect(useToastStore.getState().toasts.some((toast) => toast.type === 'error')).toBe(true));
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    expect(within(view).getByRole('button', { name: 'Save to my sessions' })).toBeEnabled();
  });

  it('an empty day offers the add-session state, and a new session needs a name before its first block', async () => {
    const api = serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    // "+" on an empty grid day opens the Day view on that day, already building a new session.
    await user.click(await screen.findByRole('button', { name: 'Add a session to week 1, Wed' }));
    const view = screen.getByTestId('template-day-view');
    expect(within(view).getByRole('tab', { name: /Wed/ })).toHaveAttribute('aria-selected', 'true');
    expect(within(view).getByTestId('day-total')).toHaveTextContent('0 sessions');
    expect(within(view).getByLabelText(/Session name/)).toBeInTheDocument();
    expect(screen.getByTestId('template-session-empty')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Library' }));
    await user.click(await screen.findByRole('tab', { name: 'Exercises' }));
    await user.click(await screen.findByRole('button', { name: 'Add Barbell back squat' }));
    // No name yet: nothing is added to the week.
    expect(within(view).getByText('Give the session a name.')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');

    await user.type(within(view).getByLabelText(/Session name/), 'Friday conditioning');
    await user.click(screen.getByRole('button', { name: 'Add Barbell back squat' }));

    const panel = await within(view).findByTestId('day-session-panel');
    expect(nameOf(panel)).toHaveTextContent('Friday conditioning');
    expect(within(view).getByTestId('day-total')).toHaveTextContent('1 session');
    expect(within(view).getByRole('button', { name: 'Add session to Wednesday' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.updates).toHaveLength(1));
    const created = api.updates[0]?.weeks[0]?.days?.[2]?.sessions?.[0];
    expect(created).toMatchObject({ name: 'Friday conditioning', order: 1, workouts: [] });
    expect(created?.standaloneExercises?.[0]).toMatchObject({ exerciseExternalId: exerciseSummary().exerciseId, order: 1 });

    // Undo removes the committed session: the Day view stays and the day is empty again.
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(view).queryByTestId('day-session-panel')).not.toBeInTheDocument());
    expect(within(view).getByRole('button', { name: 'Add session to Wednesday' })).toBeInTheDocument();
  });

  it('"+ Add session" starts a new session on the shown day, and moving to another day drops it', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    await user.click(within(view).getByRole('button', { name: 'Add session to Monday' }));
    expect(within(within(view).getByTestId('day-new-session')).getByLabelText(/Session name/)).toBeInTheDocument();
    // The two existing sessions are still there above the new one.
    expect(within(view).getAllByTestId('day-session-panel')).toHaveLength(2);

    await goToDay(user, view, /Tue/);
    expect(within(view).queryByTestId('day-new-session')).not.toBeInTheDocument();
    expect(within(view).getByTestId('day-empty')).toHaveTextContent('Rest day');
    expect(within(view).getByRole('button', { name: 'Add session to Tuesday' })).toBeInTheDocument();
  });

  it('removes a still unnamed new session when another new session is started', async () => {
    serveTemplateEditorApi(templateDetail());
    serveWorkoutDetail();
    const { user } = renderEditor();

    const view = await openDayView(user);
    await goToDay(user, view, /Wed/);
    await user.click(screen.getByRole('tab', { name: 'Workouts' }));
    await user.click(await screen.findByRole('button', { name: /^Add Upper push A/ }));
    await within(view).findByTestId('day-session-panel');

    await user.click(within(view).getByRole('button', { name: 'Add session to Wednesday' }));

    expect(within(view).queryByTestId('day-session-panel')).not.toBeInTheDocument();
    expect(within(view).getByTestId('day-new-session')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('library "+" on a workout goes to the session touched last, else starts a new session on the shown day', async () => {
    serveTemplateEditorApi(templateDetail());
    serveWorkoutDetail();
    const { user } = renderEditor();

    const view = await openDayView(user);
    await user.click(screen.getByRole('tab', { name: 'Workouts' }));
    const add = await screen.findByRole('button', { name: /^Add Upper push A/ });
    expect(add).toBeEnabled();

    // Touch the second session, then add: it becomes block B of Mobility reset (Full body C keeps its two).
    const [first, second] = within(view).getAllByTestId('day-session-panel');
    await user.click(within(second).getByRole('textbox', { name: 'Session note' }));
    await user.click(add);
    await waitFor(() => expect(within(second).getAllByTestId('session-block')).toHaveLength(2));
    expect(within(first).getAllByTestId('session-block')).toHaveLength(2);

    // On a day with no session there is nothing touched: a new session starts there.
    await goToDay(user, view, /Wed/);
    await user.click(add);
    await waitFor(() => expect(within(view).getAllByTestId('day-session-panel')).toHaveLength(1));
    expect(within(view).getByTestId('day-total')).toHaveTextContent('1 session');
  });

  it('the Template info card follows the week shown in the Day view', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const view = await openDayView(user);
    await user.click(within(view).getByRole('button', { name: 'Next week' }));
    await user.click(screen.getByRole('tab', { name: 'Template info' }));

    expect(screen.getByTestId('template-info-load')).toHaveTextContent('WEEK 2');
  });

  describe('read-only (another coach\'s template)', () => {
    it('shows the day without any edit action', async () => {
      serveTemplateEditorApi(templateDetail({ isOwnedByCurrentUser: false, visibility: LibraryVisibility.Public }));
      const { user } = renderEditor();

      const view = await openDayView(user);

      const panels = within(view).getAllByTestId('day-session-panel');
      expect(panels).toHaveLength(2);
      // A read-only panel is not a draggable, so it never reads as a (disabled) button.
      for (const panel of panels) {
        expect(panel).not.toHaveAttribute('role');
        expect(panel).not.toHaveAttribute('aria-disabled');
      }
      expect(within(view).queryByRole('button', { name: /to reorder$/ })).not.toBeInTheDocument();
      expect(within(view).queryByRole('button', { name: 'Add session' })).not.toBeInTheDocument();
      expect(within(view).queryByTestId('day-add-session')).not.toBeInTheDocument();
      expect(within(view).queryByRole('button', { name: 'Add week' })).not.toBeInTheDocument();
      expect(within(view).queryByRole('button', { name: 'Copy to other weeks' })).not.toBeInTheDocument();
      expect(within(view).queryByRole('button', { name: 'Save to my sessions' })).not.toBeInTheDocument();
      expect(within(view).queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
      expect(within(view).queryByRole('button', { name: /^Edit block/ })).not.toBeInTheDocument();
      for (const note of within(view).queryAllByRole('textbox', { name: 'Session note' })) {
        expect(note).toBeDisabled();
      }
    });
  });
});
