// H1T – home page accessibility, responsive layout and primary navigation.
import { expectAccessible } from './helpers/axe.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';

test('the home page is accessible and has no horizontal scroll', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mountain Hut' })).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
});

test('the hero Check availability link opens the availability page', async ({ page }) => {
  await page.goto('/');
  await page.locator('.mh-home-hero').getByRole('link', { name: 'Check availability' }).click();

  await expect(page).toHaveURL(/\/availability$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Check availability' })).toBeVisible();
});

test('the hero Meals link opens the meals page', async ({ page }) => {
  await page.goto('/');
  await page.locator('.mh-home-hero').getByRole('link', { name: 'Meals', exact: true }).click();

  await expect(page).toHaveURL(/\/meals$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Meals' })).toBeVisible();
});
