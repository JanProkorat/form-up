/**
 * Client detail for a link that grants BOTH capability flags, viewed by a nutritionist-only coach
 * (qa.nutri -> "QA Split"). The link flags say nutrition and training, but the coach holds only the
 * Nutritionist role, so training surfaces must stay hidden and the Nutrition tab is live. A bypass of
 * the server-side discipline gate would turn the layout into the both-roles one. The Nutrition tab
 * test also covers the #1367 seed (past plan, food photo, dislikes, habits, fibre) against the real
 * backend. Run against a freshly reset harness (docs/testing/e2e-fixtures.md, "QA Split").
 */
import type { Page } from '@playwright/test';
import { nutritionistTest as test, expect } from '../fixtures/auth';

async function openSplitDetail(page: Page): Promise<void> {
  await page.goto('/clients');
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'QA Split', exact: true }) });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await row.getByRole('link', { name: 'QA Split', exact: true }).click();
  await expect(page.getByRole('heading', { name: /QA Split/ })).toBeVisible({ timeout: 15_000 });
}

test.describe('client detail — both link flags, nutritionist-only coach', () => {
  test('shows nutrition surfaces and hides every training surface', async ({ page }) => {
    await openSplitDetail(page);

    // Presence: the page loaded with the nutrition layout (also the proof for the absences below).
    await expect(page.getByRole('tab', { name: 'Nutrition' })).toBeEnabled();
    await expect(page.getByText('Meal compliance', { exact: true })).toBeVisible();
    const mealPlan = page.getByRole('region', { name: 'Current meal plan' });
    await expect(mealPlan).toBeVisible();
    await expect(mealPlan.getByText('QA Split Nutrition Plan', { exact: true })).toBeVisible();
    const facts = page.getByTestId('client-header-facts');
    await expect(facts.getByText('Meal plan', { exact: true })).toBeVisible();

    // Absence: no training stats, card or fact.
    for (const label of ['Training compliance', 'PRs this month']) {
      await expect(page.getByText(label, { exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole('region', { name: 'Latest workout' })).toHaveCount(0);
    await expect(facts.getByText('Training plan', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Training days', { exact: true })).toHaveCount(0);

    // Recent activity: nutrition items show up, training items do not.
    const activity = page.getByRole('heading', { name: 'Recent activity', exact: true }).locator('xpath=../..');
    await expect(activity.getByText('Meal plan published', { exact: true }).first()).toBeVisible();
    for (const label of ['Workout done', 'New PR', 'Training plan published']) {
      await expect(activity.getByText(label, { exact: true })).toHaveCount(0);
    }
  });

  test('Nutrition tab renders the past plan, food photo and onboarding profile', async ({ page }) => {
    await openSplitDetail(page);
    await page.getByRole('tab', { name: 'Nutrition' }).click();
    await expect(page).toHaveURL(/\/clients\/[^/]+\/nutrition$/);
    await expect(page.getByRole('tab', { name: 'Nutrition' })).toHaveAttribute('aria-selected', 'true');

    // Current plan is the active one, authored by this coach.
    await expect(page.getByText('Current meal plan', { exact: true })).toBeVisible();

    // Past plans: the seeded Completed plan, one row.
    const past = page.getByRole('region', { name: 'Past plans' });
    await expect(past).toBeVisible();
    await expect(past.getByText('1 plan', { exact: true })).toBeVisible();
    await expect(past.getByText('QA Split Past Nutrition Plan', { exact: true })).toBeVisible();
    await expect(past.getByText('none yet')).toHaveCount(0);

    // Meal photos: the Food photo taken today shows as one tile this week.
    const photos = page.getByRole('region', { name: 'Meal photos and notes' });
    await expect(photos).toBeVisible();
    await expect(photos.getByTestId('meal-photo')).toHaveCount(1);
    await expect(photos.getByText('No meal photos this week.')).toHaveCount(0);

    // Nutrition profile: dislikes and habits chips and the fibre target from the onboarding answers.
    const profile = page.getByRole('region', { name: /nutrition profile/ });
    await expect(profile).toBeVisible();
    const sectionOf = (label: string) =>
      profile.getByRole('heading', { name: label, exact: true }).locator('xpath=..');
    const dislikes = sectionOf('Dislikes');
    await expect(dislikes.getByRole('listitem')).toHaveText(['Mushrooms', 'Olives']);
    const habits = sectionOf('Habits');
    await expect(habits.getByRole('listitem')).toHaveText(['Skips breakfast', 'Late-night snacking']);
    await expect(sectionOf('Targets').getByRole('listitem').filter({ hasText: 'Fib 30 g' })).toHaveCount(1);
  });
});
