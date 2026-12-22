import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FORM_ID, onboardingForm, renderFormBuilderPage, serveForm, serveFormSaves } from '@/test/formBuilder';

async function openBuilder() {
  serveForm(onboardingForm());
  const view = renderFormBuilderPage();
  const title = await screen.findByRole('textbox', { name: 'Form name' });
  return { ...view, title };
}

describe('FormBuilderPage unsaved edits', () => {
  it('asks before an in-app link drops unsaved edits and stays on the page', async () => {
    const { user, router, title } = await openBuilder();
    await user.type(title, ' v2');

    await user.click(screen.getByRole('link', { name: 'Clients nav' }));

    expect(await screen.findByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/forms/${FORM_ID}`);
  });

  it('keeps the edit when the coach chooses to keep editing', async () => {
    const { user, router, title } = await openBuilder();
    await user.type(title, ' v2');
    await user.click(screen.getByRole('link', { name: 'Clients nav' }));

    await user.click(await screen.findByRole('button', { name: 'Keep editing' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/forms/${FORM_ID}`);
    expect(screen.getByRole('textbox', { name: 'Form name' })).toHaveValue('Intake form v2');
  });

  it('leaves for the target page when the coach confirms', async () => {
    const { user, router, title } = await openBuilder();
    await user.type(title, ' v2');
    await user.click(screen.getByRole('link', { name: 'Clients nav' }));

    await user.click(await screen.findByRole('button', { name: 'Leave' }));

    expect(await screen.findByTestId('clients-page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clients');
  });

  it('asks on the back button and returns to the forms list when the coach confirms', async () => {
    const { user, title } = await openBuilder();
    await user.type(title, ' v2');
    await user.click(screen.getByRole('button', { name: 'Back to forms' }));

    await user.click(await screen.findByRole('button', { name: 'Leave' }));

    expect(await screen.findByTestId('forms-list')).toBeInTheDocument();
  });

  it('asks on browser back too', async () => {
    serveForm(onboardingForm());
    const { user, router } = renderFormBuilderPage(['/clients', `/forms/${FORM_ID}`]);
    await user.type(await screen.findByRole('textbox', { name: 'Form name' }), ' v2');

    await act(() => router.navigate(-1));

    expect(await screen.findByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/forms/${FORM_ID}`);
  });

  it('navigates straight away when nothing was edited', async () => {
    const { user, router } = await openBuilder();

    await user.click(screen.getByRole('link', { name: 'Clients nav' }));

    expect(await screen.findByTestId('clients-page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clients');
  });
});

describe('FormBuilderPage questions', () => {
  async function openEmptyBuilder() {
    const form = onboardingForm({ questions: [] });
    serveForm(form);
    const saves = serveFormSaves(form);
    const view = renderFormBuilderPage();
    await screen.findByText('No questions yet');
    return { ...view, saves };
  }

  const titles = () =>
    screen.getAllByRole('textbox', { name: /^Question \d+ title$/ }).map((input) => (input as HTMLInputElement).value);

  it('starts an empty onboarding form with Save disabled and a default switch on the Info tab', async () => {
    const { user } = await openEmptyBuilder();

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    // Both tab panels stay mounted; the inactive one is hidden.
    const info = screen.getByTestId('form-info');
    expect(info).not.toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'Info' }));

    expect(within(info).getByLabelText('Default for new clients')).toBeVisible();
  });

  it('saves edited choices, the "Other" switch and a number range as each question config', async () => {
    const { user, saves } = await openEmptyBuilder();

    async function replace(label: string, value: string) {
      const input = screen.getByLabelText(label);
      await user.clear(input);
      await user.type(input, value);
    }

    await user.click(screen.getByRole('button', { name: 'Add Multiple choice' }));
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
    await replace('Question 1 title', 'Primary goals');
    await replace('Choice 1', 'Weight loss');
    await user.click(screen.getByRole('button', { name: 'Add choice' }));
    await replace('Choice 3', 'Strength');
    await user.click(screen.getByRole('switch', { name: 'Allow “Other”' }));

    await user.click(screen.getByRole('button', { name: 'Add Number' }));
    await replace('Question 2 title', 'Training days');
    await replace('Min', '0');
    await replace('Max', '7');
    await replace('Unit', 'days');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(saves).toHaveLength(1);
    const sent = saves[0]?.questions.map(({ orderIndex, type, label, config }) => ({
      orderIndex,
      type,
      label,
      config: JSON.parse(config ?? 'null') as unknown,
    }));
    expect(sent).toEqual([
      {
        orderIndex: 0,
        type: 'multi_select',
        label: 'Primary goals',
        config: { options: ['Weight loss', 'Option 2', 'Strength'], allowOther: true },
      },
      { orderIndex: 1, type: 'number', label: 'Training days', config: { min: 0, max: 7, unit: 'days' } },
    ]);

    // The saved copy from the server replaces the draft, so these fields are read back from its config.
    await user.click(screen.getByLabelText('Question 1 title'));
    expect(screen.getByLabelText('Choice 1')).toHaveValue('Weight loss');
    expect(screen.getByLabelText('Choice 2')).toHaveValue('Option 2');
    expect(screen.getByLabelText('Choice 3')).toHaveValue('Strength');
    expect(screen.getByRole('switch', { name: 'Allow “Other”' })).toBeChecked();
    await user.click(screen.getByLabelText('Question 2 title'));
    expect(screen.getByLabelText('Min')).toHaveValue('0');
    expect(screen.getByLabelText('Max')).toHaveValue('7');
    expect(screen.getByLabelText('Unit')).toHaveValue('days');
  });

  it('duplicates a question below itself and deletes only the copy', async () => {
    const { user } = await openEmptyBuilder();
    await user.click(screen.getByRole('button', { name: 'Add Number' }));
    await user.clear(screen.getByLabelText('Question 1 title'));
    await user.type(screen.getByLabelText('Question 1 title'), 'Training days');
    await user.click(screen.getByRole('button', { name: 'Add Text' }));
    await user.clear(screen.getByLabelText('Question 2 title'));
    await user.type(screen.getByLabelText('Question 2 title'), 'Injuries');

    await user.click(screen.getByRole('button', { name: 'Duplicate question 1' }));
    expect(titles()).toEqual(['Training days', 'Training days', 'Injuries']);

    await user.type(screen.getByLabelText('Question 2 title'), ' copy');
    await user.click(screen.getByRole('button', { name: 'Delete question 2' }));

    expect(titles()).toEqual(['Training days', 'Injuries']);
    expect(screen.getByTestId('question-count')).toHaveTextContent('2 questions');
  });
});
