import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SessionEditLockState, WeekStatus, type GetTrainingPlanResponse, type UpdateTrainingPlanRequest } from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import {
  PLAN_ID,
  lockedPlan,
  planProblem,
  planWeek,
  renderTrainingEditor,
  serveTrainingEditorApi,
  supersetSession,
} from '@/test/clientTrainingEditor';
import { CLIENT_ID } from '@/test/clientDetail';
import { useToastStore } from '@/stores/toast';

const toastMessages = () => useToastStore.getState().toasts.map((toast) => toast.message);
const loaded = () => screen.findByTestId('week-1');
type Rendered = ReturnType<typeof renderTrainingEditor>;

/** {@link lockedPlan} with something in the draft week. */
function draftPlan(overrides: Partial<GetTrainingPlanResponse> = {}): GetTrainingPlanResponse {
  const plan = lockedPlan(overrides);
  return {
    ...plan,
    weeks: [plan.weeks![0]!, plan.weeks![1]!, planWeek(3, { 5: [{ ...supersetSession('s-next'), name: 'Next' }] })],
    ...overrides,
  };
}

const published = (plan: GetTrainingPlanResponse, weekNumber: number, status = WeekStatus.Published): GetTrainingPlanResponse => ({
  ...plan,
  version: (plan.version ?? 0) + 1,
  weeks: plan.weeks!.map((week) => (week.weekNumber === weekNumber ? { ...week, status } : week)),
});

interface Sent {
  order: string[];
  updates: UpdateTrainingPlanRequest[];
  completeVersions: number[];
}

/**
 * The plan endpoint with every plan action; each answer can be replaced by a problem. `savedElsewhere` puts another
 * tab's save just before a publish or unpublish, so its answer is two versions ahead. A save of a stale version is
 * refused like on the server, and `hold` delays an answer after its change is already made.
 */
function serveActions(
  start = draftPlan(),
  fail: Partial<Record<'put' | 'publish' | 'unpublish' | 'complete' | 'delete', () => Response>> = {},
  { savedElsewhere = false, hold = {} as Partial<Record<'put' | 'publish', Promise<void>>> } = {},
) {
  let plan = start;
  const weekAnswer = (weekNumber: number, status?: WeekStatus) =>
    published(savedElsewhere ? { ...plan, version: (plan.version ?? 0) + 1 } : plan, weekNumber, status);
  const sent: Sent = { order: [], updates: [], completeVersions: [] };
  serveTrainingEditorApi({ planResponder: () => HttpResponse.json(plan) });
  const answer = (action: keyof typeof fail, change: () => GetTrainingPlanResponse) => () => {
    sent.order.push(action);
    const problem = fail[action]?.();
    if (problem) {
      return problem;
    }
    plan = change();
    return HttpResponse.json(plan);
  };
  server.use(
    http.put(apiUrl(`/training/plans/${PLAN_ID}`), async ({ request }) => {
      const body = (await request.json()) as UpdateTrainingPlanRequest;
      sent.updates.push(body);
      const stale = body.version !== plan.version;
      const response = stale ? planProblem(409, 'PLAN_VERSION_CONFLICT') : answer('put', () => ({ ...plan, version: (plan.version ?? 0) + 1 }))();
      await hold.put;
      return response;
    }),
    http.post(apiUrl(`/training/plans/${PLAN_ID}/weeks/:week/publish`), async ({ params }) => {
      const response = answer('publish', () => weekAnswer(Number(params.week)))();
      await hold.publish;
      return response;
    }),
    http.post(apiUrl(`/training/plans/${PLAN_ID}/weeks/:week/unpublish`), ({ params }) =>
      answer('unpublish', () => weekAnswer(Number(params.week), WeekStatus.Draft))(),
    ),
    http.post(apiUrl(`/training/plans/${PLAN_ID}/complete`), async ({ request }) => {
      sent.completeVersions.push(((await request.json()) as { version: number }).version);
      return answer('complete', () => ({ ...plan, status: 'Completed' }))();
    }),
    http.delete(apiUrl(`/training/plans/${PLAN_ID}`), () => {
      sent.order.push('delete');
      return fail.delete?.() ?? new HttpResponse(null, { status: 204 });
    }),
  );
  return sent;
}

