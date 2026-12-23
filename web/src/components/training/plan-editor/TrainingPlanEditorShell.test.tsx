import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import TrainingPlanEditorShell from '@/components/training/plan-editor/TrainingPlanEditorShell';
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { docFromDetail, type TemplateDoc } from '@/components/training/templates/editor/templateEditorModel';
import { renderWithProviders } from '@/test/render';
import { serveTemplateEditorApi, session, templateDetail } from '@/test/trainingTemplateEditor';
import { useToastStore } from '@/stores/toast';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

type ShellProps = ComponentProps<typeof TrainingPlanEditorShell<TemplateDoc>>;

/** A minimal host of the shared editor. */
function renderShell(props: Partial<ShellProps> = {}) {
  const detail = templateDetail();
  serveTemplateEditorApi(detail);
  // The Day view looks up each exercise's muscles.
  server.use(http.get(apiUrl('/exercises/:exerciseId'), () => HttpResponse.json({})));
  const onSave = vi.fn(async (doc: TemplateDoc) => doc);
  const view = renderWithProviders(
    <TrainingPlanEditorShell
      initialDoc={docFromDetail(detail)}
      readOnly={false}
      backTo="/clients"
      onSave={onSave}
      saving={false}
      versionConflictCode="CONFLICT"
      onReload={() => {}}
      {...props}
    />,
  );
  return { ...view, onSave };
}

/** The template fixture with a rep range on the Monday session of week 1. */
function rangedDoc(reps: number, repsMax: number): TemplateDoc {
  const ranged = session('s-range', 'Ranged', 1);
  ranged.workouts![0]!.exercises![0]!.sets![0] = { setNumber: 1, reps, repsMax };
  const doc = docFromDetail(templateDetail());
  doc.weeks[0]!.days![0]!.sessions = [ranged];
  return doc;
}

async function editFirstBlock(user: ReturnType<typeof renderShell>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Day' }));
  await user.click(await screen.findByRole('button', { name: 'Edit block A' }));
}

const REPS_UP_TO = 'Ranged 0, set 1: reps up to';
// What a host puts into the slots.
const [CRUMB, ABOVE, BELOW, TEMPLATES] = ['Eva Svobodová', 'above the grid', 'below the grid', 'template list'];

describe('TrainingPlanEditorShell', () => {
  it('offers the rep-max input by default, as the template editor relies on it', async () => {
    const { user } = renderShell({ initialDoc: rangedDoc(8, 12) });
    await editFirstBlock(user);
    expect(screen.getByRole('textbox', { name: REPS_UP_TO })).toHaveValue('12');
  });

  it('has no rep-max input when the plan fields are dropped', async () => {
    const { user } = renderShell({ planFields: 'drop', initialDoc: rangedDoc(8, 12) });
    await editFirstBlock(user);
    expect(screen.getByRole('textbox', { name: 'Ranged 0, set 1: reps' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: REPS_UP_TO })).not.toBeInTheDocument();
  });

  it('marks a range that does not go up and does not save it', async () => {
    const { user, onSave } = renderShell({ planFields: 'keep', initialDoc: rangedDoc(8, 12) });
    await editFirstBlock(user);
    const upTo = screen.getByRole('textbox', { name: REPS_UP_TO });
    await user.clear(upTo);
    await user.type(upTo, '6');
    expect(upTo).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(useToastStore.getState().toasts.at(-1)?.message).toContain('a rep range needs whole numbers');
    expect(onSave).not.toHaveBeenCalled();
  });

  it("renders the host's header, week line, grid blocks and extra library tab", async () => {
    const { user } = renderShell({
      headerLeading: <span>{CRUMB}</span>,
      headerActions: ({ dirty }) => <button type="button">{dirty ? 'Publish changes' : 'Publish'}</button>,
      renderWeekMeta: (week) => `dates of week ${week}`,
      aboveGrid: () => <p>{ABOVE}</p>,
      belowGrid: () => <p>{BELOW}</p>,
      libraryExtraTabs: () => [{ id: 'templates', label: 'Templates', content: <p>{TEMPLATES}</p> }],
    });

    expect(await screen.findByText(CRUMB)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Training templates' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.getByTestId('week-2')).toHaveTextContent('dates of week 2');
    expect(screen.getByText(ABOVE)).toBeInTheDocument();
    expect(screen.getByText(BELOW)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Templates' }));
    expect(screen.getByText(TEMPLATES)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Day' }));
    expect(screen.getByTestId('template-day-view')).toHaveTextContent('dates of week 1');
  });

  it('turns off the week operations the guard refuses and says why', async () => {
    const published = new Set([2]);
    const { user } = renderShell({
      weekGuard: (before, after) => (changesPublishedWeek(before, after, published) ? 'Week 2 is published.' : undefined),
    });

    await user.click(await screen.findByRole('button', { name: 'Week 1 menu' }));
    for (const name of [/Duplicate/, /Insert.*above/i, /Delete/]) {
      expect(screen.getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('menuitem', { name })).toHaveTextContent('Week 2 is published.');
    }
    expect(screen.getByRole('menuitem', { name: /Clear/ })).not.toHaveAttribute('aria-disabled');
    await user.keyboard('{Escape}');

    // After the last published week nothing renumbers it.
    await user.click(screen.getByRole('button', { name: 'Add week' }));
    await user.click(await screen.findByRole('menuitem', { name: /Empty week/ }));
    await waitFor(() => expect(screen.getByTestId('week-3')).toBeInTheDocument());
  });

  it('takes nothing new on a locked day and opens its sessions read-only', async () => {
    const { user } = renderShell({ locks: { day: (week, day) => week === 1 && day === 1, session: (id) => id === 's-pull' } });

    const monday = await screen.findByTestId('day-1-1');
    expect(within(monday).queryByRole('button', { name: 'Select week 1, Mon' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add a session to week 1, Mon' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a session to week 1, Wed' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Day' }));
    expect(screen.queryByTestId('day-add-session')).not.toBeInTheDocument();
    const panel = screen.getAllByTestId('day-session-panel')[0]!;
    expect(within(panel).queryByRole('button', { name: 'Edit block A' })).not.toBeInTheDocument();
  });
});
