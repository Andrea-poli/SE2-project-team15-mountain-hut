// MH-11 FE1 – a guest discovers a meal on the public meals page and books it after logging in.
import { expectAccessible } from './helpers/axe.js';
import { confirm, registerHiker } from './helpers/booking.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';

test('a guest opens the meals page and books a meal after logging in', async ({ page, request }) => {
  const hiker = await registerHiker(request);

  await page.goto('/meals');
  await expect(page.getByRole('heading', { level: 1, name: 'Meals' })).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  const mealLink = page.getByRole('link', { name: /Check availability: Dinner/ }).first();
  await expect(mealLink).toBeVisible();
  await mealLink.click();
  await expect(page).toHaveURL(/\/availability\?date=\d{4}-\d{2}-\d{2}&slotId=\d+/);
  await expect(page.getByRole('heading', { level: 1, name: 'Check availability' })).toBeVisible();
  await page.getByLabel('Number of people', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Available for 2 people');
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  await page.getByRole('link', { name: 'Log in or register to book' }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email', { exact: true }).fill(hiker.email);
  await page.getByLabel('Password', { exact: true }).fill(hiker.password);
  await page.getByRole('main').getByRole('button', { name: 'Log in', exact: true }).click();

  await expect(page).toHaveURL(/\/book\?date=\d{4}-\d{2}-\d{2}&slotId=\d+&partySize=2/);
  await expect(page.getByLabel('Number of people', { exact: true })).toHaveValue('2');
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
  await confirm(page);

  await expect(page).toHaveURL(/\/bookings\/\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Booking confirmed' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Your table is booked. See you at the hut!');
  const confirmation = page.getByRole('main');
  await expect(confirmation).toContainText('Mon 2 Nov');
  await expect(confirmation).toContainText('Dinner – 1st turn, 19:00 – 20:30');
  await expect(confirmation).toContainText('2 people');
  await expect(confirmation).toContainText('2 seats at one table');
  await expect(confirmation).not.toContainText(/\bT\d\b/);
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
});
