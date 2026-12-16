// MH-13 FT1 – E2E of the staff slot page and of the staff change of a reservation, at desktop and 360 px
// (playwright.config.js projects), with axe. Same contract as client/test/unit/pages/StaffSlotPage.test.jsx (S1–S7)
// and StaffChangeReservationPage.test.jsx (C1–C7): story MH-13, PO issues #48 and #60, openapi.yaml 0.4.1.
//   E1 "Add new people to a party" (story): the employee opens the slot from the week view, adds one person and an
//      allergy; the slot page shows the new party, the hiker gets the "booking changed" email.
//   E2 The time slot can be changed (PO #60): the reservation moves to another slot of the day; the change page
//      also works opened from its address (a new tab, a saved link).
//
// Data: the demo seed on E2E_NOW (Mon 2 Nov 2026, 10:00), employee@example.com / employeepass; the seed has slots up
// to 16 Nov. Each test creates its own slots on a day of its own, one per project (desktop and phone share the
// database), and a new hiker who books through the API. The days are used by no other spec: 18 Nov is
// newSlotMenu.spec.js, 20 Nov passwordRecovery.spec.js, and copyWeek.spec.js needs 23 Nov – 6 Dec empty.
import { randomUUID } from 'node:crypto';
import { expectAccessible } from './helpers/axe.js';
import { registerHiker } from './helpers/booking.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';
import { createSlot, logInByApi } from './helpers/slots.js';

const TABLES = [
  { name: 'T1', seats: 4 },
  { name: 'T2', seats: 4 },
  { name: 'T3', seats: 6 },
];
const CONFIRMED = 'Your booking at the mountain hut is confirmed';
const CHANGED = 'Your booking at the mountain hut has been changed';
// E1: Tue 17 Nov (desktop) or Thu 19 Nov (phone), in the week of Mon 16 Nov. E2: Sat 21 or Sun 22 Nov.
const E1_DAY = { desktop: ['2026-11-17', 'Tue 17 Nov'], phone: ['2026-11-19', 'Thu 19 Nov'] };
const E2_DAY = { desktop: ['2026-11-21', 'Sat 21 Nov'], phone: ['2026-11-22', 'Sun 22 Nov'] };

const project = () => test.info().project.name;

/** A new hiker (own API context, so the employee stays logged in on the page) with a booking of `partySize`. */
async function hikerWithBooking(playwright, baseURL, slot, partySize) {
  const context = await playwright.request.newContext({ baseURL });
  const hiker = await registerHiker(context, { firstName: 'Paola', lastName: `Neri ${randomUUID().slice(0, 4)}` });
  const res = await context.post('/api/bookings', { data: { slotId: slot.id, partySize } });
  expect(res.status(), await res.text()).toBe(201);
  await context.dispose();
  return { ...hiker, name: `${hiker.firstName} ${hiker.lastName}` };
}

/** Subjects of the emails captured for `recipient` (GET /api/test/emails, E2E server only). */
async function subjects(request, recipient) {
  const res = await request.get(`/api/test/emails?recipient=${encodeURIComponent(recipient)}`);
  expect(res.ok()).toBe(true);
  return (await res.json()).map(({ subject }) => subject);
}

