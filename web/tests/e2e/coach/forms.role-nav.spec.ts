/**
 * #1341 — Forms is open to both coach roles: the sidebar shows the Forms item
 * and /forms renders for a trainer-only and a nutritionist-only user. The
 * trainer block also creates, finds and deletes a form end to end. The Type filter
 * is in FormsPage.test.tsx.
 */
import { trainerTest, nutritionistTest, expect } from '../fixtures/auth';
import type { Page } from '@playwright/test';

async function expectFormsPage(page: Page) {
  await page.goto('/clients');
  await page.waitForLoadState('networkidle');

  const nav = page.getByRole('navigation');
  await expect(nav.getByText('Forms', { exact: true }).first()).toBeVisible();
  await nav.getByRole('link', { name: 'Forms' }).click();

  await expect(page).toHaveURL(/\/forms$/);
  await expect(page.getByRole('heading', { name: 'Forms', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New form' }).first()).toBeVisible();
}

nutritionistTest.describe('nutritionist forms nav', () => {
  nutritionistTest('sidebar links to /forms and the page renders', async ({ page }) => {
    await expectFormsPage(page);
  });
});

trainerTest.describe('trainer forms', () => {
  trainerTest('sidebar links to /forms and the page renders', async ({ page }) => {
    await expectFormsPage(page);
  });

  trainerTest('create, find and delete a form', async ({ page }) => {
    const name = `E2E onboarding ${Date.now().toString(36)}`;

    await page.goto('/forms');
    await page.getByRole('button', { name: 'New form' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByRole('button', { name: 'Create form' }).click();
    await expect(page).toHaveURL(/\/forms\/[0-9a-f-]{36}$/);

    // Back through the app, not page.goto: every full page load takes seconds on CI.
    await page.getByRole('button', { name: 'Back to forms' }).click();
    await page.getByRole('searchbox', { name: 'Search forms…' }).fill(name);
    // The debounced search lands in the URL, then the list refetches to the one matching row
    // (header row + that row); opening the menu earlier would race the refetch.
    await expect(page).toHaveURL(/[?&]q=/);
    await expect(page.getByRole('row')).toHaveCount(2);
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await page.getByRole('button', { name: `Actions for ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(row).toHaveCount(0);
  });
});
