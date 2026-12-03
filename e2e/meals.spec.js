// MH-11 FE1 – read-only checks of the public meals page against the E2E seed.
import { expectAccessible } from './helpers/axe.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';

test('a guest sees seeded meals, past days and goes to a prefilled availability page', async ({ page }) => {
  await page.goto('/meals');
  await expect(page.getByRole('heading', { level: 1, name: 'Meals' })).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  const today = page.getByRole('region', { name: 'Mon 2 Nov' });
  await expect(today.getByText('Today', { exact: true })).toBeVisible();

  const thursday = page.getByRole('region', { name: 'Thu 5 Nov' });
  const fullDinner = thursday.locator('.mh-meal-card').filter({ hasText: 'Dinner – 1st turn' });
  await expect(fullDinner).toContainText('Full: no seats left');
  await expect(fullDinner.getByRole('link')).toHaveCount(0);

  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(page.getByRole('region', { name: 'Mon 26 Oct' })).toBeVisible();
  const pastMeals = page.locator('.mh-meal-card');
  await expect(pastMeals.first()).toBeVisible();
  await expect(page.getByText('Past', { exact: true })).toHaveCount(await pastMeals.count());
  await expect(page.getByRole('link', { name: /Check availability:/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByRole('region', { name: 'Mon 2 Nov' })).toBeVisible();
  await page.getByRole('link', { name: 'Check availability: Dinner – 1st turn, Mon 2 Nov' }).click();

  await expect(page).toHaveURL(/\/availability\?date=2026-11-02&slotId=\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Check availability' })).toBeVisible();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue('2026-11-02');
  const time = page.getByLabel('Time', { exact: true });
  await expect(time).toHaveValue(/^\d+$/);
  await expect(time.locator('option:checked')).toHaveText('Dinner – 1st turn, 19:00 – 20:30');
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
});
