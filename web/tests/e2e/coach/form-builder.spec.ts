/**
 * #1342 — the form builder against the real backend: build an onboarding form, drag-reorder
 * questions, save, reload and see it persisted, then drag one in from the palette. Further cases cover
 * sections and a check-in form, which has no "default for new clients" switch.
 * Editing details, duplicate/delete and the leave prompt are in FormBuilderPage.test.tsx.
 * Waits are on UI state only (status text, counts, values), never fixed timeouts. Each full page
 * load takes seconds on CI, so forms are cleaned up through the API.
 */
import { trainerTest, expect } from '../fixtures/auth';
import { request as apiRequest, type Locator, type Page } from '@playwright/test';

trainerTest.use({ viewport: { width: 1440, height: 1100 } });

/** Creates a form through the New form dialog, lands in its builder and returns the form's id. */
async function createForm(page: Page, name: string, typeLabel: 'Form' | 'Check-in'): Promise<string> {
  await page.goto('/forms');
  await page.getByRole('button', { name: 'New form' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('radio', { name: new RegExp(`^${typeLabel}\\b`) }).click();
  await dialog.getByRole('button', { name: 'Create form' }).click();
  await expect(page).toHaveURL(/\/forms\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel('Form name')).toHaveValue(name);
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  return new URL(page.url()).pathname.split('/').pop() ?? '';
}

/** Removes a test's form through the API; deleting in the UI is covered by forms.role-nav.spec.ts. */
async function deleteForm(baseURL: string | undefined, formId: string) {
  const api = await apiRequest.newContext({ baseURL });
  try {
    const login = await api.post('/auth/login', {
      data: { email: 'qa.trainer@formup.test', password: process.env['QA_SEED_PASSWORD'] },
    });
    expect(login.ok(), `POST /auth/login returned ${login.status()}`).toBe(true);
    const { accessToken } = (await login.json()) as { accessToken: string };
    const response = await api.delete(`/trainer/questionnaires/${formId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.ok(), `DELETE form returned ${response.status()}`).toBe(true);
  } finally {
    await api.dispose();
  }
}

/** Presses on the centre of `from`, moves in small steps (dnd-kit's pointer sensor needs them) and releases over `to`. */
async function dragTo(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  const start = await from.boundingBox();
  const end = await to.boundingBox();
  if (!start || !end) {
    throw new Error('drag source or target is not on screen');
  }
  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 8, startY + (end.y < start.y ? -8 : 8), { steps: 4 });
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 20 });
  await page.mouse.up();
}

async function expectTitles(page: Page, titles: string[]) {
  await expect(page.getByTestId('question-card')).toHaveCount(titles.length);
  for (const [index, title] of titles.entries()) {
    await expect(page.getByLabel(`Question ${index + 1} title`)).toHaveValue(title);
  }
}

trainerTest.describe('form builder', () => {
  trainerTest('builds, reorders and saves an onboarding form', async ({ page, baseURL }) => {
    const name = `E2E builder ${Date.now().toString(36)}`;
    const formId = await createForm(page, name, 'Form');

    try {
      await page.getByRole('button', { name: 'Add Multiple choice' }).click();
      await page.getByLabel('Question 1 title').fill('Primary goals');
      await page.getByLabel('Choice 1', { exact: true }).fill('Weight loss');
      await page.getByRole('button', { name: 'Add Number' }).click();
      await page.getByLabel('Question 2 title').fill('Training days');
      await page.getByLabel('Max', { exact: true }).fill('7');
      await page.getByRole('button', { name: 'Add Text' }).click();
      await page.getByLabel('Question 3 title').fill('Injuries');

      // Reorder: select the last card so the layout is stable, then drag its handle onto the first card.
      await page.getByLabel('Question 3 title').click();
      await dragTo(page, page.getByRole('button', { name: 'Reorder question 3' }), page.getByTestId('question-card').first());
      await expectTitles(page, ['Injuries', 'Primary goals', 'Training days']);

      // Save and reload: order and contents persist.
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('save-status')).toHaveText('Saved');
      await page.reload();
      await expect(page.getByLabel('Form name')).toHaveValue(name);
      await expectTitles(page, ['Injuries', 'Primary goals', 'Training days']);
      await page.getByLabel('Question 2 title').click();
      await expect(page.getByLabel('Choice 1', { exact: true })).toHaveValue('Weight loss');
      await page.getByLabel('Question 3 title').click();
      await expect(page.getByLabel('Max', { exact: true })).toHaveValue('7');

      // Drag a palette tile into the form: it lands above the card it is dropped on.
      // Not straight after the reorder: dnd-kit still holds the old card positions for a moment and picks the wrong card.
      await dragTo(page, page.getByRole('button', { name: 'Add Star rating' }), page.getByTestId('question-card').first());
      await expect(page.getByTestId('question-card')).toHaveCount(4);
      await expect(page.getByTestId('question-card').first()).toHaveAttribute('data-kind', 'star_rating');
    } finally {
      await deleteForm(baseURL, formId);
    }
  });

  trainerTest('a section with a description sits between questions and survives a reload', async ({ page, baseURL }) => {
    const name = `E2E section builder ${Date.now().toString(36)}`;
    const formId = await createForm(page, name, 'Form');

    try {
      await page.getByRole('button', { name: 'Add Text' }).click();
      await page.getByLabel('Question 1 title').fill('Injuries');
      await page.getByRole('button', { name: 'Add Section' }).click();
      await page.getByLabel('Section 1 title').fill('Lifestyle');
      await page.getByLabel('Section 1 description').fill('Sleep and daily routine');
      await page.getByRole('button', { name: 'Add Text' }).click();
      // The question after the section is number 2: sections take no number.
      await page.getByLabel('Question 2 title').fill('Sleep hours');
      await expect(page.getByTestId('question-count')).toHaveText('2 questions');

      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('save-status')).toHaveText('Saved');
      await page.reload();

      await expect(page.getByLabel('Form name')).toHaveValue(name);
      await expect(page.getByTestId('form-canvas').locator('[data-key]')).toHaveCount(3);
      await expect(page.getByTestId('form-canvas').locator('[data-key]').nth(1)).toHaveAttribute('data-kind', 'section');
      await expect(page.getByLabel('Section 1 title')).toHaveValue('Lifestyle');
      await expect(page.getByLabel('Section 1 description')).toHaveValue('Sleep and daily routine');
      await expectTitles(page, ['Injuries', 'Sleep hours']);
      await expect(page.getByTestId('question-count')).toHaveText('2 questions');
    } finally {
      await deleteForm(baseURL, formId);
    }
  });

  trainerTest('check-in form has no default switch and saves', async ({ page, baseURL }) => {
    const name = `E2E check-in builder ${Date.now().toString(36)}`;
    const formId = await createForm(page, name, 'Check-in');

    try {
      // The check-in board lists the rating types first.
      await expect(page.getByTestId('palette-tile').first()).toHaveAttribute('data-kind', 'smiley_rating');
      // A new check-in form has no enabled rule yet, so the line offers to set one up in Automations.
      const scheduleLine = page.getByTestId('check-in-schedule-line');
      await expect(scheduleLine).toContainText('Not sent yet');
      await expect(scheduleLine.getByRole('link', { name: 'Set up in Automations' })).toHaveAttribute(
        'href',
        '/automations',
      );
      await expect(page.getByText(/Sunday|Sonntag|neděl/i)).toHaveCount(0);

      await page.getByRole('tab', { name: 'Info' }).click();
      const info = page.getByTestId('form-info');
      await expect(info).toBeVisible();
      await expect(info.getByLabel('Default for new clients')).toHaveCount(0);
      await page.getByRole('tab', { name: 'Library' }).click();
      await expect(info).toBeHidden();

      await page.getByRole('button', { name: 'Add Smiley rating' }).click();
      await page.getByLabel('Question 1 title').fill('Energy this week');
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('save-status')).toHaveText('Saved');

      await page.reload();
      await expectTitles(page, ['Energy this week']);
      await expect(page.getByTestId('question-card').first()).toHaveAttribute('data-kind', 'smiley_rating');
      await expect(page.getByLabel('Lowest face label')).toHaveValue('Very low');
    } finally {
      await deleteForm(baseURL, formId);
    }
  });
});
