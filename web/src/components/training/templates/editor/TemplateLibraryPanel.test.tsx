import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { OWN_NO_GOAL } from '@/test/trainingTemplates';
import { TEMPLATE_ID, serveTemplateEditorApi, session, templateDetail } from '@/test/trainingTemplateEditor';
import { useToastStore } from '@/stores/toast';

/** The "+" on a Templates row, end to end through the editor: the drag path shares the same apply step. */
function renderEditor() {
  return renderWithProviders(
    [
      { path: '/training-templates/:templateId', element: <TrainingTemplateEditorPage /> },
      { path: '/training-templates', element: <div /> },
    ],
    { auth: { roles: ['Trainer'] }, initialEntries: [`/training-templates/${TEMPLATE_ID}`] },
  );
}

function serveLibraryTemplate(editorDetail: ReturnType<typeof templateDetail>, respond?: () => Response) {
  const source = templateDetail({
    templateId: OWN_NO_GOAL.templateId,
    name: OWN_NO_GOAL.name,
    trainingDays: [2],
    weeks: [{ weekNumber: 1, days: [{ dayOfWeek: 2, sessions: [session('src-1', 'Core circuit', 1)] }] }],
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

async function openTemplatesTab(user: ReturnType<typeof renderEditor>['user']) {
  await user.click(await screen.findByRole('tab', { name: 'Templates' }));
  return screen.findByRole('button', { name: `Copy the weeks of ${OWN_NO_GOAL.name} to the first empty week` });
}

describe('TemplateLibraryPanel Templates tab', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('"+" appends the template weeks after the last week as one undo step', async () => {
    serveTemplateEditorApi(templateDetail());
    serveLibraryTemplate(templateDetail());
    const { user } = renderEditor();

    await user.click(await openTemplatesTab(user));

    const added = await screen.findByTestId('week-3');
    expect(within(added).getByText('Core circuit')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByTestId('week-3')).not.toBeInTheDocument());
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
  });

  it('"+" fills the first week with no sessions instead of appending', async () => {
    const detail = templateDetail();
    detail.weeks = [detail.weeks![0]!, { weekNumber: 2, days: [] }];
    serveTemplateEditorApi(detail);
    serveLibraryTemplate(detail);
    const { user } = renderEditor();

    await user.click(await openTemplatesTab(user));

    await waitFor(() => expect(within(screen.getByTestId('week-2')).getByText('Core circuit')).toBeInTheDocument());
    expect(screen.queryByTestId('week-3')).not.toBeInTheDocument();
  });

  it('a template that was deleted meanwhile (404) shows a toast and changes nothing', async () => {
    serveTemplateEditorApi(templateDetail());
    serveLibraryTemplate(templateDetail(), () => HttpResponse.json({ status: 404, title: 'Not found' }, { status: 404, headers: { 'Content-Type': 'application/problem+json' } }));
    const { user } = renderEditor();

    await user.click(await openTemplatesTab(user));

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(screen.queryByTestId('week-3')).not.toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });
});
