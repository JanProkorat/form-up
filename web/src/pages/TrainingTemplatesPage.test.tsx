import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import TrainingTemplatesPage from '@/pages/TrainingTemplatesPage';
import { HttpResponse, problem } from '@/test/msw/handlers';
import {
  serveCopyTrainingTemplate,
  serveCreateTrainingTemplate,
  serveDeleteTrainingTemplate,
  trainingTemplateSummary,
} from '@/test/msw/trainingTemplates';
import { OTHER_PUBLIC, OWN_NO_GOAL, OWN_STRENGTH_BASE, serveTrainingTemplatesApi, type TrainingTemplatesApi } from '@/test/trainingTemplates';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };

function lastList(api: TrainingTemplatesApi): URL {
  const url = api.requests.at(-1);
  if (!url) {
    throw new Error('no list request was sent');
  }
  return url;
}

function toastMessages(): string[] {
  return useToastStore.getState().toasts.map((toast) => toast.message);
}

async function rowOf(name: string): Promise<HTMLElement> {
  return (await screen.findByRole('link', { name })).closest('tr') as HTMLElement;
}

describe('TrainingTemplatesPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('lists a template with its goal, length, days per week, average session and usage, and pages "Viewing X of Y"', async () => {
    serveTrainingTemplatesApi();
    renderWithProviders(<TrainingTemplatesPage />, trainer);

    const row = within(await rowOf('Strength base — 8 weeks'));
    expect(row.getByText('Heavy lifts early in the week')).toBeInTheDocument();
    expect(row.getByText('Performance')).toBeInTheDocument();
    expect(row.getByText('8 weeks')).toBeInTheDocument();
    expect(row.getByText('3 days')).toBeInTheDocument();
    expect(row.getByText('55 min')).toBeInTheDocument();
    expect(row.getByText('2')).toBeInTheDocument();

    for (const header of ['Template', 'Goal', 'Length', 'Days / week', 'Avg session', 'Used by', 'Edited']) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
    expect(screen.getByText('Viewing 3 of 3')).toBeInTheDocument();
  });

  it('offers "+ Set goal" on an owned template without a goal, and only a dash on a read-only one', async () => {
    serveTrainingTemplatesApi();
    const { user, router } = renderWithProviders(
      [
        { path: '/training-templates', element: <TrainingTemplatesPage /> },
        { path: '/training-templates/:templateId', element: <div data-testid="editor-page" /> },
      ],
      { ...trainer, initialEntries: ['/training-templates'] },
    );

    const owned = within(await rowOf('Mobility & core'));
    const readOnly = within(await rowOf('Half marathon support'));
    expect(readOnly.queryByRole('button', { name: '+ Set goal' })).not.toBeInTheDocument();
    // The read-only row shows a dash for the missing goal; the owned row shows a dash for its missing average session.
    expect(readOnly.getAllByText('—').length).toBeGreaterThan(0);

    await user.click(owned.getByRole('button', { name: '+ Set goal' }));
    expect(router.state.location.pathname).toBe(`/training-templates/${OWN_NO_GOAL.templateId}`);
  });

  it('sends the picked filters as request parameters and returns to page 1', async () => {
    const api = serveTrainingTemplatesApi();
    const { user } = renderWithProviders(<TrainingTemplatesPage />, { ...trainer, initialEntries: ['/training-templates?page=2'] });

    await rowOf('Strength base — 8 weeks');
    expect(lastList(api).searchParams.get('page')).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Length' }));
    await user.click(await screen.findByRole('checkbox', { name: '5–8 weeks' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('length')).toEqual(['From5To8']));
    expect(lastList(api).searchParams.get('page')).toBe('1');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Goal' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Performance' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Mobility' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('goal')).toEqual(['Mobility', 'Performance']));
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Days per week' }));
    await user.click(await screen.findByRole('checkbox', { name: '3 days' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('daysPerWeek')).toEqual(['3']));
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'In use' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Not in use' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('usage')).toEqual(['NotInUse']));
  });

  it('offers the ten training goals and sends goals from the URL as repeated search parameters', async () => {
    const api = serveTrainingTemplatesApi();
    const { user } = renderWithProviders(<TrainingTemplatesPage />, {
      ...trainer,
      initialEntries: ['/training-templates?goal=Mobility,Nope,Health&days=2,9,4'],
    });

    await rowOf('Strength base — 8 weeks');
    expect(lastList(api).searchParams.getAll('goal')).toEqual(['Health', 'Mobility']);
    expect(lastList(api).searchParams.getAll('daysPerWeek')).toEqual(['2', '4']);

    await user.click(screen.getByRole('button', { name: /^Goal/ }));
    expect(await screen.findAllByRole('checkbox', { name: /^(Lose fat|Gain muscle|Maintain|Performance|Recomposition|Fitness|Health|Strength|Endurance|Mobility)$/ })).toHaveLength(10);
  });

  it('reads a legacy single-value URL as a one-item list', async () => {
    const api = serveTrainingTemplatesApi();
    renderWithProviders(<TrainingTemplatesPage />, { ...trainer, initialEntries: ['/training-templates?inUse=yes&days=3'] });

    await rowOf('Strength base — 8 weeks');
    expect(lastList(api).searchParams.getAll('usage')).toEqual(['InUse']);
    expect(lastList(api).searchParams.getAll('daysPerWeek')).toEqual(['3']);
  });

  it('deletes an own template after confirming', async () => {
    const api = serveTrainingTemplatesApi();
    const deletes = serveDeleteTrainingTemplate();
    const { user } = renderWithProviders(<TrainingTemplatesPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Actions for Strength base — 8 weeks' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(deletes.paths).toEqual([]);
    const listRequestsBefore = api.requests.length;
    await user.click(within(dialog).getByRole('button', { name: 'Delete template' }));

    await waitFor(() => expect(deletes.paths).toEqual([`/training/plan-templates/${OWN_STRENGTH_BASE.templateId}`]));
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(listRequestsBefore));
  });

  it('says so and refetches the list when the template to delete is already gone', async () => {
    const api = serveTrainingTemplatesApi();
    serveDeleteTrainingTemplate(() => problem(404, 'TRAINING_PLAN_TEMPLATE_NOT_FOUND'));
    const { user } = renderWithProviders(<TrainingTemplatesPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Actions for Strength base — 8 weeks' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const listRequestsBefore = api.requests.length;
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete template' }));

    await waitFor(() => expect(toastMessages()).toHaveLength(1));
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(listRequestsBefore));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers Open and Copy but no Delete on a read-only public template, and copies it', async () => {
    const api = serveTrainingTemplatesApi();
    const copies = serveCopyTrainingTemplate();
    const { user } = renderWithProviders(<TrainingTemplatesPage />, trainer);

    const row = await rowOf('Half marathon support');
    await user.click(within(row).getByRole('button', { name: 'Actions for Half marathon support' }));

    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
    const listRequestsBefore = api.requests.length;
    await user.click(screen.getByRole('menuitem', { name: 'Copy to my library' }));

    await waitFor(() => expect(copies.paths).toEqual([`/training/plan-templates/${OTHER_PUBLIC.templateId}/copy`]));
    await waitFor(() => expect(toastMessages()).toEqual(['"Half marathon support" was copied to your library.']));
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(listRequestsBefore));
  });

  it('creates a template from the drawer and opens its editor route', async () => {
    serveTrainingTemplatesApi();
    const created = trainingTemplateSummary({ templateId: 'd0000000-0000-4000-8000-0000000000aa', name: 'Hypertrophy' });
    const api = serveCreateTrainingTemplate(created);
    const { user, router } = renderWithProviders(
      [
        { path: '/training-templates', element: <TrainingTemplatesPage /> },
        { path: '/training-templates/:templateId', element: <div data-testid="editor-page" /> },
      ],
      { ...trainer, initialEntries: ['/training-templates'] },
    );

    await user.click(await screen.findByRole('button', { name: 'New template' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Hypertrophy');
    await user.type(within(drawer).getByRole('textbox', { name: 'Description' }), 'Upper / lower');
    await user.click(within(drawer).getByRole('radio', { name: 'Lose fat' }));
    await user.click(within(drawer).getByRole('button', { name: 'Advanced' }));
    await user.click(within(drawer).getByRole('tab', { name: 'Structure' }));
    await user.click(within(drawer).getByRole('button', { name: 'More weeks' }));
    expect(within(drawer).getByText('weeks · 63 days')).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Fri' }));
    await user.click(within(drawer).getByRole('button', { name: 'Mon' }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/training-templates/d0000000-0000-4000-8000-0000000000aa'));
    expect(api.bodies).toEqual([
      {
        name: 'Hypertrophy',
        description: 'Upper / lower',
        goal: 'LoseFat',
        difficulty: 'Advanced',
        weekCount: 9,
        trainingDays: [1, 5],
      },
    ]);
  });

  it('shows an error with Retry and recovers on retry', async () => {
    serveTrainingTemplatesApi({
      listResponder: (call) => (call === 1 ? new HttpResponse(null, { status: 500 }) : undefined),
      items: [OTHER_PUBLIC],
    });
    const { user } = renderWithProviders(<TrainingTemplatesPage />, trainer);

    expect(await screen.findByText("Couldn't load the training templates.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Half marathon support' })).toBeInTheDocument();
  });
});
