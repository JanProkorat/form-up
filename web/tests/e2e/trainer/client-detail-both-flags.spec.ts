/**
 * Client detail for a link that grants BOTH capability flags, viewed by a trainer-only coach
 * (qa.trainer -> "QA Split"). The link flags say nutrition and training, but the coach holds only
 * the Trainer role, so the effective flags are training-only and every nutrition surface must stay
 * hidden. A bypass of the server-side discipline gate would turn the layout into the both-roles one.
 * Run against a freshly reset harness (docs/testing/e2e-fixtures.md, "QA Split").
 */
import type { Page } from '@playwright/test';
import { trainerTest as test, expect } from '../fixtures/auth';

async function openSplitDetail(page: Page): Promise<void> {
  await page.goto('/clients');
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'QA Split', exact: true }) });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await row.getByRole('link', { name: 'QA Split', exact: true }).click();
  await expect(page.getByRole('heading', { name: /QA Split/ })).toBeVisible({ timeout: 15_000 });
}

test.describe('client detail — both link flags, trainer-only coach', () => {
  test('shows training surfaces and hides every nutrition surface', async ({ page }) => {
    await openSplitDetail(page);

    // Presence: the page loaded with the training layout (also the proof for the absences below).
    await expect(page.getByRole('tab', { name: 'Overview' })).toBeEnabled();
    await expect(page.getByText('Training compliance', { exact: true })).toBeVisible();
    await expect(page.getByText('PRs this month', { exact: true })).toBeVisible();
    const facts = page.getByTestId('client-header-facts');
    await expect(facts.getByText('Training plan', { exact: true })).toBeVisible();
    const workout = page.getByRole('region', { name: 'Latest workout' });
    await expect(workout).toBeVisible();
    await expect(workout.getByText('QA Split Training Plan', { exact: true })).toBeVisible();

    // Absence: no Nutrition tab, no nutrition stats or cards, no nutrition facts or profile rows.
    await expect(page.getByRole('tab', { name: 'Nutrition' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Workouts' })).toHaveCount(0);
    await expect(facts.getByText('Meal plan', { exact: true })).toHaveCount(0);
    for (const label of ['Meal compliance', 'Weight change']) {
      await expect(page.getByText(label, { exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole('region', { name: 'Current meal plan' })).toHaveCount(0);
    for (const label of ['Allergies', 'Diet style', 'Daily target']) {
      await expect(page.getByText(label, { exact: true })).toHaveCount(0);
    }
    await expect(page.getByText('Training days', { exact: true })).toBeVisible();

    // Recent activity: wait for the card to settle (it holds the training-plan item), then no nutrition items in it.
    const activity = page.getByRole('heading', { name: 'Recent activity', exact: true }).locator('xpath=../..');
    await expect(activity.getByText('Training plan published', { exact: true })).toBeVisible();
    await expect(activity.getByText('Meals logged', { exact: true })).toHaveCount(0);
    await expect(activity.getByText('Meal plan published', { exact: true })).toHaveCount(0);
  });

  test('a Nutrition deep link lands back on Overview', async ({ page }) => {
    await openSplitDetail(page);
    const detailUrl = page.url();

    await page.goto(`${detailUrl}/nutrition`);

    await expect(page).toHaveURL(detailUrl);
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Training compliance', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Nutrition' })).toHaveCount(0);
    await expect(page.getByText('Current meal plan', { exact: true })).toHaveCount(0);
  });
});
