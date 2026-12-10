import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { LibraryVisibility, PrimaryGoal, type NutritionPlanTemplateSummaryDto } from '@/api/generated';
import PlanTemplatesPage from '@/pages/PlanTemplatesPage';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const nutritionist = { auth: { roles: ['Nutritionist'] } };

const CUT_PLAN: NutritionPlanTemplateSummaryDto = {
  templateId: 'd0000000-0000-4000-8000-000000000001',
  name: 'Cut plan',
  goal: PrimaryGoal.LoseFat,
  weekCount: 4,
  mealsPerDay: 4,
  usedBy: 0,
  visibility: LibraryVisibility.Private,
  isOwnedByCurrentUser: true,
  version: 1,
};

/** Serves the list and the subscription lookup, and records the URL of every list request. */
function servePlanTemplatesApi(): { lists: URL[] } {
  const lists: URL[] = [];
  server.use(
    http.get(apiUrl('/users/me/subscription'), () => HttpResponse.json({ features: { canUsePlanTemplates: true } })),
    http.get(apiUrl('/nutrition/plan-templates'), ({ request }) => {
      lists.push(new URL(request.url));
      return HttpResponse.json({ templates: [CUT_PLAN], totalCount: 1, page: 1, pageSize: 25 });
    }),
  );
  return { lists };
}

function lastList(api: { lists: URL[] }): URL {
  const url = api.lists.at(-1);
  if (!url) {
    throw new Error('no list request was sent');
  }
  return url;
}

describe('PlanTemplatesPage', () => {
  it('sends several goals as repeated goal parameters and the usage as a list', async () => {
    const api = servePlanTemplatesApi();
    const { user } = renderWithProviders(<PlanTemplatesPage />, { ...nutritionist, initialEntries: ['/plan-templates?page=2'] });

    await screen.findByText('Cut plan');
    expect(lastList(api).searchParams.get('page')).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Goal' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Lose fat' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Health' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('goal')).toEqual(['Health', 'LoseFat']));
    expect(lastList(api).searchParams.get('page')).toBe('1');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'In use' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Not in use' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('usage')).toEqual(['NotInUse']));
    expect(lastList(api).searchParams.has('inUse')).toBe(false);

    // Both values together are the same as none, so the backend gets both.
    await user.click(await screen.findByRole('checkbox', { name: 'In use' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('usage')).toEqual(['InUse', 'NotInUse']));
  });

  it('sends several week counts and meals-per-day values as repeated parameters', async () => {
    const api = servePlanTemplatesApi();
    const { user } = renderWithProviders(<PlanTemplatesPage />, nutritionist);

    await screen.findByText('Cut plan');
    await user.click(screen.getByRole('button', { name: 'Length' }));
    await user.click(await screen.findByRole('checkbox', { name: '8 weeks' }));
    await user.click(await screen.findByRole('checkbox', { name: '4 weeks' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('weekCount')).toEqual(['4', '8']));
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Meals per day' }));
    await user.click(await screen.findByRole('checkbox', { name: '5' }));
    await user.click(await screen.findByRole('checkbox', { name: '3' }));
    await waitFor(() => expect(lastList(api).searchParams.getAll('mealsPerDay')).toEqual(['3', '5']));
  });

  it('reads legacy single-value URLs as one-item lists and drops unknown items', async () => {
    const api = servePlanTemplatesApi();
    renderWithProviders(<PlanTemplatesPage />, {
      ...nutritionist,
      initialEntries: ['/plan-templates?inUse=yes&weeks=4&meals=0,3&goal=LoseFat,Nope'],
    });

    await screen.findByText('Cut plan');
    expect(lastList(api).searchParams.getAll('usage')).toEqual(['InUse']);
    expect(lastList(api).searchParams.getAll('weekCount')).toEqual(['4']);
    expect(lastList(api).searchParams.getAll('mealsPerDay')).toEqual(['3']);
    expect(lastList(api).searchParams.getAll('goal')).toEqual(['LoseFat']);
  });
});
