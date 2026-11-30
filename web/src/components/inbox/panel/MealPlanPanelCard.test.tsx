import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ClientPlanItem } from '@/api/generated';
import type { NutritionPlanDetail } from '@/api/plan-types';
import MealPlanPanelCard from '@/components/inbox/panel/MealPlanPanelCard';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const CLIENT_ID = '11111111-1111-1111-1111-1111111111c1';
const PLAN_ID = 'bbbbbbbb-0000-0000-0000-0000000000a1';

const ACTIVE_PLAN: ClientPlanItem = { planId: PLAN_ID, planType: 'Nutrition', name: 'Cutting', status: 'Active' };

const PLAN_DETAIL: Partial<NutritionPlanDetail> = {
  globalSettings: { dailyKcal: 2000, proteinGrams: 150, carbsGrams: 200, fatGrams: 70 },
};

function renderCard(plan: ClientPlanItem | undefined, canView = true) {
  server.use(http.get(apiUrl(`/nutrition/plans/${PLAN_ID}`), () => HttpResponse.json(PLAN_DETAIL)));
  return renderWithProviders(
    <MealPlanPanelCard
      clientPublicId={CLIENT_ID}
      plan={plan}
      canView={canView}
      isPending={false}
      isError={false}
    />,
  );
}

describe('MealPlanPanelCard Open link', () => {
  it('opens the current plan of the client', async () => {
    renderCard(ACTIVE_PLAN);

    const link = await screen.findByRole('link', { name: /open/i });
    expect(link).toHaveAttribute('href', `/clients/${CLIENT_ID}/nutrition/plans/${PLAN_ID}`);
  });

  it.each([
    ['there is no plan', undefined, true],
    ['the coach cannot view nutrition plans', ACTIVE_PLAN, false],
    ['the plan has no id', { ...ACTIVE_PLAN, planId: undefined }, true],
  ])('has no link when %s', (_label, plan, canView) => {
    renderCard(plan, canView);

    // The link is rendered synchronously from props, so its absence needs no wait.
    expect(screen.queryByRole('link', { name: /open/i })).not.toBeInTheDocument();
  });
});
