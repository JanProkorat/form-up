/**
 * The training copy-from-client dialog, save-as-template dialog and copy hook, mounted on a small host
 * with only a client id and a plan, the way the editor uses them.
 */
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CopyTrainingPlanResponse, TrainingPlanTemplateSummaryDto } from '@/api/generated';
import type { GetTrainingPlansResponse, TrainingPlanSummary } from '@/api/training-plan-types';
import CopyTrainingPlanFromClientDialog from '@/components/client-detail/training/CopyTrainingPlanFromClientDialog';
import SaveTrainingAsTemplateDialog from '@/components/client-detail/training/SaveTrainingAsTemplateDialog';
import { Toaster } from '@/components/ui/toast';
import { useCopyTrainingPlan } from '@/hooks/useCopyTrainingPlan';
import { useToastStore } from '@/stores/toast';
import { CLIENT_ID } from '@/test/clientDetail';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const SOURCE_CLIENT_ID = '44444444-4444-4444-4444-444444444444';
const PLAN_ID = '00000000-0000-0000-2716-000000000001';
const DRAFT_PLAN_ID = '00000000-0000-0000-2716-000000000002';
const COPY_PLAN_ID = '00000000-0000-0000-2716-000000000003';

function summary(overrides: Partial<TrainingPlanSummary>): TrainingPlanSummary {
  return {
    planId: PLAN_ID,
    name: 'Upper / lower split',
    clientId: SOURCE_CLIENT_ID,
    status: 'Active',
    weekCount: 8,
    version: 1,
    dateCreated: '2026-10-01T00:00:00Z',
    ...overrides,
  };
}

const SOURCE_PLANS = [
  summary({ startDate: '2026-10-05T00:00:00Z' }),
  summary({ planId: DRAFT_PLAN_ID, name: 'Strength base', status: 'Draft', weekCount: 1 }),
];

interface Served {
  planRequests: URL[];
  copyRequests: { planId: string; body: unknown }[];
}

/** Serves the client picker and the source plans; `copy` answers the copy request. */
function serveCopy({
  plans = () => HttpResponse.json(plansBody(SOURCE_PLANS)),
  copy = () => HttpResponse.json({ planId: COPY_PLAN_ID, status: 'Draft' } satisfies CopyTrainingPlanResponse, { status: 201 }),
}: { plans?: () => Response; copy?: () => Response } = {}): Served {
  const served: Served = { planRequests: [], copyRequests: [] };
  server.use(
    http.get(apiUrl('/trainer/clients'), () =>
      HttpResponse.json({
        clients: [
          { publicId: CLIENT_ID, firstName: 'Eva', lastName: 'Self' },
          { publicId: SOURCE_CLIENT_ID, firstName: 'Petr', lastName: 'Source' },
        ],
        totalCount: 2,
      }),
    ),
    http.get(apiUrl('/training/plans'), ({ request }) => {
      served.planRequests.push(new URL(request.url));
      return plans();
    }),
    http.post(apiUrl('/training/plans/:planId/copy'), async ({ request, params }) => {
      served.copyRequests.push({ planId: String(params.planId), body: await request.json() });
      return copy();
    }),
  );
  return served;
}

function plansBody(plans: TrainingPlanSummary[]): GetTrainingPlansResponse {
  return { plans, totalCount: plans.length, page: 1, pageSize: 100 };
}

function CopyDialogHost() {
  const [open, setOpen] = useState(true);
  return <CopyTrainingPlanFromClientDialog open={open} onOpenChange={setOpen} clientId={CLIENT_ID} clientFirstName="Eva" />;
}

const TRIGGER = 'duplicate';

function CopyHookHost() {
  const copy = useCopyTrainingPlan(CLIENT_ID);
  return (
    <button type="button" onClick={() => copy.mutate(PLAN_ID)}>
      {TRIGGER}
    </button>
  );
}

function SaveDialogHost() {
  const [plan, setPlan] = useState<{ planId: string; name: string } | undefined>({ planId: PLAN_ID, name: 'Winter block' });
  return <SaveTrainingAsTemplateDialog clientId={CLIENT_ID} plan={plan} onClose={() => setPlan(undefined)} />;
}

function renderHost(element: React.ReactElement) {
  useToastStore.setState({ toasts: [] });
  return renderWithProviders(
    [
      {
        element: (
          <>
            <Outlet />
            <Toaster />
          </>
        ),
        children: [
          { path: '/host', element },
          { path: '/clients/:clientId/training/:planId', element: <div data-testid="plan-editor" /> },
        ],
      },
    ],
    { initialEntries: ['/host'], auth: { roles: ['Trainer'] } },
  );
}

async function pickSourceClient(user: ReturnType<typeof renderHost>['user']) {
  await user.click(await screen.findByRole('button', { name: /Petr Source/ }));
}

async function copyFirstPlan(user: ReturnType<typeof renderHost>['user']) {
  await pickSourceClient(user);
  const row = (await screen.findByText('Upper / lower split')).closest('li') as HTMLElement;
  await user.click(within(row).getByRole('button', { name: 'Copy' }));
}

