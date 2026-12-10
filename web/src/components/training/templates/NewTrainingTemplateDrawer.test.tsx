import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import NewTrainingTemplateDrawer from '@/components/training/templates/NewTrainingTemplateDrawer';
import { problem } from '@/test/msw/handlers';
import { serveCreateTrainingTemplate } from '@/test/msw/trainingTemplates';
import { renderWithProviders } from '@/test/render';

function renderDrawer(onCreated = vi.fn()) {
  const rendered = renderWithProviders(<NewTrainingTemplateDrawer open onClose={vi.fn()} onCreated={onCreated} />, {
    auth: { roles: ['Trainer'] },
  });
  return { ...rendered, onCreated };
}

describe('NewTrainingTemplateDrawer', () => {
  it('needs a name and a goal, and sends nothing until both are given', async () => {
    const api = serveCreateTrainingTemplate();
    const { user, onCreated } = renderDrawer();
    const drawer = await screen.findByRole('dialog');

    // Submitting from Structure sends the coach back to Details, where the failed field lives.
    await user.click(within(drawer).getByRole('tab', { name: 'Structure' }));
    expect(within(drawer).queryByRole('textbox', { name: /^Name/ })).not.toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));
    expect(within(drawer).getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
    const nameField = within(drawer).getByRole('textbox', { name: /^Name/ });
    expect(await within(drawer).findByText('Enter a name for the template.')).toHaveAttribute('id', nameField.getAttribute('aria-describedby'));
    expect(within(drawer).queryByRole('alert')).not.toBeInTheDocument();

    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Strength base');
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));
    expect(await within(drawer).findByText('Choose a goal.')).toBeInTheDocument();
    expect(api.bodies).toEqual([]);
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('offers the ten training goals and sends a training-only goal', async () => {
    const api = serveCreateTrainingTemplate();
    const { user } = renderDrawer();
    const drawer = await screen.findByRole('dialog');

    expect(within(drawer).getAllByRole('radio', { name: /^(Lose fat|Gain muscle|Maintain|Performance|Recomposition|Fitness|Health|Strength|Endurance|Mobility)$/ })).toHaveLength(10);
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Strength base');
    await user.click(within(drawer).getByRole('radio', { name: 'Strength' }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    await waitFor(() => expect(api.bodies).toHaveLength(1));
    expect(api.bodies[0]).toMatchObject({ goal: 'Strength' });
  });

  it('keeps the stepper between 1 and 52 weeks and shows the day count', async () => {
    const { user } = renderDrawer();
    const drawer = await screen.findByRole('dialog');

    await user.click(within(drawer).getByRole('tab', { name: 'Structure' }));
    expect(within(drawer).getByText('weeks · 56 days')).toBeInTheDocument();
    const fewer = within(drawer).getByRole('button', { name: 'Fewer weeks' });
    for (let step = 0; step < 7; step += 1) {
      await user.click(fewer);
    }
    expect(fewer).toBeDisabled();
    expect(within(drawer).getByText('week · 7 days')).toBeInTheDocument();
  });

  it('keeps the drawer open and shows the error when the server rejects the create', async () => {
    serveCreateTrainingTemplate(undefined, () => problem(400, 'INVALID_TRAINING_PLAN_TEMPLATE'));
    const { user, onCreated } = renderDrawer();
    const drawer = await screen.findByRole('dialog');

    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Strength base');
    await user.click(within(drawer).getByRole('radio', { name: 'Maintain' }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent("Couldn't create the template.");
    expect(within(drawer).getByRole('textbox', { name: /^Name/ })).toHaveValue('Strength base');
    expect(onCreated).not.toHaveBeenCalled();
  });
});
