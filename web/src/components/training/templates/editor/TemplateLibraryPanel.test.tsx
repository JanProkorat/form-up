import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { serveWorkoutDetail } from '@/test/msw/workouts';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { OWN_NO_GOAL } from '@/test/trainingTemplates';
import { TEMPLATE_ID, serveTemplateEditorApi, session, templateDetail } from '@/test/trainingTemplateEditor';
import { useToastStore } from '@/stores/toast';

/** The library "+" buttons, end to end through the editor: the drag path shares the same apply steps. */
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

/** The other template fills Monday of its week 1 with one session. */
function serveLibraryTemplate(editorDetail: ReturnType<typeof templateDetail>, respond?: () => Response) {
  const source = templateDetail({
    templateId: OWN_NO_GOAL.templateId,
    name: OWN_NO_GOAL.name,
    trainingDays: [1],
    weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 1, sessions: [session('src-1', 'Core circuit', 1)] }] }],
  });
  server.use(
    http.get(apiUrl('/training/plan-templates/:templateId'), ({ params }) => {
      if (params.templateId === OWN_NO_GOAL.templateId) {
        return respond?.() ?? HttpResponse.json(source);
      }
      return HttpResponse.json(editorDetail);
    }),
  );
}

async function openTab(user: Editor['user'], name: string) {
  await user.click(await screen.findByRole('tab', { name }));
}

async function clickApply(user: Editor['user']) {
  await openTab(user, 'Templates');
  await user.click(await screen.findByRole('button', { name: `Apply the sessions of ${OWN_NO_GOAL.name} to this template` }));
}

const monday = () => screen.getByTestId('day-1-1');

function emptyTemplate() {
  const detail = templateDetail();
  detail.weeks = detail.weeks!.map((week) => ({ ...week, days: (week.days ?? []).map((day) => ({ ...day, sessions: [] })) }));
  return detail;
}

