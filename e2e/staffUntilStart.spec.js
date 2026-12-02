// MH-07 on the public pages (API 0.3.4), at desktop and 360 px: staff can reserve until a meal starts, hikers up
// to 2 hours before (MH-01). As an employee, a meal starting within 2 hours has "Check availability" on Meals →
// "Available" → "New reservation" opens prefilled → the reservation is made. As a hiker the same meal shows the
// lock on Meals and is not available.
//
// Data: the demo seed on E2E_NOW (Mon 2 Nov 2026, 10:00), employee@example.com / employeepass,
// hiker@example.com / hikerpass. The seed has no meal within 2 hours of 10:00 (today's lunch at 12:00 is exactly
// 2 hours away, still bookable for hikers too), so the test creates one through POST /api/slots, as
// staffReservation.spec.js E4 does: one per project (same database), before 11:00 (E4 uses 11:00–12:00).
import { animationsDone } from './helpers/animations.js';
import { expectAccessible } from './helpers/axe.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';
import { createSlot, logInByApi, slotOptionText } from './helpers/slots.js';

const TODAY = '2026-11-02';
const TODAY_NAME = 'Mon 2 Nov';
const SOON_SLOT_BY_PROJECT = {
  desktop: { startTime: '10:20', endTime: '10:40', label: 'Early snack' },
  phone: { startTime: '10:40', endTime: '11:00', label: 'Late snack' },
};
const LOCK_LINE = 'Bookings close 2 hours before the meal';

const mealCard = (page, slot) =>
  page
    .getByRole('region', { name: TODAY_NAME })
    .locator('.mh-meal-card')
    .filter({ hasText: slot.label });
const checkLink = (page, slot) =>
  page.getByRole('link', { name: `Check availability: ${slot.label}, ${TODAY_NAME}`, exact: true });

test('staff reserve a meal starting within 2 hours from Meals; a hiker finds it closed', async ({ page }) => {
  await logInByApi(page.request, 'employee@example.com', 'employeepass');
  const slot = await createSlot(page.request, {
    date: TODAY,
    ...SOON_SLOT_BY_PROJECT[test.info().project.name],
    tables: [
      { name: 'T1', seats: 4 },
      { name: 'T2', seats: 4 },
    ],
  });
  const option = slotOptionText(slot);

  // Meals: the usual link, no lock.
  await page.goto('/meals');
  await expect(page.getByRole('heading', { level: 1, name: 'Meals' })).toBeVisible();
  await expect(checkLink(page, slot)).toBeVisible();
  await expect(mealCard(page, slot)).not.toContainText(LOCK_LINE);
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  // Check availability: prefilled, the staff rule in the help, "Available" and "New reservation".
  await checkLink(page, slot).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check availability' })).toBeVisible();
  const time = page.getByLabel('Time', { exact: true });
  await expect(time.locator('option:checked')).toHaveText(option);
  await expect(time).toHaveAccessibleDescription(/already started/);
  await page.getByLabel('Number of people', { exact: true }).fill('3');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /Available/ })).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  // New reservation: date, time and party size from the link; the employee only says who it is for.
  await page.getByRole('main').getByRole('link', { name: 'New reservation', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New reservation' })).toBeVisible();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(TODAY);
  await expect(page.getByLabel('Time', { exact: true }).locator('option:checked')).toHaveText(option);
  await expect(page.getByLabel('Number of people', { exact: true })).toHaveValue('3');
  await page.getByRole('radio', { name: 'Quick entry' }).check();
  await page.getByLabel('First name', { exact: true }).fill('Tommaso');
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  await page.getByRole('button', { name: 'Confirm reservation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reservation confirmed' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(option);
  // The mouse leaves "Confirm reservation", which a button of the confirmation may now be under (hover transition).
  await page.mouse.move(0, 0);
  await animationsDone(page);
  await expectAccessible(page);

  // A hiker: the same meal is closed (2-hour rule), on Meals and in the check.
  expect((await page.request.post('/api/auth/logout')).ok()).toBe(true);
  await logInByApi(page.request, 'hiker@example.com', 'hikerpass');
  await page.goto('/meals');
  await expect(mealCard(page, slot)).toContainText(LOCK_LINE);
  await expect(checkLink(page, slot)).toHaveCount(0);
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  const answer = await page.request.get(`/api/public/slots/${slot.id}/availability?partySize=1`);
  expect(await answer.json()).toEqual({ available: false, split: [] });
  await page.goto('/availability');
  await page.getByLabel('Date', { exact: true }).fill(TODAY);
  await expect(page.getByRole('option', { name: `${option} – booking closed`, exact: true })).toBeDisabled();
  await expect(page.getByLabel('Time', { exact: true })).toHaveAccessibleDescription(/less than 2 hours/);
});