async function open(plan?: GetTrainingPlanResponse, fail?: Parameters<typeof serveActions>[1], options?: Parameters<typeof serveActions>[2]) {
  const sent = serveActions(plan, fail, options);
  const rendered = renderTrainingEditor();
  await loaded();
  return { sent, ...rendered };
}

/** A change the lock rules allow: the plan's name. */
async function editName(user: Rendered['user']) {
  await user.click(screen.getByRole('tab', { name: 'Plan info' }));
  await user.type(screen.getByRole('textbox', { name: /Plan name/ }), ' II');
}

async function choosePlanAction(user: Rendered['user'], name: string | RegExp) {
  await user.click(screen.getByRole('button', { name: 'Plan actions' }));
  await user.click(screen.getByRole('menuitem', { name }));
}

const headerPublish = () => screen.getByRole('button', { name: 'Publish' });

describe('ClientTrainingPlanEditorPage, publishing', () => {
  it('lists the draft weeks in the header menu and publishes the chosen one', async () => {
    const { user, sent } = await open();

    await user.click(headerPublish());
    const menu = screen.getByRole('menu');
    expect(menu).toHaveTextContent('Which week should Eva see?');
    const items = within(menu).getAllByRole('menuitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent(/Week 3.*21.*27.*Next week/);
    await user.click(items[0]!);

    await waitFor(() => expect(toastMessages()).toEqual(['Week 3 is published.']));
    expect(sent.order).toEqual(['publish']);
    expect(screen.getByRole('button', { name: 'Week 3: published' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish week 3' })).not.toBeInTheDocument();
  });

  it('saves unsaved edits before publishing from the week row, with Save as the outline button', async () => {
    const { user, sent } = await open();
    await editName(user);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-variant', 'outline');

    await user.click(screen.getByRole('button', { name: 'Publish week 3' }));

    await waitFor(() => expect(toastMessages()).toContain('Week 3 is published.'));
    expect(sent.order).toEqual(['put', 'publish']);
    expect(sent.updates[0]!.name).toBe('Base block II');
    expect(screen.queryByRole('button', { name: 'Load the latest version' })).not.toBeInTheDocument();
  });

  it('publishes nothing when that save fails', async () => {
    const { user, sent } = await open(undefined, { put: () => planProblem(409, 'PLAN_OVERLAP') });
    await editName(user);

    await user.click(screen.getByRole('button', { name: 'Publish week 3' }));

    await waitFor(() => expect(toastMessages()).toEqual(['The plan’s weeks overlap another plan this client already has.']));
    expect(sent.order).toEqual(['put']);
  });

  it.each([
    ['there is no session', lockedPlan(), 'Add a session first.', 'Draft · add a session first'],
    ['there is no start date', draftPlan({ startDate: undefined }), 'Set the start date first.', 'Draft · set the start date first'],
    ['its Monday has passed', draftPlan({ startDate: '2020-01-06' }), 'This week’s Monday has passed.', 'Draft · its Monday has passed'],
  ])('holds publishing back with a reason when %s', async (_, plan, reason, weekLine) => {
    const { user } = await open(plan);

    expect(screen.getByTestId('week-header-3')).toHaveTextContent(weekLine);
    expect(screen.queryByRole('button', { name: 'Publish week 3' })).not.toBeInTheDocument();
    await user.click(headerPublish());
    const item = within(screen.getByRole('menu')).getByRole('menuitem', { name: /Week 3/ });
    expect(item).toHaveTextContent(reason);
    expect(item).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [400, 'WEEK_START_IN_PAST', "This week's start date is in the past and cannot be published."],
    [400, 'Week is already published.', 'Couldn’t publish the week. Please try again.'],
  ])('explains a refused publish (%s %s) and reloads', async (status, code, message) => {
    let fetches = 0;
    const { user } = await open(undefined, {
      publish: () => HttpResponse.json({ status, errors: [{ name: 'weekNumber', reason: code }] }, { status }),
    });
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'GET' && request.url.endsWith(`/training/plans/${PLAN_ID}`)) fetches += 1;
    });

    await user.click(screen.getByRole('button', { name: 'Publish week 3' }));

    await waitFor(() => expect(toastMessages()).toEqual([message]));
    await waitFor(() => expect(fetches).toBeGreaterThan(0));
    server.events.removeAllListeners();
  });

  it('opens the paywall when the client is over the plan limit', async () => {
    const { user } = await open(undefined, { publish: () => planProblem(403, 'CLIENT_OVER_PLAN_LIMIT') });

    await user.click(screen.getByRole('button', { name: 'Publish week 3' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(toastMessages()).toEqual([]);
  });
});

describe('ClientTrainingPlanEditorPage, plan actions', () => {
  it('offers only what the server would allow', async () => {
    const plan = published(draftPlan(), 3);
    const { user } = await open(plan);

    await user.click(screen.getByRole('button', { name: 'Plan actions' }));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Finish plan', 'Unpublish week 3']);
  });

  it('offers deleting before anything has started, and no unpublishing of a week someone trained in', async () => {
    const plan = draftPlan({
      clientToday: '2030-01-01',
      sessionLocks: [{ sessionId: 's-open', isLocked: true, lockState: SessionEditLockState.Started }],
      sessionExecutions: [],
    });
    const { user } = await open(plan);

    await user.click(screen.getByRole('button', { name: 'Plan actions' }));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Finish plan', 'Unpublish week 1']);
  });

  it('saves first and finishes with the version that save returned, warning about what is left', async () => {
    const { user, sent } = await open();
    await editName(user);

    await choosePlanAction(user, 'Finish plan');
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('It is week 2 of 3. Eva has 1 published session left this week and won’t see it any more.');
    await user.click(within(dialog).getByRole('button', { name: 'Finish plan' }));

    expect(await screen.findByTestId('client-route')).toBeInTheDocument();
    expect(sent.order).toEqual(['put', 'complete']);
    expect(sent.completeVersions).toEqual([8]);
  });

  it('does not finish when the save fails', async () => {
    const { user, sent } = await open(undefined, { put: () => planProblem(400, 'START_DATE_LOCKED') });
    await editName(user);

    await choosePlanAction(user, 'Finish plan');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish plan' }));

    await waitFor(() => expect(toastMessages()).toEqual(['Start date cannot be changed after it has arrived.']));
    expect(sent.order).toEqual(['put']);
  });

  it('shows the version conflict when finishing lost to a newer version', async () => {
    const { user } = await open(undefined, { complete: () => planProblem(409, 'PLAN_VERSION_CONFLICT') });

    await choosePlanAction(user, 'Finish plan');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish plan' }));

    expect(await screen.findByRole('button', { name: 'Load the latest version' })).toBeInTheDocument();
  });

  it.each(['the plan menu', 'the week’s chip'])('takes a week back to draft from %s', async (from) => {
    const { user, sent } = await open(published(draftPlan(), 3));

    if (from === 'the plan menu') {
      await choosePlanAction(user, 'Unpublish week 3');
    } else {
      await user.click(screen.getByRole('button', { name: 'Week 3: published' }));
      await user.click(screen.getByRole('menuitem', { name: 'Back to draft' }));
    }
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Eva no longer sees this week until you publish it again.');
    await user.click(within(dialog).getByRole('button', { name: 'Back to draft' }));

    await waitFor(() => expect(toastMessages()).toEqual(['Week 3 is unpublished.']));
    expect(sent.order).toEqual(['unpublish']);
    expect(screen.getByRole('button', { name: 'Publish week 3' })).toBeInTheDocument();
  });

  it.each([
    [409, 'WEEK_ALREADY_STARTED', "This week has already started, so it can't be unpublished."],
    [409, 'WEEK_HAS_STARTED_SESSIONS', 'A session in this week is already started, so the week stays published.'],
    [400, 'PLAN_NOT_ACTIVE', 'This plan isn’t active any more.'],
  ])('explains a refused unpublish (%s %s)', async (status, code, message) => {
    const { user } = await open(published(draftPlan(), 3), { unpublish: () => planProblem(status, code) });

    await choosePlanAction(user, 'Unpublish week 3');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Back to draft' }));

    await waitFor(() => expect(toastMessages()).toEqual([message]));
  });

  it('deletes a plan that has not started and leaves without asking about edits', async () => {
    const { user, sent } = await open(draftPlan({ clientToday: '2030-01-01', sessionLocks: [], sessionExecutions: [] }));
    await editName(user);

    await choosePlanAction(user, 'Delete plan');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete plan' }));

    expect(await screen.findByTestId('client-route')).toBeInTheDocument();
    expect(sent.order).toEqual(['delete']);
  });

  it('stays when the server says the plan has started', async () => {
    const { user } = await open(draftPlan({ clientToday: '2030-01-01', sessionLocks: [], sessionExecutions: [] }), {
      delete: () => planProblem(409, 'PLAN_ALREADY_STARTED'),
    });

    await choosePlanAction(user, 'Delete plan');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete plan' }));

    await waitFor(() => expect(toastMessages()).toEqual(["This plan can't be deleted because a published week has already started."]));
    expect(screen.getByTestId('week-1')).toBeInTheDocument();
  });
});

describe('ClientTrainingPlanEditorPage, version after publishing and unpublishing', () => {
  const banner = () => screen.queryByRole('button', { name: 'Load the latest version' });
  const actions = [
    {
      action: 'publish',
      start: draftPlan,
      run: (user: Rendered['user']) => user.click(screen.getByRole('button', { name: 'Publish week 3' })),
      toast: 'Week 3 is published.',
      publishButtons: 0,
    },
    {
      action: 'unpublish',
      start: () => published(draftPlan(), 3),
      run: async (user: Rendered['user']) => {
        await choosePlanAction(user, 'Unpublish week 3');
        await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Back to draft' }));
      },
      toast: 'Week 3 is unpublished.',
      publishButtons: 1,
    },
  ];
  /** Finishing saves the edit first, which shows the version the editor now holds. */
  async function saveAnEdit(user: Rendered['user']) {
    await editName(user);
    await choosePlanAction(user, 'Finish plan');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Finish plan' }));
  }

  it.each(actions)('keeps the old version and shows the conflict when another tab saved before $action', async ({ start, run, toast, publishButtons }) => {
    const plan = start();
    const { user, sent } = await open(plan, { put: () => planProblem(409, 'PLAN_VERSION_CONFLICT') }, { savedElsewhere: true });

    await run(user);

    await waitFor(() => expect(toastMessages()).toEqual([toast]));
    expect(banner()).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: 'Publish week 3' })).toHaveLength(publishButtons);

    await saveAnEdit(user);

    await waitFor(() => expect(sent.updates).toHaveLength(1));
    expect(sent.updates[0]!.version).toBe(plan.version);
    expect(screen.getByRole('textbox', { name: /Plan name/ })).toHaveValue('Base block II');
  });

  it.each(actions)('takes the new version when $action was the only change', async ({ start, run, toast }) => {
    const plan = start();
    const { user, sent } = await open(plan);

    await run(user);

    await waitFor(() => expect(toastMessages()).toEqual([toast]));
    expect(banner()).not.toBeInTheDocument();

    await saveAnEdit(user);

    await waitFor(() => expect(sent.updates).toHaveLength(1));
    expect(sent.updates[0]!.version).toBe(plan.version! + 1);
  });
});

describe('ClientTrainingPlanEditorPage, overlapping saves and actions', () => {
  const banner = () => screen.queryByRole('button', { name: 'Load the latest version' });
  function held() {
    let release = () => {};
    const promise = new Promise<void>((resolve) => (release = resolve));
    return { promise, release };
  }

  it('publishes after a save still in flight, without a false conflict', async () => {
    const put = held();
    const { user, sent } = await open(undefined, undefined, { hold: { put: put.promise } });
    await editName(user);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent.updates).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Publish week 3' }));
    put.release();

    await waitFor(() => expect(toastMessages()).toEqual(['Week 3 is published.']));
    expect(sent.updates.map((update) => update.version)).toEqual([7, 8]);
    expect(banner()).not.toBeInTheDocument();
  });

  it('saves after a publish still in flight, without a false conflict', async () => {
    const publish = held();
    const { user, sent } = await open(undefined, undefined, { hold: { publish: publish.promise } });

    await user.click(screen.getByRole('button', { name: 'Publish week 3' }));
    await waitFor(() => expect(sent.order).toEqual(['publish']));
    await editName(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    publish.release();

    await waitFor(() => expect(sent.updates.map((update) => update.version)).toEqual([8]));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled());
    expect(sent.order).toEqual(['publish', 'put']);
    expect(banner()).not.toBeInTheDocument();
  });
});

