import { describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { SessionEditLockState, type GetTrainingPlanResponse, type UpdateTrainingPlanRequest } from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { PLAN_ID, lockedPlan, planProblem, renderTrainingEditor, serveTrainingEditorApi } from '@/test/clientTrainingEditor';
import { useToastStore } from '@/stores/toast';

const toastMessages = () => useToastStore.getState().toasts.map((toast) => toast.message);
const loaded = () => screen.findByTestId('week-1');
type Rendered = ReturnType<typeof renderTrainingEditor>;
const REFUSED =
  'The plan wasn’t saved. A session was done or locked while you were editing. Your edits are still here. Fix the outlined session and save again.';

/** What the server holds after the client started the open session. */
const startedPlan = () =>
  lockedPlan({ sessionLocks: [{ sessionId: 's-open', isLocked: true, lockState: SessionEditLockState.Started }] });

interface Violation {
  sessionId: string | null;
  name: string | null;
  weekNumber: number;
  dayOfWeek: number;
  reason: string;
}

/** Saving is refused with `violations`, and from then on the plan is `after()`. */
function serveRefusal(violations: (body: UpdateTrainingPlanRequest) => Violation[], after: () => GetTrainingPlanResponse | Response) {
  let refused = false;
  const updates: UpdateTrainingPlanRequest[] = [];
  serveTrainingEditorApi({
    planResponder: () => {
      if (!refused) {
        return HttpResponse.json(lockedPlan());
      }
      const next = after();
      return next instanceof Response ? next : HttpResponse.json(next);
    },
  });
  server.use(
    http.put(apiUrl(`/training/plans/${PLAN_ID}`), async ({ request }) => {
      const body = (await request.json()) as UpdateTrainingPlanRequest;
      updates.push(body);
      if (updates.length > 1) {
        return HttpResponse.json({ ...lockedPlan(), version: 8 });
      }
      refused = true;
      return HttpResponse.json(
        { status: 409, errorCode: 'TRAINING_SESSIONS_LOCKED', sessions: violations(body) },
        { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
      );
    }),
  );
  return updates;
}

const pull: Violation = { sessionId: 's-open', name: 'Pull', weekNumber: 2, dayOfWeek: 5, reason: 'Started' };

async function clearWeekTwo(user: Rendered['user']) {
  await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
  await user.click(screen.getByRole('menuitem', { name: /Clear/ }));
}

const save = (user: Rendered['user']) => user.click(screen.getByRole('button', { name: 'Save' }));

describe('ClientTrainingPlanEditorPage, a refused save', () => {
  it('keeps the edits, says so once, outlines the day of a deleted session and restores it', async () => {
    serveRefusal(() => [pull], startedPlan);
    const { user } = renderTrainingEditor();
    await loaded();
    await clearWeekTwo(user);

    await save(user);

    const popup = await screen.findByRole('dialog', { name: 'This day can no longer be changed.' });
    expect(toastMessages()).toEqual([REFUSED]);
    expect(popup).toHaveTextContent('Eva started a session here before you saved your changes.');
    expect(screen.getByTestId('day-2-5')).toHaveAttribute('data-conflict');

    const restore = within(popup).getByRole('button', { name: 'Restore what Eva did' });
    await waitFor(() => expect(restore).toBeEnabled());
    await user.click(restore);

    expect(screen.getByRole('button', { name: 'Open Pull, Locked' })).toBeInTheDocument();
    expect(screen.getByTestId('day-2-5')).not.toHaveAttribute('data-conflict');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Open Pull, Locked' })).toBeInTheDocument();
  });

  it('holds Restore back until the plan has been fetched again', async () => {
    serveRefusal(
      () => [pull],
      () => planProblem(500, 'BOOM'),
    );
    const { user } = renderTrainingEditor();
    await loaded();
    await clearWeekTwo(user);

    await save(user);

    const popup = await screen.findByRole('dialog', { name: 'This day can no longer be changed.' });
    expect(within(popup).getByRole('button', { name: 'Restore what Eva did' })).toBeDisabled();

    // Undone by hand, nothing is left to mark.
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByRole('button', { name: 'Why Pull can’t be saved' })).not.toBeInTheDocument();
  });

  it('removes a session added to a day that has since passed', async () => {
    serveRefusal(
      (body) => {
        const added = body.weeks!.find((week) => week.weekNumber === 3)!.sessions![0]!;
        return [{ sessionId: added.sessionId!, name: 'Pull', weekNumber: 3, dayOfWeek: 5, reason: 'DayPassed' }];
      },
      () => lockedPlan({ clientToday: '2030-01-28' }),
    );
    const { user } = renderTrainingEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: /^Open Pull/ }));
    const popover = screen.getByTestId('session-popover');
    await user.click(within(popover).getByRole('button', { name: 'Week 3' }));
    await user.click(within(popover).getByRole('button', { name: 'Copy' }));
    await user.keyboard('{Escape}');

    await save(user);

    const popup = await screen.findByRole('dialog', { name: 'This session can no longer be saved.' });
    expect(popup).toHaveTextContent('This day passed before you saved your changes.');
    const remove = within(popup).getByRole('button', { name: 'Remove it' });
    await waitFor(() => expect(remove).toBeEnabled());
    await user.click(remove);

    expect(within(screen.getByTestId('week-3')).queryByRole('button', { name: /Open Pull/ })).not.toBeInTheDocument();
  });

  it('marks a changed locked session on its tile when a live refresh locks it, without a save', async () => {
    let plan = lockedPlan();
    serveTrainingEditorApi({ planResponder: () => HttpResponse.json(plan) });
    const { user, realtime } = renderTrainingEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Open Pull' }));
    const popover = screen.getByTestId('session-popover');
    await user.type(within(popover).getByRole('textbox', { name: /note/i }), '!');
    await user.keyboard('{Escape}');

    plan = startedPlan();
    act(() => realtime.emit('sessioneditlockchanged', { planId: PLAN_ID, sessionId: 's-open', state: 'Live', holder: 'Client' }));

    const mark = await screen.findByRole('button', { name: 'Why Pull can’t be saved' });
    expect(toastMessages()).toEqual([]);
    await user.click(mark);
    const popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('Eva started this session while you were editing. Your changes to it can’t be saved.');
    expect(popup).not.toHaveTextContent('before you saved');
    // Beside the tile, so its outline stays in view.
    expect(popup).toHaveAttribute('data-side', 'right');
    await user.click(within(popup).getByRole('button', { name: 'Restore what Eva did' }));

    expect(screen.queryByRole('button', { name: 'Why Pull can’t be saved' })).not.toBeInTheDocument();
  });

  it('drops the mark on restore when the refetch after a refused save brings nothing new', async () => {
    let plan = lockedPlan();
    let fetches = 0;
    serveTrainingEditorApi({
      planResponder: () => {
        fetches += 1;
        return HttpResponse.json(plan);
      },
    });
    server.use(
      http.put(apiUrl(`/training/plans/${PLAN_ID}`), () =>
        HttpResponse.json(
          { status: 409, errorCode: 'TRAINING_SESSIONS_LOCKED', sessions: [pull] },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const { user, realtime } = renderTrainingEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Open Pull' }));
    await user.type(within(screen.getByTestId('session-popover')).getByRole('textbox', { name: /note/i }), '!');
    await user.keyboard('{Escape}');
    plan = startedPlan();
    act(() => realtime.emit('sessioneditlockchanged', { planId: PLAN_ID, sessionId: 's-open', state: 'Live', holder: 'Client' }));
    await screen.findByRole('button', { name: 'Why Pull can’t be saved' });
    const seen = fetches;

    await save(user);
    const popup = await screen.findByRole('dialog');
    await waitFor(() => expect(fetches).toBeGreaterThan(seen));
    await user.click(within(popup).getByRole('button', { name: 'Restore what Eva did' }));

    expect(screen.queryByRole('button', { name: 'Why Pull can’t be saved' })).not.toBeInTheDocument();
    // Undo cannot rewrite a locked session, so no conflict and no mark come back.
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByRole('button', { name: 'Why Pull can’t be saved' })).not.toBeInTheDocument();
  });

  it('says a day passed while editing, without claiming a save', async () => {
    let plan = lockedPlan();
    serveTrainingEditorApi({ planResponder: () => HttpResponse.json(plan) });
    const { user, realtime } = renderTrainingEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Open Pull' }));
    await user.type(within(screen.getByTestId('session-popover')).getByRole('textbox', { name: /note/i }), '!');
    await user.keyboard('{Escape}');

    plan = lockedPlan({ clientToday: '2030-01-28' });
    act(() => realtime.emit('sessioneditlockchanged', { planId: PLAN_ID, sessionId: 's-open', state: 'Live', holder: 'Client' }));
    await user.click(await screen.findByRole('button', { name: 'Why Pull can’t be saved' }));

    expect(screen.getByRole('dialog')).toHaveTextContent('This day passed while you were editing. Your changes to it can’t be saved.');
  });

  it('offers the same restore on the Day view', async () => {
    serveRefusal(() => [pull], startedPlan);
    const { user } = renderTrainingEditor();
    await loaded();
    await clearWeekTwo(user);
    await save(user);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Day' }));
    await user.click(screen.getByRole('button', { name: 'Next week' }));
    await user.click(screen.getByRole('tab', { name: /Fri/ }));
    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Restore what Eva did' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Pull' })).toBeInTheDocument();
  });
});