describe('TemplateLibraryPanel Templates tab', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('"+" on a template with content asks first, and Cancel changes nothing', async () => {
    serveTemplateEditorApi(templateDetail());
    serveLibraryTemplate(templateDetail());
    const { user } = renderEditor();

    await clickApply(user);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(monday()).queryByText('Core circuit')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('Append adds the sessions next to the existing ones, and one Undo reverts it', async () => {
    serveTemplateEditorApi(templateDetail());
    serveLibraryTemplate(templateDetail());
    const { user } = renderEditor();

    await clickApply(user);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Append' }));

    await waitFor(() => expect(within(monday()).getByText('Core circuit')).toBeInTheDocument());
    expect(within(monday()).getByText('Full body C')).toBeInTheDocument();
    expect(within(monday()).getByText('Mobility reset')).toBeInTheDocument();
    expect(screen.queryByTestId('week-3')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(monday()).queryByText('Core circuit')).not.toBeInTheDocument());
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
  });

  it('Override replaces the sessions of the days the other template fills', async () => {
    serveTemplateEditorApi(templateDetail());
    serveLibraryTemplate(templateDetail());
    const { user } = renderEditor();

    await clickApply(user);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Override' }));

    await waitFor(() => expect(within(monday()).getByText('Core circuit')).toBeInTheDocument());
    expect(within(monday()).queryByText('Full body C')).not.toBeInTheDocument();
    // Friday is a day the other template leaves empty.
    expect(within(screen.getByTestId('day-1-5')).getByText('Pull day')).toBeInTheDocument();
  });

  it('"+" applies straight away when this template has no sessions', async () => {
    serveTemplateEditorApi(emptyTemplate());
    serveLibraryTemplate(emptyTemplate());
    const { user } = renderEditor();

    await clickApply(user);

    await waitFor(() => expect(within(monday()).getByText('Core circuit')).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('refuses with a toast when Append would pass 14 sessions in a week', async () => {
    const full = templateDetail();
    full.weeks = [
      {
        weekNumber: 1,
        days: Array.from({ length: 7 }, (_, index) => ({
          dayOfWeek: index + 1,
          sessions: index === 0 ? Array.from({ length: 14 }, (_unused, n) => session(`f-${n}`, `Filler ${n}`, n + 1)) : [],
        })),
      },
    ];
    serveTemplateEditorApi(full);
    serveLibraryTemplate(full);
    const { user } = renderEditor();

    await clickApply(user);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Append' }));

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(useToastStore.getState().toasts[0]?.message).toBe('A week can have at most 14 sessions.');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('a template that was deleted meanwhile (404) shows a toast and changes nothing', async () => {
    serveTemplateEditorApi(templateDetail());
    serveLibraryTemplate(templateDetail(), () => HttpResponse.json({ status: 404, title: 'Not found' }, { status: 404, headers: { 'Content-Type': 'application/problem+json' } }));
    const { user } = renderEditor();

    await clickApply(user);

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });
});

describe('library "+" and the selected day', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('is disabled with a hint until a day is selected, and still lets the row drag', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    await openTab(user, 'Exercises');
    const add = await screen.findByRole('button', { name: /^Add Barbell back squat/ });
    expect(add).toBeDisabled();
    expect(screen.getByText('Select a day in the Program view first.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Drag Barbell back squat/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Select week 1, Wed' }));

    expect(screen.getByRole('button', { name: 'Select week 1, Wed' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Select a day in the Program view first.')).not.toBeInTheDocument();
    expect(add).toBeEnabled();
  });

  it('filters the Exercises tab through the filter popup', async () => {
    serveTemplateEditorApi(templateDetail());
    const api = serveExercisesApi();
    const { user } = renderEditor();

    await openTab(user, 'Exercises');
    await user.click(await screen.findByRole('button', { name: 'Filters' }));
    await user.click(within(await screen.findByTestId('library-filters')).getByRole('button', { name: 'Mobility' }));

    await waitFor(() => expect(api.searches.at(-1)?.searchParams.getAll('category')).toEqual(['Mobility']));
    expect(screen.getByTestId('library-filter-count')).toHaveTextContent('1');
  });

  it('is disabled on the Sessions and Workouts tabs too', async () => {
    serveTemplateEditorApi(templateDetail());
    serveWorkoutDetail();
    const { user } = renderEditor();

    await openTab(user, 'Sessions');
    expect(await screen.findByRole('button', { name: /^Add Full body C/ })).toBeDisabled();
    await openTab(user, 'Workouts');
    const rows = await screen.findAllByTestId('library-workout');
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(within(row).getByRole('button', { name: /^Add / })).toBeDisabled();
    }

    // Only "+" is off: the row itself still opens the workout's details.
    const details = within(rows[0]).getByRole('button', { name: /^Show details of / });
    expect(details).toBeEnabled();
    await user.click(details);
    expect(await screen.findByTestId('workout-info')).toBeInTheDocument();
  });

  it('adds an exercise as a new session on the selected day, and Undo clears the selection', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    await openTab(user, 'Exercises');
    await user.click(await screen.findByRole('button', { name: 'Select week 1, Wed' }));
    await user.click(await screen.findByRole('button', { name: /^Add Barbell back squat/ }));

    const wednesday = screen.getByTestId('day-1-3');
    await waitFor(() => expect(within(wednesday).getByText('Barbell back squat')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(wednesday).queryByText('Barbell back squat')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Select week 1, Wed' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('selecting a second day moves the selection, and clicking the selected day clears it', async () => {
    serveTemplateEditorApi(templateDetail());
    const { user } = renderEditor();

    const wed = await screen.findByRole('button', { name: 'Select week 1, Wed' });
    const fri = screen.getByRole('button', { name: 'Select week 1, Fri' });
    await user.click(wed);
    await user.click(fri);
    expect(wed).toHaveAttribute('aria-pressed', 'false');
    expect(fri).toHaveAttribute('aria-pressed', 'true');

    await user.click(fri);
    expect(fri).toHaveAttribute('aria-pressed', 'false');
  });

  it('a day with sessions can be selected, and clicking its chip opens the session popover without leaving Program', async () => {
    serveTemplateEditorApi(templateDetail());
    // The popover reads the exercises of the opened session; their details do not matter here.
    server.use(http.get(apiUrl('/exercises/:id'), () => HttpResponse.json({ status: 404, title: 'Not found' }, { status: 404 })));
    const { user } = renderEditor();

    const mon = await screen.findByRole('button', { name: 'Select week 1, Mon' });
    await user.click(mon);
    expect(mon).toHaveAttribute('aria-pressed', 'true');

    await user.click(mon);
    await user.click(within(monday()).getByText('Mobility reset'));
    expect(await screen.findByTestId('session-popover')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select week 1, Mon' })).toBeInTheDocument();
    expect(screen.queryByTestId('template-day-view')).not.toBeInTheDocument();
  });
});