describe('ClientTrainingPlanEditorPage, week menu', () => {
  it('removes a draft week and saves the plan without it', async () => {
    const { user, sent } = await open();

    await user.click(screen.getByRole('button', { name: 'Week 3 menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete week 3' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Eva can’t see week 3. It is deleted from the plan and the plan is saved.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete week 3' }));

    await waitFor(() => expect(sent.updates).toHaveLength(1));
    expect(sent.updates[0]!.weeks!.map((week) => week.weekNumber)).toEqual([1, 2]);
  });

  it('copies a week onto another from the menu', async () => {
    const { user } = await open(lockedPlan());

    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    // By keyboard: jsdom has no layout, so a pointer moving into the submenu closes it.
    screen.getByRole('menuitem', { name: 'Copy to another week' }).focus();
    await user.keyboard('{ArrowRight}');
    await screen.findByRole('menuitem', { name: 'Week 3' });
    await user.keyboard('{Enter}');

    expect(within(screen.getByTestId('week-3')).getByRole('button', { name: 'Open Pull' })).toBeInTheDocument();
  });
});

describe('ClientTrainingPlanEditorPage, ended, closed and outside the plan', () => {
  it('offers to finish a plan whose last week is over', async () => {
    const { user } = await open(lockedPlan({ clientToday: '2030-02-01' }));

    const banner = screen.getByTestId('plan-ended-banner');
    expect(banner).toHaveTextContent('This plan\'s last week is over.');
    await user.click(within(banner).getByRole('button', { name: 'Finish plan' }));

    expect(screen.getByRole('alertdialog')).not.toHaveTextContent('left this week');
  });

  it('shows a closed plan read-only, with results still readable', async () => {
    const { user } = await open(lockedPlan({ status: 'Completed' }));

    expect(screen.getByTestId('plan-closed')).toHaveTextContent('This plan is closed and can’t be edited.');
    expect(screen.getByTestId('plan-closed')).toHaveTextContent('see what Eva did');
    expect(screen.getByRole('banner')).toHaveTextContent('Finished');
    for (const name of ['Save', 'Publish', 'Plan actions', 'Undo', 'Week 1 menu']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: 'Open Pull, Locked' }));
    expect(screen.getByTestId('session-popover')).toHaveTextContent('Locked · the plan is closed');
    expect(within(screen.getByTestId('session-popover')).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it.each([
    ['2030-01-27T12:00:00Z', 'Finished on Sun, Jan 27, after all 3 weeks.'],
    ['2030-01-16T12:00:00Z', 'Finished on Wed, Jan 16, after week 2 of 3.'],
  ])('says when a closed plan finished (%s)', async (dateCompleted, line) => {
    await open(lockedPlan({ status: 'Completed', dateCompleted }));

    expect(screen.getByTestId('client-training-info')).toHaveTextContent(line);
  });

  it('says nothing about finishing without a completion date', async () => {
    await open(lockedPlan({ status: 'Completed' }));

    expect(screen.getByTestId('client-training-info')).not.toHaveTextContent('Finished on');
  });

  it('gives a closed plan no drag grips, inert week rows or week actions', async () => {
    const plan = lockedPlan({ status: 'Completed' });
    await open({ ...plan, weeks: plan.weeks!.slice(0, 2) });

    const week = screen.getByTestId('week-1');
    expect(within(week).queryByTestId('week-grip')).not.toBeInTheDocument();
    expect(within(week).queryByTestId('week-menu-placeholder')).not.toBeInTheDocument();
    expect(week.closest('[aria-disabled]')).toBeNull();
    expect(within(screen.getByTestId('week-header-1')).getByText('Published')).toBeInTheDocument();
    expect(within(screen.getByTestId('week-header-1')).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByTestId('client-training-info')).not.toHaveTextContent('Start date cannot be changed');
  });

  it('leaves the years out of a week that crosses one', async () => {
    await open(lockedPlan({ startDate: '2029-12-24', clientToday: '2029-12-25' }));

    const week = screen.getByTestId('week-2');
    expect(week).toHaveTextContent(/Dec 31\s–\sJan 6/);
    expect(week).not.toHaveTextContent(/20[23]\d/);
  });

  it('locks editing, saving and publishing for a client outside the plan', async () => {
    serveTrainingEditorApi({ plan: draftPlan(), client: { isOutsidePlan: true } });
    const { user } = renderTrainingEditor();
    await loaded();
    const paywall = () => screen.getByRole('dialog');
    const close = () => user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(paywall()).toBeInTheDocument();
    await close();
    await user.click(headerPublish());
    expect(paywall()).toBeInTheDocument();
    await close();
    await user.click(screen.getByRole('button', { name: 'Week 2 menu' }));
    await user.click(screen.getByRole('menuitem', { name: /Clear/ }));
    expect(paywall()).toBeInTheDocument();
    await close();
    expect(screen.getByRole('button', { name: 'Open Pull' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Plan info' }));
    expect(screen.getByText('Eva is outside your plan.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See higher plans' }));
    expect(paywall()).toBeInTheDocument();
  });
});

describe('ClientTrainingPlanEditorPage, reusing a closed plan', () => {
  const COPY_ID = 'a1000000-0000-4000-8000-0000000000c0';

  async function openClosed({ outside = false } = {}) {
    const plan = lockedPlan({ status: 'Completed' });
    const copies: { clientId?: string }[] = [];
    serveTrainingEditorApi({ plan, client: { isOutsidePlan: outside } });
    server.use(
      http.post(apiUrl(`/training/plans/${PLAN_ID}/copy`), async ({ request }) => {
        copies.push((await request.json()) as { clientId?: string });
        return HttpResponse.json({ ...plan, planId: COPY_ID, status: 'Draft', name: 'The copy' });
      }),
      http.get(apiUrl(`/training/plans/${COPY_ID}`), () => HttpResponse.json({ ...plan, planId: COPY_ID, status: 'Draft', name: 'The copy' })),
    );
    const rendered = renderTrainingEditor();
    await loaded();
    return { copies, ...rendered };
  }

  it('duplicates the plan for the client and opens the copy', async () => {
    const { user, copies } = await openClosed();

    await user.click(screen.getByRole('button', { name: 'Duplicate for Eva' }));

    expect(await screen.findByRole('heading', { name: 'The copy' })).toBeInTheDocument();
    expect(copies).toEqual([{ clientId: CLIENT_ID }]);
  });

  it('opens the paywall instead of copying for a client outside the plan', async () => {
    const { user, copies } = await openClosed({ outside: true });

    await user.click(screen.getByRole('button', { name: 'Duplicate for Eva' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(copies).toEqual([]);
  });

  it('opens save as template with this plan', async () => {
    const { user } = await openClosed();

    await user.click(screen.getByRole('button', { name: 'Save as template' }));

    const dialog = screen.getByRole('dialog', { name: 'Save as template' });
    expect(within(dialog).getByRole('textbox', { name: 'Template name' })).toHaveValue('Base block');
  });

  it('offers neither on a running plan', async () => {
    await open(lockedPlan());

    expect(screen.queryByRole('button', { name: 'Duplicate for Eva' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save as template' })).not.toBeInTheDocument();
  });
});
