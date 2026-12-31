import { describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { SessionEditLockState, SessionResultStatus, type GetTrainingPlanResponse } from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { PLAN_ID, lockedPlan, planProblem, renderTrainingEditor, serveTrainingEditorApi } from '@/test/clientTrainingEditor';
import { useToastStore } from '@/stores/toast';

const toastMessages = () => useToastStore.getState().toasts.map((toast) => toast.message);
const loaded = () => screen.findByTestId('week-1');
type Rendered = ReturnType<typeof renderTrainingEditor>;

/** What a realtime event does: the editor's plan is fetched again while it stays mounted. */
const refetch = ({ queryClient }: Rendered) => act(() => queryClient.invalidateQueries({ queryKey: ['training-plan-editor', PLAN_ID] }));

async function openSession(user: Rendered['user'], name: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^Open ${name}`) }));
  return screen.findByTestId('session-popover');
}

describe('ClientTrainingPlanEditorPage, locks and results', () => {
  it('marks weeks, today and each locked session', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    renderTrainingEditor();
    await loaded();

    // Neither week can be taken back any more, so the state is plain text.
    expect(within(screen.getByTestId('week-header-1')).getByText('Published')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /: published$/ })).not.toBeInTheDocument();
    expect(screen.getByTestId('week-header-3')).toHaveTextContent('Draft · add a session first');
    expect(screen.getByTestId('week-2')).toHaveTextContent('This week');
    expect(screen.getByTestId('day-2-3')).toHaveTextContent('Today');
    expect(screen.getByRole('button', { name: 'Open Upper, Done, Locked' })).toHaveTextContent('Done');
    expect(screen.getByRole('button', { name: 'Open Lower, 2/3 done, Locked' })).toHaveTextContent('2/3 done');
    expect(screen.getByRole('button', { name: 'Open Full body, Missed, Locked' })).toHaveTextContent('Missed');
    expect(screen.getByRole('button', { name: 'Open Pull' })).toBeInTheDocument();
    expect(within(screen.getByTestId('day-2-2')).getByRole('img', { name: 'Locked' })).toBeInTheDocument();
    expect(within(screen.getByTestId('day-2-1')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('leaves out planned figures a session never had', async () => {
    const plan = lockedPlan();
    const partly = plan.weeks![0].days!.flatMap((day) => day.sessions ?? []).find((session) => session.sessionId === 's-partly')!;
    partly.workouts = partly.workouts?.map((workout) => ({ ...workout, exercises: workout.exercises?.map((exercise) => ({ ...exercise, sets: [] })) }));
    partly.standaloneExercises = [];
    serveTrainingEditorApi({ plan });
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Lower');

    expect(popover).toHaveTextContent('31 min');
    expect(popover).not.toHaveTextContent('of 0 min');
    expect(within(popover).getByRole('listitem', { name: 'Press' })).not.toHaveTextContent('Planned');
  });

  it('shows a locked session as planned against done', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Lower');

    expect(popover).toHaveTextContent('Lower · Tue, Jan 8');
    expect(popover).toHaveTextContent('Locked · this day is in the past');
    expect(popover).toHaveTextContent('2 of 3 exercises done');
    expect(popover).toHaveTextContent(/31 of \d+ min/);
    expect(within(popover).getByRole('img', { name: 'Mood 3 out of 5' })).toBeInTheDocument();
    expect(popover).toHaveTextContent('Score: 5 rounds + 4 reps');
    const press = within(popover).getByRole('listitem', { name: 'Press' });
    expect(press).toHaveTextContent('Planned 1 × 6–8 · 40 kg');
    expect(press).toHaveTextContent('7 as planned');
    expect(within(popover).getByRole('listitem', { name: 'Row' })).toHaveTextContent('5 differs from plan');
    expect(within(popover).getByRole('listitem', { name: 'Curl' })).toHaveTextContent('Not done');
    expect(popover).toHaveTextContent('Eva: “Shoulder felt tight”');
    expect(popover).toHaveTextContent('Your note: Warm up first');
    expect(within(popover).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('keeps a locked tile out of dragging without announcing it as disabled', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();
    const open = screen.getByRole('button', { name: 'Open Pull' });
    // The drag library writes its attributes after mounting.
    await waitFor(() => expect(open.parentElement).toHaveAttribute('aria-roledescription', 'draggable'));

    const locked = screen.getByRole('button', { name: 'Open Upper, Done, Locked' });

    expect(locked.closest('[aria-disabled]')).toBeNull();
    expect(locked.parentElement).not.toHaveAttribute('aria-roledescription');
    await user.click(locked);
    expect(screen.getByTestId('session-popover')).toHaveTextContent('Upper');
  });

  it('shows a missed session with nothing done and no finish button', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Full body');

    expect(within(popover).getAllByRole('img', { name: 'Not done' })).toHaveLength(3);
    expect(within(popover).queryByRole('button', { name: 'Mark as finished' })).not.toBeInTheDocument();
  });

  it('opens the day from the popup, read-only with the reason', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    await user.click(within(await openSession(user, 'Lower')).getByRole('button', { name: /Open Tuesday/ }));

    const view = screen.getByTestId('template-day-view');
    expect(within(view).getByRole('note')).toHaveTextContent('Tue, Jan 8 is in the past');
    const panel = within(view).getByRole('region', { name: 'Lower' });
    expect(panel).toHaveTextContent('Score: 5 rounds + 4 reps');
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(view).queryByTestId('day-add-session')).not.toBeInTheDocument();
    expect(within(view).getByRole('tab', { name: /Mon.*Done/ })).toBeInTheDocument();
  });

  it('gives each exercise its muscles, and the popup a status mark and an outlined day button', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    server.use(http.get(apiUrl('/exercises/e-Press'), () => HttpResponse.json({ mainMuscles: ['Chest'], alsoWorkedMuscles: ['Triceps'] })));
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Lower');

    const press = within(popover).getByRole('listitem', { name: 'Press' });
    expect(await within(press).findByText('Chest')).toBeInTheDocument();
    expect(within(press).getByText('Triceps')).toBeInTheDocument();
    expect(within(popover).getByTestId('popup-status')).toHaveAttribute('data-status', 'partly');
    expect(within(popover).getByRole('button', { name: /Open Tuesday/ })).toHaveAttribute('data-variant', 'outline');
  });

  it('writes the popup\'s done sets as a line of figures, the differing ones underlined', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Lower');

    const press = within(popover).getByRole('listitem', { name: 'Press' });
    const met = within(press).getByTitle('as planned');
    expect(met).not.toHaveClass('underline', 'bg-success-soft');
    expect(press).toHaveTextContent('40 kg');
    const short = within(within(popover).getByRole('listitem', { name: 'Row' })).getByTitle('differs from plan');
    expect(short).toHaveTextContent('5');
    expect(short).toHaveClass('underline');
    expect(short).not.toHaveClass('bg-caution-soft');
  });

  it('lays a past day out as planned and done columns and totals what was done', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    server.use(http.get(apiUrl('/exercises/e-Press'), () => HttpResponse.json({ mainMuscles: ['Chest'] })));
    const { user } = renderTrainingEditor();
    await loaded();
    await user.click(within(await openSession(user, 'Lower')).getByRole('button', { name: /Open Tuesday/ }));

    const panel = within(screen.getByTestId('template-day-view')).getByRole('region', { name: 'Lower' });

    expect(within(panel).getAllByText('Planned', { selector: '[data-column]' }).length).toBeGreaterThan(0);
    expect(within(panel).getAllByText('Eva did', { selector: '[data-column]' }).length).toBeGreaterThan(0);
    const press = within(panel).getByRole('listitem', { name: 'Press' });
    expect(press).toHaveTextContent('1 × 6–8 · 40 kg');
    expect(press).toHaveTextContent('7 as planned');
    expect(await within(press).findByText('Chest')).toBeInTheDocument();
    const total = screen.getByTestId('day-total');
    expect(total).toHaveTextContent(/31 of \d+ min/);
    expect(total).toHaveTextContent('2 of 3 exercises done');
  });

  it('keeps the planned total on a day with nothing recorded', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();
    await user.click(within(await openSession(user, 'Full body')).getByRole('button', { name: /Open Thursday/ }));

    expect(screen.getByTestId('day-total')).not.toHaveTextContent(/exercises done| of \d+ min/);
  });

  it('offers no finish button on a fully done session', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Upper');

    expect(within(popover).queryByRole('button', { name: 'Mark as finished' })).not.toBeInTheDocument();
  });

  it('marks a partly done session finished and reloads the plan', async () => {
    let plan: GetTrainingPlanResponse = lockedPlan();
    let finished = 0;
    serveTrainingEditorApi({ plan, planResponder: () => HttpResponse.json(plan) });
    server.use(
      http.post(apiUrl(`/trainer/training/plans/${PLAN_ID}/sessions/s-partly/finish`), () => {
        finished += 1;
        plan = lockedPlan({ sessionExecutions: [{ sessionId: 's-partly', status: SessionResultStatus.Done }] });
        return HttpResponse.json({ planId: PLAN_ID, sessionId: 's-partly' });
      }),
    );
    const { user } = renderTrainingEditor();
    await loaded();

    await user.click(within(await openSession(user, 'Lower')).getByRole('button', { name: 'Mark as finished' }));

    expect(await screen.findByRole('button', { name: 'Open Lower, Done, Locked' })).toBeInTheDocument();
    expect(finished).toBe(1);
  });

  it.each([
    [409, 'SESSION_NOT_STARTED', 'This session hasn’t been started, so it can’t be marked as finished.'],
    [409, 'SESSION_ALREADY_COMPLETED', 'This session has already been completed.'],
    [409, 'session_locked', 'Eva is training right now.'],
    [409, 'TRAINING_COMPLETION_VERSION_CONFLICT', 'The session changed in the meantime. Check it and try again.'],
    [404, 'NOPE', "Couldn't mark the session as finished."],
  ])('says why finishing failed with %s %s and reloads', async (status, code, message) => {
    let fetches = 0;
    serveTrainingEditorApi({
      planResponder: () => {
        fetches += 1;
        return HttpResponse.json(lockedPlan());
      },
    });
    server.use(http.post(apiUrl(`/trainer/training/plans/${PLAN_ID}/sessions/s-partly/finish`), () => planProblem(status, code)));
    const { user } = renderTrainingEditor();
    await loaded();
    const before = fetches;

    await user.click(within(await openSession(user, 'Lower')).getByRole('button', { name: 'Mark as finished' }));

    await waitFor(() => expect(toastMessages()).toEqual([message]));
    await waitFor(() => expect(fetches).toBe(before + 1));
  });

  it('keeps week operations off where they would touch something locked', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    await user.click(screen.getByRole('button', { name: 'Week 1 menu' }));

    expect(screen.getByRole('menuitem', { name: /Clear/ })).toHaveTextContent('Nothing here can be removed.');
    expect(screen.getByRole('menuitem', { name: /Insert week above/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the edits when a later fetch fails, and locks what the next one says is locked through undo', async () => {
    let answer = () => HttpResponse.json(lockedPlan()) as Response;
    serveTrainingEditorApi({ planResponder: () => answer() });
    const rendered = renderTrainingEditor();
    const { user } = rendered;
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await user.click(screen.getByRole('menuitem', { name: /Clear/ }));
    expect(screen.queryByRole('button', { name: 'Open Pull' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    answer = () => planProblem(500, 'BOOM');
    await refetch(rendered);
    expect(screen.getByRole('button', { name: 'Open Pull' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeEnabled();

    answer = () =>
      HttpResponse.json(lockedPlan({ sessionLocks: [{ sessionId: 's-open', isLocked: true, lockState: SessionEditLockState.Started }] }));
    await refetch(rendered);
    expect(await screen.findByRole('button', { name: 'Open Pull, Locked' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByRole('button', { name: 'Open Pull, Locked' })).toBeInTheDocument();
  });

  it.each([403, 404])('keeps the editor and says so when the plan is gone (%s) after it loaded', async (status) => {
    let gone = false;
    serveTrainingEditorApi({ planResponder: () => (gone ? planProblem(status, 'NOPE') : undefined) });
    const rendered = renderTrainingEditor();
    await loaded();

    gone = true;
    await refetch(rendered);

    await waitFor(() => expect(toastMessages()).toEqual(['This plan can no longer be opened. Your edits are still here.']));
    expect(screen.getByTestId('week-1')).toBeInTheDocument();
  });

  it('keeps the edits when loading the latest version fails', async () => {
    let fail = false;
    serveTrainingEditorApi({
      planResponder: () => (fail ? planProblem(500, 'BOOM') : undefined),
      updateResponder: () => planProblem(409, 'PLAN_VERSION_CONFLICT'),
    });
    const { user } = renderTrainingEditor();
    await loaded();
    await user.click(screen.getByRole('tab', { name: 'Plan info' }));
    await user.type(screen.getByRole('textbox', { name: /Plan name/ }), ' II');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    fail = true;
    await user.click(await screen.findByRole('button', { name: 'Load the latest version' }));

    await waitFor(() => expect(toastMessages()).toEqual(["Couldn't load the latest version. Your edits are still here."]), { timeout: 4000 });
    expect(screen.getByRole('textbox', { name: /Plan name/ })).toHaveValue('Base block II');
  });

  it('refreshes locks on the client’s training events for this plan and after a reconnect', async () => {
    let plan = lockedPlan();
    let fetches = 0;
    serveTrainingEditorApi({
      planResponder: () => {
        fetches += 1;
        return HttpResponse.json(plan);
      },
    });
    const { realtime } = renderTrainingEditor();
    await loaded();
    const before = fetches;

    plan = lockedPlan({ sessionLocks: [{ sessionId: 's-open', isLocked: true, lockState: SessionEditLockState.Started }] });
    act(() => realtime.emit('sessioneditlockchanged', { planId: 'other', sessionId: 's-open', state: 'Live', holder: 'Client' }));
    act(() => realtime.emit('sessioneditlockchanged', { planId: PLAN_ID, sessionId: 's-open', state: 'Live', holder: 'Client' }));
    expect(await screen.findByRole('button', { name: 'Open Pull, Locked' })).toBeInTheDocument();
    expect(fetches).toBe(before + 1);

    act(() => realtime.reconnect());
    await waitFor(() => expect(fetches).toBe(before + 2));
  });

  it('does not offer a past week when copying a session to weeks', async () => {
    serveTrainingEditorApi({ plan: lockedPlan() });
    const { user } = renderTrainingEditor();
    await loaded();

    const popover = await openSession(user, 'Pull');

    expect(within(popover).queryByRole('button', { name: 'Week 1' })).not.toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: 'Week 3' })).toBeEnabled();
  });

  it('does not open a cached copy when the fetch on opening fails', async () => {
    let fail = false;
    serveTrainingEditorApi({ planResponder: () => (fail ? planProblem(500, 'BOOM') : undefined) });
    const { router } = renderTrainingEditor();
    await loaded();
    const planPath = router.state.location.pathname;
    await act(() => router.navigate('/clients/elsewhere/training'));

    fail = true;
    await act(() => router.navigate(planPath));

    expect(await screen.findByRole('button', { name: /again|retry/i }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByTestId('week-1')).not.toBeInTheDocument();
  });
});
