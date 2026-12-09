import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { LibraryVisibility } from '@/api/generated';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import { exerciseSummary } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { TEMPLATE_ID, serveTemplateEditorApi, templateDetail } from '@/test/trainingTemplateEditor';

async function renderInfoTab(overrides: Parameters<typeof templateDetail>[0] = {}) {
  serveTemplateEditorApi(templateDetail(overrides));
  const rendered = renderWithProviders([{ path: '/training-templates/:templateId', element: <TrainingTemplateEditorPage /> }], {
    auth: { roles: ['Trainer'] },
    initialEntries: [`/training-templates/${TEMPLATE_ID}`],
  });
  await screen.findByRole('heading', { name: 'Strength base — 8 weeks' });
  await rendered.user.click(screen.getByRole('tab', { name: 'Template info' }));
  return rendered;
}

describe('TemplateInfoPanel', () => {
  it('shows the template values in its fields, chips and day toggles', async () => {
    await renderInfoTab();

    expect(screen.getByRole('textbox', { name: /Template name/ })).toHaveValue('Strength base — 8 weeks');
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('Heavy lifts early in the week');
    expect(screen.getByRole('radio', { name: 'Performance' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Intermediate' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Mon' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Tue' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Days left out show as rest days in the editor.')).toBeInTheDocument();
  });

  it('marks the template dirty when the name is typed and undo restores it', async () => {
    const { user } = await renderInfoTab();

    await user.type(screen.getByRole('textbox', { name: /Template name/ }), '!');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
    expect(screen.getByRole('textbox', { name: /Template name/ })).toHaveValue('Strength base — 8 weeks!');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('textbox', { name: /Template name/ })).toHaveValue('Strength base — 8 weeks');
    expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
  });

  it('turns an empty day into a rest cell in the Program grid when its training day is switched off', async () => {
    const { user } = await renderInfoTab();

    // Wednesday trains but holds nothing: a "+", not rest.
    expect(within(screen.getByTestId('day-1-3')).queryByText('Rest')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Wed' }));

    expect(within(screen.getByTestId('day-1-3')).getByText('Rest')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it('changes the goal and level through one undo step each', async () => {
    const { user } = await renderInfoTab();

    await user.click(screen.getByRole('radio', { name: 'Beginner' }));
    expect(screen.getByRole('radio', { name: 'Beginner' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('radio', { name: 'Intermediate' })).toBeChecked();
  });

  it('describes the first week\'s load: minutes, sessions, days, average and body parts', async () => {
    await renderInfoTab();

    const card = screen.getByTestId('template-info-load');
    expect(within(card).getByRole('heading', { name: 'WEEK 1 · TRAINING LOAD' })).toBeInTheDocument();
    expect(within(card).getByText('min / week').previousElementSibling).toHaveTextContent('5');
    expect(within(card).getByText('Sessions').nextElementSibling).toHaveTextContent('3');
    expect(within(card).getByText('Days').nextElementSibling).toHaveTextContent('2');
    expect(within(card).getByText('Avg / session').nextElementSibling).toHaveTextContent('2 min');
    const parts = within(within(card).getByRole('list', { name: 'Body parts trained' })).getAllByRole('listitem');
    expect(parts.map((item) => item.textContent)).toEqual(['Quadriceps', 'Glutes', 'Back', 'Biceps']);
  });

  it('follows the selected session to its week', async () => {
    // Opening a session shows the Session view, which loads each exercise's detail for its body-part tags.
    server.use(
      http.get(apiUrl('/exercises/:exerciseId'), ({ params }) =>
        params.exerciseId === 'search' ? undefined : HttpResponse.json({ ...exerciseSummary(), exerciseId: String(params.exerciseId) }),
      ),
    );
    const { user } = await renderInfoTab();

    await user.click(within(screen.getByTestId('week-2')).getByRole('button', { name: 'Open Full body C' }));
    const card = screen.getByTestId('template-info-load');
    expect(card).toHaveTextContent('WEEK 2');
    expect(within(card).getByText('Sessions').nextElementSibling).toHaveTextContent('1');
    expect(within(card).getByText('Avg / session').nextElementSibling).toHaveTextContent('2 min');
  });

  it('shows how many clients use the template and that it is private', async () => {
    await renderInfoTab();

    expect(screen.getByTestId('template-info-usage')).toHaveTextContent('3 clients');
    expect(screen.getByTestId('template-info-visibility')).toHaveTextContent('Private · only you');
  });

  it('reads 1 client and Public for a public template used once', async () => {
    await renderInfoTab({ usedByClientCount: 1, visibility: LibraryVisibility.Public });

    expect(screen.getByTestId('template-info-usage')).toHaveTextContent(/^1 client$/);
    expect(screen.getByTestId('template-info-visibility')).toHaveTextContent('Public');
  });

  it('disables every input in read-only mode', async () => {
    serveTemplateEditorApi(templateDetail({ isOwnedByCurrentUser: false, visibility: LibraryVisibility.Public }));
    renderWithProviders([{ path: '/training-templates/:templateId', element: <TrainingTemplateEditorPage /> }], {
      auth: { roles: ['Trainer'] },
      initialEntries: [`/training-templates/${TEMPLATE_ID}`],
    });

    expect(await screen.findByRole('textbox', { name: /Template name/ })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Description' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Performance' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Beginner' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mon' })).toBeDisabled();
  });
});