describe('Training: copy a plan from another client', () => {
  it('lists the picked client’s plans and copies one as a new draft', async () => {
    const served = serveCopy();
    const { user, router } = renderHost(<CopyDialogHost />);

    await screen.findByRole('button', { name: /Petr Source/ });
    expect(screen.queryByRole('button', { name: /Eva Self/ })).not.toBeInTheDocument();
    await pickSourceClient(user);

    const first = (await screen.findByText('Upper / lower split')).closest('li') as HTMLElement;
    expect(first).toHaveTextContent('8 weeks · Oct 5 – Nov 29');
    expect(first).toHaveTextContent('Active');
    const second = screen.getByText('Strength base').closest('li') as HTMLElement;
    expect(second).toHaveTextContent('1 week · no dates');
    expect(second).toHaveTextContent('Draft');
    expect(served.planRequests[0].searchParams.get('clientId')).toBe(SOURCE_CLIENT_ID);
    expect(served.planRequests[0].searchParams.get('pageSize')).toBe('100');

    await user.click(within(first).getByRole('button', { name: 'Copy' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/clients/${CLIENT_ID}/training/${COPY_PLAN_ID}`));
    expect(served.copyRequests).toEqual([{ planId: PLAN_ID, body: { clientId: CLIENT_ID } }]);
    expect(await screen.findByText('Plan copied as a new draft.')).toBeInTheDocument();
  });

  it('reads a refused plan list as a client with nothing to copy', async () => {
    serveCopy({ plans: () => new HttpResponse(null, { status: 403 }) });
    const { user } = renderHost(<CopyDialogHost />);

    await pickSourceClient(user);

    expect(await screen.findByText('This client has no training plans to copy.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pick another client' }));
    expect(await screen.findByRole('button', { name: /Petr Source/ })).toBeInTheDocument();
  });

  it('shows the generic error for a plan that is gone and reloads the list', async () => {
    const served = serveCopy({ copy: () => new HttpResponse(null, { status: 404 }) });
    const { user, router } = renderHost(<CopyDialogHost />);

    await copyFirstPlan(user);

    expect(await screen.findByText('Couldn’t copy the plan. Please try again.')).toBeInTheDocument();
    await waitFor(() => expect(served.planRequests).toHaveLength(2));
    expect(router.state.location.pathname).toBe('/host');
  });

  it('opens the outside-plan paywall instead of an error', async () => {
    serveCopy({ copy: () => problem(403, 'CLIENT_OVER_PLAN_LIMIT') });
    server.use(http.get(apiUrl('/users/me/subscription'), () => HttpResponse.json({ features: {} })));
    const { user } = renderHost(<CopyDialogHost />);

    await copyFirstPlan(user);

    expect(await screen.findByRole('dialog', { name: /Edit Eva.s plan on a higher plan/ })).toBeInTheDocument();
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});

describe('Training: copy hook', () => {
  it.each([
    [409, 'PLAN_OVERLAP', 'The plan’s weeks overlap another plan this client already has.'],
    [403, 'SUBSCRIPTION_REQUIRED', "This isn't part of your plan."],
    [400, 'START_DATE_NOT_MONDAY', 'Start date must be a Monday.'],
  ])('shows the coded message for %i %s and stays put', async (status, code, message) => {
    serveCopy({ copy: () => problem(status, code) });
    const { user, router } = renderHost(<CopyHookHost />);

    await user.click(screen.getByRole('button', { name: 'duplicate' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/host');
  });
});

describe('Training: save as template', () => {
  function serveSave(answer: () => Response) {
    const requests: unknown[] = [];
    server.use(
      http.post(apiUrl('/training/plan-templates/from-plan'), async ({ request }) => {
        requests.push(await request.json());
        return answer();
      }),
    );
    return requests;
  }

  it('saves the plan under its name as a private template', async () => {
    const requests = serveSave(() =>
      HttpResponse.json({ templateId: 't' } satisfies TrainingPlanTemplateSummaryDto, { status: 201 }),
    );
    const { user } = renderHost(<SaveDialogHost />);

    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    const name = within(dialog).getByRole('textbox', { name: 'Template name' });
    expect(name).toHaveValue('Winter block');
    await user.clear(name);
    await user.click(within(dialog).getByRole('button', { name: 'Save template' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Enter a name of up to 200 characters.');
    expect(requests).toHaveLength(0);

    await user.type(name, 'Base block');
    await user.click(within(dialog).getByRole('button', { name: 'Save template' }));

    expect(await screen.findByText('Template saved to your library.')).toBeInTheDocument();
    expect(requests).toEqual([{ planId: PLAN_ID, name: 'Base block', visibility: 'Private' }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says the plan is gone and closes', async () => {
    serveSave(() => problem(404, 'TRAINING_PLAN_TEMPLATE_NOT_FOUND'));
    const { user } = renderHost(<SaveDialogHost />);

    await user.click(await screen.findByRole('button', { name: 'Save template' }));

    expect(await screen.findByText('This plan no longer exists.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
