// MH-22 FT1 – E2E of completing a hike in My hikes (MH-22 FE1), at desktop and 360 px, with the real server.
// Same contract as client/test/unit/pages/CompleteHike.test.jsx (C1–C11).
// Data: E2E_NOW is Mon 2 Nov 2026, 10:00 (server and browser). Since PO #62 a hike cannot be registered already in
// progress, so the safe arrival uses the hikes in progress of the demo seed (U3), one per project because the
// desktop and phone runs share the database: Giulia Neri (desktop, Lago Superiore 09:00 – 13:00) and Paolo Russo
// (phone, Rifugio Giacoletti 08:00 – 16:00). The other tests register their own hiker and a planned hike.
import { expectAccessible } from './helpers/axe.js';
import { registerHiker } from './helpers/booking.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';

const SAFE_ARRIVAL_BY_PROJECT = {
  desktop: { email: 'giulia.neri@example.com', destination: 'Lago Superiore', times: 'Mon 2 Nov 09:00 – 13:00' },
  phone: { email: 'paolo.russo@example.com', destination: 'Rifugio Giacoletti', times: 'Mon 2 Nov 08:00 – 16:00' },
};

/** Opens the navbar menu when it is collapsed (phone), then follows the link `name`. */
async function clickNavLink(page, name) {
  const toggle = page.getByRole('button', { name: 'Open menu' });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('navigation').getByRole('link', { name }).click();
}

/** The dialog fades in: axe would read its colours halfway (as in cancelBooking.spec.js). */
const animationsDone = (page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));

/** The card of a hike in a section of My hikes ("Upcoming", "In progress", "Completed"), by destination. */
const cardIn = (page, section, destination) =>
  page
    .getByRole('region', { name: section })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3, name: destination }) });

const myHikes = async (page) => (await page.request.get('/api/hikes')).json();

/** Registers a planned hike on Thu 5 Nov for the hiker logged in on `page`; returns the Hike. */
async function plannedHike(page, destination) {
  const res = await page.request.post('/api/hikes', {
    data: {
      destination,
      route: 'Out-and-back walk from the hut',
      departureAt: '2026-11-05T08:00',
      expectedReturnAt: '2026-11-05T12:00',
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
}

test.describe('Complete a hike (My hikes)', () => {
  test('a hiker back from a hike confirms the safe arrival, and it stays confirmed', async ({ page }, testInfo) => {
    const { email, destination, times } = SAFE_ARRIVAL_BY_PROJECT[testInfo.project.name];
    const res = await page.request.post('/api/auth/login', { data: { email, password: 'hikerpass' } });
    expect(res.ok(), await res.text()).toBe(true);

    await page.goto('/');
    await clickNavLink(page, 'My hikes');
    await expect(page).toHaveURL('/my-hikes');
    const card = cardIn(page, 'In progress', destination);
    await expect(card).toContainText(times);

    await card.getByRole('button', { name: "I'm back safely" }).click();
    const dialog = page.getByRole('dialog', { name: 'Confirm your safe arrival?' });
    await expect(dialog).toContainText(destination);
    await expect(dialog).toContainText(times);
    await expect(dialog.getByRole('button', { name: 'Not yet' })).toBeFocused();
    await animationsDone(page);
    await expectAccessible(page);

    await dialog.getByRole('button', { name: "Yes, I'm back" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: `Safe arrival confirmed: ${destination}.` })).toBeFocused();
    const done = cardIn(page, 'Completed', destination);
    await expect(done).toContainText('Completed');
    await expect(done).not.toContainText('Cancelled');
    await expect(done.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'In progress' })).toHaveCount(0);
    const [saved] = await myHikes(page);
    expect(saved).toMatchObject({ destination, state: 'completed', cancelled: false });
    expect(saved.completedAt).not.toBeNull();
    await animationsDone(page);
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);

    // Saved on the server: the same after a reload.
    await page.reload();
    await expect(cardIn(page, 'Completed', destination)).toContainText('Completed');
    await expect(page.getByRole('button', { name: "I'm back safely" })).toHaveCount(0);
  });

  test('a planned hike marked as completed is cancelled; "Keep it" changes nothing', async ({ page }) => {
    await registerHiker(page.request); // logs the page in (same cookies)
    await plannedHike(page, 'Lago Chiaretto');

    await page.goto('/my-hikes');
    const card = cardIn(page, 'Upcoming', 'Lago Chiaretto');
    await expect(card).toContainText('Thu 5 Nov 08:00 – 12:00');
    const button = card.getByRole('button', { name: 'Mark as completed' });

    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Mark this hike as completed?' });
    await expect(dialog).toContainText('This hike has not started yet, so it will be marked as cancelled.');
    await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Keep it' }).click();
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    expect((await myHikes(page))[0]).toMatchObject({ state: 'planned', completedAt: null });

    await button.click();
    await dialog.getByRole('button', { name: 'Yes, mark as completed' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: 'Hike cancelled: Lago Chiaretto.' })).toBeFocused();
    const done = cardIn(page, 'Completed', 'Lago Chiaretto');
    await expect(done).toContainText('Cancelled');
    await expect(done.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Upcoming' })).toHaveCount(0);
    expect((await myHikes(page))[0]).toMatchObject({ state: 'completed', cancelled: true });
    await animationsDone(page);
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);
  });

  test('a hike completed in another tab: no dialog, the page says so and shows it completed', async ({ page }) => {
    await registerHiker(page.request);
    const hike = await plannedHike(page, 'Colle del Viso');
    await page.goto('/my-hikes');
    const button = cardIn(page, 'Upcoming', 'Colle del Viso').getByRole('button', { name: 'Mark as completed' });
    await expect(button).toBeVisible();

    const other = await page.request.post(`/api/hikes/${hike.id}/complete`); // the other tab
    expect(other.status()).toBe(200);
    await button.click();

    await expect(page.getByRole('status').filter({ hasText: 'Colle del Viso is already completed.' })).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(cardIn(page, 'Completed', 'Colle del Viso')).toContainText('Cancelled');
  });

  test('completed in another tab while the dialog is open: the server\'s 409 is shown', async ({ page }) => {
    await registerHiker(page.request);
    const hike = await plannedHike(page, 'Colle del Viso');
    await page.goto('/my-hikes');
    await cardIn(page, 'Upcoming', 'Colle del Viso').getByRole('button', { name: 'Mark as completed' }).click();
    const dialog = page.getByRole('dialog', { name: 'Mark this hike as completed?' });
    await expect(dialog).toBeVisible();

    expect((await page.request.post(`/api/hikes/${hike.id}/complete`)).status()).toBe(200); // the other tab
    await dialog.getByRole('button', { name: 'Yes, mark as completed' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('alert')).toContainText('The hike is already completed');
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(cardIn(page, 'Completed', 'Colle del Viso')).toContainText('Cancelled');
  });
});
