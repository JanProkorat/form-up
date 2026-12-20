import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { serveWorkoutDetail } from '@/test/msw/workouts';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { TEMPLATE_ID, serveTemplateEditorApi, templateDetail } from '@/test/trainingTemplateEditor';
import { useToastStore } from '@/stores/toast';

/** The library "+" buttons, end to end through the editor. */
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

/** The exercise detail a new session's popover reads for its muscles; `search` falls through to the list handler. */
function serveExerciseDetail() {
  server.use(
    http.get(apiUrl('/exercises/:exerciseId'), ({ params }) =>
      params.exerciseId === 'search'
        ? undefined
        : HttpResponse.json({ exerciseId: String(params.exerciseId), name: String(params.exerciseId), mainMuscles: [], alsoWorkedMuscles: [] }),
    ),
  );
}

const monday = () => screen.getByTestId('day-1-1');

async function openTab(user: Editor['user'], name: string) {
  await user.click(await screen.findByRole('tab', { name }));
}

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

  it('adds an exercise as a new session that asks for its name, and one Undo takes back the session and its name', async () => {
    serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    const { user } = renderEditor();

    await openTab(user, 'Exercises');
    await user.click(await screen.findByRole('button', { name: 'Select week 1, Wed' }));
    await user.click(await screen.findByRole('button', { name: /^Add Barbell back squat/ }));

    // The session opens with an empty, focused name: the exercise's name is not taken over.
    const name = await within(await screen.findByTestId('session-popover')).findByRole('textbox', { name: 'Session name' });
    expect(name).toHaveValue('');
    expect(name).toHaveFocus();
    await user.type(name, 'Leg day{Enter}');
    // Confirmed, the name turns into the heading.
    expect(within(screen.getByTestId('session-popover')).getByRole('heading', { name: 'Leg day' })).toBeInTheDocument();

    const wednesday = screen.getByTestId('day-1-3');
    await waitFor(() => expect(within(wednesday).getByText('Leg day')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(wednesday).queryByText('Leg day')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Select week 1, Wed' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('removes a new session closed without a name, and leaves nothing to undo', async () => {
    serveTemplateEditorApi(templateDetail());
    serveExerciseDetail();
    const { user } = renderEditor();

    await openTab(user, 'Exercises');
    await user.click(await screen.findByRole('button', { name: 'Select week 1, Wed' }));
    await user.click(await screen.findByRole('button', { name: /^Add Barbell back squat/ }));
    const popover = await screen.findByTestId('session-popover');
    expect(within(popover).getByText('Without a name, the session is removed when you close it.')).toBeInTheDocument();

    await user.click(within(popover).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('session-popover')).not.toBeInTheDocument());
    expect(within(screen.getByTestId('day-1-3')).queryByTestId('template-session-chip')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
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
