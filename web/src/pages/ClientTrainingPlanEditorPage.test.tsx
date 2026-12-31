import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import {
  ExerciseDifficulty,
  FormResponseState,
  MuscleGroup,
  PrimaryGoal,
  QuestionnaireResponseKind,
  SetType,
  TrainingPlanStatus,
  WeekStatus,
  WorkoutFormat,
  type TrainingPlanTemplateDetailDto,
  type UpdateTrainingPlanRequest,
} from '@/api/generated';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { OWN_STRENGTH_BASE } from '@/test/trainingTemplates';
import { session, templateDetail } from '@/test/trainingTemplateEditor';
import {
  START,
  blankPlan,
  planProblem,
  planWeek,
  renderTrainingEditor,
  serveTrainingEditorApi,
  supersetSession,
  trainingPlan,
} from '@/test/clientTrainingEditor';
import { useToastStore } from '@/stores/toast';

type User = ReturnType<typeof renderTrainingEditor>['user'];

/** Fakes only Date, so timers, msw and Testing Library's polling keep running for real. */
function pinDate(now: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
}

const toastMessages = () => useToastStore.getState().toasts.map((toast) => toast.message);
const loaded = () => screen.findByTestId('week-1');

async function rename(user: User, name: string) {
  await user.click(screen.getByRole('tab', { name: 'Plan info' }));
  const field = screen.getByRole('textbox', { name: /Plan name/ });
  await user.clear(field);
  await user.type(field, name);
}

async function save(user: User) {
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

const superset = (name: string, order: number) => ({
  exerciseId: `i-${name}`,
  exerciseExternalId: `e-${name}`,
  exerciseName: name,
  order,
  restSeconds: 60,
  supersetGroup: 1,
  slots: [1],
  goal: 'Leave two reps',
  sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8, weightKg: 40 }],
});

/** The PUT an untouched `trainingPlan()` turns into: everything the server takes, as it came. */
const UNCHANGED: UpdateTrainingPlanRequest = {
  name: 'Base block',
  description: 'Four days, heavy first',
  startDate: START,
  goal: PrimaryGoal.GainMuscle,
  targetWeightKg: 72,
  difficulty: ExerciseDifficulty.Intermediate,
  trainingDays: [1, 3],
  version: 7,
  weeks: [
    {
      weekNumber: 1,
      note: 'Ease in',
      dayNotes: { '3': 'Mobility first' },
      sessions: [
        {
          sessionId: 's-super',
          dayOfWeek: 1,
          name: 'Supersets',
          order: 1,
          notes: 'Warm up first',
          format: WorkoutFormat.Standard,
          sourceSessionTemplateId: 'b1000000-0000-4000-8000-000000000001',
          workouts: [
            {
              workoutId: 's-super-w',
              order: 1,
              name: 'Pair',
              notes: 'Back to back',
              exercises: [superset('Press', 1), superset('Row', 2)],
            },
          ],
          standaloneExercises: [
            {
              exerciseId: 'i-Curl',
              exerciseExternalId: 'e-Curl',
              exerciseName: 'Curl',
              order: 2,
              restSeconds: 60,
              sets: [{ setNumber: 1, type: SetType.Normal, reps: 6, repsMax: 8, weightKg: 40 }],
            },
          ],
        },
      ],
    },
    { weekNumber: 2, dayNotes: {}, sessions: [] },
  ],
};

function planWithDayNote() {
  const plan = trainingPlan();
  plan.weeks![0]!.days![2]!.note = 'Mobility first';
  return plan;
}

function templateOf(weekCount: number): TrainingPlanTemplateDetailDto {
  const base = templateDetail({ templateId: OWN_STRENGTH_BASE.templateId, name: OWN_STRENGTH_BASE.name });
  return {
    ...base,
    weeks: Array.from({ length: weekCount }, (_, index) => ({
      weekNumber: index + 1,
      days: [{ dayOfWeek: 1, sessions: [session(`t-${index + 1}`, `Template week ${index + 1}`, 1)] }],
    })),
    weekCount,
  };
}

function serveTemplate(detail: TrainingPlanTemplateDetailDto) {
  server.use(http.get(apiUrl(`/training/plan-templates/${OWN_STRENGTH_BASE.templateId}`), () => HttpResponse.json(detail)));
}

async function useTemplate(user: User) {
  await user.click(screen.getByRole('tab', { name: 'Library' }));
  await user.click(await screen.findByRole('tab', { name: 'Templates' }));
  await user.click(await screen.findByRole('button', { name: `Use ${OWN_STRENGTH_BASE.name}` }));
}