/** Waits until no CSS transition or animation runs (hover colours, dialogs), so axe reads the final colours. */
async function still(page) {
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

async function expectGoodPage(page) {
  await still(page);
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
}

const reservationOf = (page, name) =>
  page.getByRole('region', { name: /^Reservations/ }).getByRole('listitem').filter({ hasText: name }).first();
/** "Change" of a reservation: the link that starts with that word (its full name says whose it is). */
const changeOf = (reservation) => reservation.locator('a', { hasText: /^Change/ });
const tableBox = (page, name) =>
  page.getByRole('region', { name: 'Tables' }).locator('.card').filter({
    has: page.getByRole('heading', { level: 3, name, exact: true }),
  });

test.beforeEach(async ({ page }) => {
  await logInByApi(page.request, 'employee@example.com', 'employeepass');
});

test('E1 adds a person and an allergy to a party, from the week view to the slot page', async ({
  page, playwright, baseURL,
}) => {
  const [date, dayName] = E1_DAY[project()];
  const tea = await createSlot(page.request, {
    date, startTime: '15:00', endTime: '16:00', label: 'Afternoon tea', tables: TABLES,
  });
  const hiker = await hikerWithBooking(playwright, baseURL, tea, 3); // seated at T1 (4): one table first

  // The week view: the open card of the slot leads to its slot page.
  await page.goto('/staff/slots?week=2026-11-16');
  const day = page.getByRole('region').filter({ has: page.getByRole('heading', { name: new RegExp(dayName) }) });
  await day.getByRole('button', { name: /Afternoon tea/ }).click();
  await day.getByText('Slot details', { exact: true }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Afternoon tea · ${dayName} 2026`);
  await expect(page).toHaveTitle('Slot details – Mountain Hut');
  await expect(page.getByRole('main')).toContainText('3 of 14 seats booked');
  await expect(tableBox(page, 'T1')).toContainText(`${hiker.name}3 seats`);
  await expect(tableBox(page, 'T1')).toContainText('3 booked · 1 free');
  const reservation = reservationOf(page, hiker.name);
  await expect(reservation).toContainText('3 people');
  await expect(reservation).toContainText('T1: 3');
  await expect(reservation).toContainText('+39 333 123 4567'); // the saved +393331234567, as people read it
  const change = changeOf(reservation);
  await expect(change).toHaveAccessibleName(`Change reservation of ${hiker.name}`);
  await expectGoodPage(page);

  // The change page: one more person, and an allergy.
  await change.click();
  await expect(page).toHaveURL(new RegExp(`/staff/slots/${tea.id}/bookings/\\d+/change$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Change reservation' })).toBeVisible();
  await expect(page).toHaveTitle('Change reservation – Mountain Hut');
  await expect(page.getByLabel('Time', { exact: true })).toHaveValue(String(tea.id));
  await expect(page.getByRole('region', { name: 'Current tables' })).toContainText('T1: 3');
  const people = page.getByLabel('Number of people', { exact: true });
  await expect(people).toHaveValue('3');
  await people.fill('4');
  await expect(page.getByText('was 3 · 1 added')).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Allergies' }).check();
  await page.getByLabel('Description for requirement 1', { exact: true }).fill('1 nut allergy');
  await expectGoodPage(page);
  await page.getByRole('button', { name: 'Save changes' }).click();

  // Back on the slot page, which shows the new party.
  await expect(page).toHaveURL(new RegExp(`/staff/slots/${tea.id}\\?week=${date}$`));
  await expect(page.getByText(`${hiker.name} was emailed about the reservation change. Tables: T1: 4.`)).toBeVisible();
  await expect(page.getByRole('main')).toContainText('4 of 14 seats booked');
  const changed = reservationOf(page, hiker.name);
  await expect(changed).toContainText('4 people');
  await expect(changed).toContainText('T1: 4');
  await expect(changed).toContainText('Allergies');
  await expect(changed).toContainText('1 nut allergy');
  await expect(tableBox(page, 'T1')).toContainText('4 booked · 0 free');
  await expect(tableBox(page, 'T1')).toContainText('Full');
  await expectGoodPage(page);
  // The confirmation of the booking, then one email for the change (PO #60).
  expect(await subjects(page.request, hiker.email)).toEqual([CONFIRMED, CHANGED]);
});

test('E2 moves a reservation to another slot of the day', async ({ page, playwright, baseURL }) => {
  const [date, dayName] = E2_DAY[project()];
  const tea = await createSlot(page.request, {
    date, startTime: '15:00', endTime: '16:00', label: 'Afternoon tea', tables: TABLES,
  });
  const aperitif = await createSlot(page.request, {
    date, startTime: '17:00', endTime: '18:00', label: 'Aperitif', tables: [{ name: 'Bar', seats: 6 }],
  });
  const hiker = await hikerWithBooking(playwright, baseURL, tea, 2);

  // The change page opened from its address, as in a new tab: it reads the reservation itself.
  await page.goto(`/staff/slots/${tea.id}?week=${date}`);
  const changeUrl = await changeOf(reservationOf(page, hiker.name)).getAttribute('href');
  await page.goto(changeUrl);
  await expect(page.getByLabel('Number of people', { exact: true })).toHaveValue('2');
  await page.getByLabel('Time', { exact: true }).selectOption({ label: 'Aperitif, 17:00 – 18:00' });
  await expectGoodPage(page);
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page).toHaveURL(new RegExp(`/staff/slots/${aperitif.id}\\?week=${date}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Aperitif · ${dayName} 2026`);
  await expect(page.getByText(`Moved from ${dayName} 2026, Afternoon tea to ${dayName} 2026, Aperitif. `
    + `${hiker.name} was emailed about the reservation change. Tables: Bar: 2.`)).toBeVisible();
  await expect(reservationOf(page, hiker.name)).toContainText('Bar: 2');
  await expectGoodPage(page);

  await page.goto(`/staff/slots/${tea.id}?week=${date}`);
  await expect(page.getByText('No reservations for this slot.')).toBeVisible();
  // The confirmation of the booking, then one email for the change (PO #60).
  expect(await subjects(page.request, hiker.email)).toEqual([CONFIRMED, CHANGED]);
});