describe('ClientTrainingPlanEditorPage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends every field back unchanged when only the name changes', async () => {
    const api = serveTrainingEditorApi({ plan: planWithDayNote() });
    const { user } = renderTrainingEditor();
    await loaded();

    await rename(user, 'Base block II');
    await save(user);

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(api.updates).toStrictEqual([{ ...UNCHANGED, name: 'Base block II' }]);

    // The next save carries the version the server answered with.
    await rename(user, 'Base block III');
    await save(user);
    await waitFor(() => expect(api.updates).toHaveLength(2));
    expect(api.updates[1]?.version).toBe(8);
  });

  it('keeps supersets, slots and rep ranges after one set is edited and the session copied to another week', async () => {
    const api = serveTrainingEditorApi({ plan: planWithDayNote() });
    const { user } = renderTrainingEditor();
    await loaded();

    await user.click(screen.getByRole('button', { name: 'Open Supersets' }));
    const popover = await screen.findByTestId('session-popover');
    await user.click(within(popover).getByRole('button', { name: 'Edit block A' }));
    const weight = within(popover).getByRole('textbox', { name: 'Weight in kg for Press' });
    await user.clear(weight);
    await user.type(weight, '45');
    await user.click(within(popover).getByRole('button', { name: 'Week 2' }));
    await user.click(within(popover).getByRole('button', { name: 'Copy' }));
    await save(user);

    await waitFor(() => expect(api.updates).toHaveLength(1));
    const [original, copy] = api.updates[0]!.weeks.map((week) => week.sessions![0]!);
    for (const sent of [original!, copy!]) {
      const [press, row] = sent.workouts![0]!.exercises!;
      expect([press, row].map((exercise) => [exercise!.supersetGroup, exercise!.slots, exercise!.goal])).toEqual([
        [1, [1], 'Leave two reps'],
        [1, [1], 'Leave two reps'],
      ]);
      expect([press!.sets![0]!.weightKg, press!.sets![0]!.repsMax, row!.sets![0]!.repsMax]).toEqual([45, 8, 8]);
      expect(sent.standaloneExercises![0]!.sets![0]!.repsMax).toBe(8);
    }
    expect(copy!.sessionId).not.toBe(original!.sessionId);
  });

  it('shows each week\'s dates and the end date, and moves them with a new start Monday', async () => {
    pinDate('2029-12-20T12:00:00Z');
    const api = serveTrainingEditorApi();
    const { user } = renderTrainingEditor();
    await loaded();

    expect(screen.getByTestId('week-2')).toHaveTextContent('Jan 14 – 20');
    await user.click(screen.getByRole('tab', { name: 'Plan info' }));
    expect(screen.getByTestId('plan-end-date')).toHaveTextContent('Sun, Jan 20');

    await user.click(screen.getByTestId('plan-start-date'));
    const offered = within(await screen.findByRole('dialog')).getAllByRole('button');
    expect(offered.map((option) => option.textContent).filter((text) => !text?.startsWith('Mon, '))).toEqual([]);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mon, Jan 14' }));
    expect(screen.getByTestId('plan-end-date')).toHaveTextContent('Sun, Jan 27');
    expect(screen.getByTestId('week-2')).toHaveTextContent('Jan 21 – 27');
    await save(user);
    await waitFor(() => expect(api.updates[0]?.startDate).toBe('2030-01-14'));
  });

  it('asks a blank plan for its training days, on the Plan info tab', async () => {
    const api = serveTrainingEditorApi({ plan: blankPlan(), onboarding: { desiredTrainingFrequency: 'ThreePerWeek' } });
    const { user } = renderTrainingEditor();

    const card = await screen.findByTestId('blank-plan-card');
    expect(screen.getByRole('tab', { name: 'Plan info' })).toHaveAttribute('aria-selected', 'true');
    expect(card).toHaveTextContent('Eva wants to train 3 days a week.');
    await user.click(within(card).getByRole('button', { name: 'Done (3 days)' }));

    expect(screen.queryByTestId('blank-plan-card')).not.toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(api.updates[0]?.trainingDays).toEqual([1, 3, 5]));
  });

  it('fills an empty plan from a template without asking', async () => {
    serveTrainingEditorApi({ plan: blankPlan() });
    serveTemplate(templateOf(2));
    const { user } = renderTrainingEditor();
    await loaded();

    await useTemplate(user);

    expect(await screen.findByText('Template week 2')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps published weeks when a template replaces the drafts, can keep the length, and undoes in one step', async () => {
    const plan = trainingPlan({
      weeks: [planWeek(1, { 1: [supersetSession()] }, { status: WeekStatus.Published }), planWeek(2)],
    });
    const api = serveTrainingEditorApi({ plan });
    serveTemplate(templateOf(4));
    const { user } = renderTrainingEditor();
    await loaded();

    await useTemplate(user);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Keep 2 weeks/ }));
    await user.click(within(dialog).getByRole('button', { name: /Replace/ }));

    expect(within(screen.getByTestId('week-1')).getByText('Supersets')).toBeInTheDocument();
    expect(within(screen.getByTestId('week-2')).getByText('Template week 1')).toBeInTheDocument();
    expect(screen.queryByTestId('week-3')).not.toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(api.updates[0]?.weeks).toHaveLength(2));

    await useTemplate(user);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Replace/ }));
    expect(screen.getByTestId('week-4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByTestId('week-3')).not.toBeInTheDocument();
  });

  it.each([
    ['an empty template', () => HttpResponse.json(templateDetail({ weeks: [] })), 'This template has no sessions.'],
    ['a removed template', () => planProblem(404, 'TRAINING_PLAN_TEMPLATE_NOT_FOUND'), undefined],
    ['a failed load', () => planProblem(500, 'BOOM'), undefined],
  ])('leaves the plan alone and says so for %s', async (_, respond, message) => {
    serveTrainingEditorApi();
    server.use(http.get(apiUrl(`/training/plan-templates/${OWN_STRENGTH_BASE.templateId}`), respond));
    const { user } = renderTrainingEditor();
    await loaded();

    await useTemplate(user);

    await waitFor(() => expect(toastMessages()).toHaveLength(1));
    if (message) {
      expect(toastMessages()[0]).toBe(message);
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
  });

  it('turns off week operations that would move a published week', async () => {
    serveTrainingEditorApi({ plan: trainingPlan({ weeks: [planWeek(1), planWeek(2, {}, { status: WeekStatus.Published })] }) });
    const { user } = renderTrainingEditor();
    await loaded();

    await user.click(screen.getByRole('button', { name: 'Week 1 menu' }));
    const remove = screen.getByRole('menuitem', { name: /Delete week 1/ });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveTextContent('A published week can’t be moved or removed.');
  });

  it('shows the banner on a version conflict and keeps the edits, without a toast', async () => {
    serveTrainingEditorApi({ updateResponder: () => planProblem(409, 'PLAN_VERSION_CONFLICT') });
    const { user } = renderTrainingEditor();
    await loaded();

    await rename(user, 'Mine');
    await save(user);

    expect(await screen.findByRole('button', { name: 'Load the latest version' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Plan name/ })).toHaveValue('Mine');
    expect(toastMessages()).toEqual([]);
  });

  it.each([
    [409, 'TRAINING_SESSIONS_LOCKED', 'A session was done or locked while you were editing.'],
    [400, 'START_DATE_LOCKED', ''],
    [400, 'START_DATE_NOT_MONDAY', ''],
    [400, 'START_DATE_IN_PAST', ''],
    [500, 'SOMETHING_ELSE', ''],
  ])('keeps the edits after %s %s and shows one message, not a conflict', async (status, code, text) => {
    serveTrainingEditorApi({ updateResponder: () => planProblem(status, code) });
    const { user } = renderTrainingEditor();
    await loaded();

    await rename(user, 'Mine');
    await save(user);

    await waitFor(() => expect(toastMessages()).toHaveLength(1));
    expect(toastMessages()[0]).toContain(text);
    expect(toastMessages()[0]).not.toContain(code);
    expect(screen.queryByRole('button', { name: 'Load the latest version' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Plan name/ })).toHaveValue('Mine');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it.each([
    [
      'a new start date',
      async (user: User) => {
        await user.click(screen.getByRole('tab', { name: 'Plan info' }));
        await user.click(screen.getByTestId('plan-start-date'));
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Mon, Jan 14' }));
      },
      () => expect(screen.getByTestId('week-2')).toHaveTextContent('Jan 21 – 27'),
    ],
    [
      'an added week',
      async (user: User) => {
        await user.click(screen.getByRole('button', { name: 'Add week' }));
        await user.click(await screen.findByRole('menuitem', { name: /^Copy last week/ }));
      },
      () => expect(screen.getByTestId('week-3')).toBeInTheDocument(),
    ],
  ])('says %s runs into another plan and keeps the edit', async (_, edit, expectKept) => {
    pinDate('2029-12-20T12:00:00Z');
    const api = serveTrainingEditorApi({ updateResponder: () => planProblem(409, 'PLAN_OVERLAP') });
    const { user } = renderTrainingEditor();
    await loaded();

    await edit(user);
    await save(user);

    await waitFor(() => expect(toastMessages()).toEqual(['The plan’s weeks overlap another plan this client already has.']));
    expect(api.updates).toHaveLength(1);
    expectKept();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
    expect(screen.queryByRole('button', { name: 'Load the latest version' })).not.toBeInTheDocument();
  });

  it('opens the upgrade dialog when the client is over the plan limit', async () => {
    serveTrainingEditorApi({ updateResponder: () => planProblem(403, 'CLIENT_OVER_PLAN_LIMIT') });
    const { user } = renderTrainingEditor();
    await loaded();

    await rename(user, 'Mine');
    await save(user);

    expect(await screen.findByRole('dialog')).toHaveTextContent('Eva');
    expect(toastMessages()).toEqual([]);
  });

  it('shows the body parts a save brings back', async () => {
    serveTrainingEditorApi({
      updateResponder: () => HttpResponse.json(trainingPlan({ version: 8, exerciseBodyParts: { 'e-Press': [MuscleGroup.Chest] } })),
    });
    const { user } = renderTrainingEditor();
    const week = await loaded();
    expect(within(week).queryByText('Chest')).not.toBeInTheDocument();

    await rename(user, 'Mine');
    await save(user);

    expect(await within(week).findByText('Chest')).toBeInTheDocument();
  });

  it('shows the body parts of an exercise the last save does not know, without saving', async () => {
    const api = serveTrainingEditorApi();
    server.use(
      http.get(apiUrl('/exercises/:exerciseId'), ({ params }) =>
        params.exerciseId === 'search' ? undefined : HttpResponse.json(params.exerciseId === 'e-Press' ? { mainMuscles: [MuscleGroup.Chest] } : {}),
      ),
    );
    renderTrainingEditor();

    expect(await within(await loaded()).findByText('Chest')).toBeInTheDocument();
    expect(api.updates).toEqual([]);
  });

  it('asks before leaving with unsaved edits', async () => {
    serveTrainingEditorApi();
    const { user } = renderTrainingEditor();
    await loaded();

    await rename(user, 'Mine');
    await user.click(screen.getByRole('button', { name: 'Eva Novak' }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('You have unsaved changes to this plan.');
    expect(screen.queryByTestId('client-route')).not.toBeInTheDocument();
  });

  it.each([403, 404])('says the plan is not there on %s', async (status) => {
    serveTrainingEditorApi({ planResponder: () => planProblem(status, 'NOPE') });
    renderTrainingEditor();

    expect(await screen.findByRole('link', { name: 'Back to client' })).toBeInTheDocument();
    expect(screen.queryByTestId('week-1')).not.toBeInTheDocument();
  });

  it('does not open another client\'s plan', async () => {
    serveTrainingEditorApi({ plan: trainingPlan({ clientId: 'someone-else' }) });
    renderTrainingEditor();

    expect(await screen.findByRole('link', { name: 'Back to client' })).toBeInTheDocument();
  });

  it('offers a retry when the plan fails to load', async () => {
    let fail = true;
    serveTrainingEditorApi({ planResponder: () => (fail ? planProblem(500, 'BOOM') : undefined) });
    const { user } = renderTrainingEditor();

    const retry = await screen.findByRole('button', { name: /again|retry/i }, { timeout: 4000 });
    fail = false;
    await user.click(retry);
    expect(await loaded()).toBeInTheDocument();
  });

  it.each([TrainingPlanStatus.Completed, TrainingPlanStatus.Archived])(
    'is read-only for a %s plan and still shows Plan info and Forms',
    async (status) => {
      serveTrainingEditorApi({ plan: trainingPlan({ status }) });
      renderTrainingEditor();
      await loaded();

      expect(screen.queryByRole('button', { name: /^Saved?$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Library' })).not.toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Plan info' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Forms' })).toBeInTheDocument();
    },
  );

  it('marks the Forms tab when an answer is new', async () => {
    serveTrainingEditorApi({
      forms: {
        current: [
          { kind: QuestionnaireResponseKind.Onboarding, state: FormResponseState.Answered, isNew: true },
        ],
      },
    });
    renderTrainingEditor();
    await loaded();

    expect(await screen.findByRole('tab', { name: /Forms.*New answer/ })).toBeInTheDocument();
  });
});
