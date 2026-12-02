// MH-21 FT1 – E2E of the staff "Active hikes" page (MH-21 FE1), at desktop and 360 px, with the real server.
// Same contract as client/test/unit/pages/ActiveHikesPage.test.jsx (R, A1–A7, F, N).
// Data: the demo seed (U3) on E2E_NOW, Mon 2 Nov 2026, 10:00. Out on a hike: Luca Verdi (back at 09:00, overdue),
// Hannah Hiker (back at 14:00), Anna Bianchi (back Tue 3 Nov, 17:00), and Giulia Neri and Paolo Russo, whose safe
// arrival e2e/completeHike.spec.js confirms during the run: so the list on screen is compared with the API's in the
// same moment, and only Luca, Hannah and Anna are checked by name. Nothing here changes the data.
import { expectAccessible } from './helpers/axe.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';

const ADDRESS = '/staff/hikes';

/** Waits for the CSS transitions to end (e.g. the colours of a button), as in menus.spec.js. */
const animationsDone = (page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));

/** Opens the navbar menu when it is collapsed (phone): its links are on the page only then. */
async function openMenu(page) {
  const toggle = page.getByRole('button', { name: 'Open menu' });
  if (await toggle.isVisible()) await toggle.click();
}

/** Follows the navbar link `name`, opening the menu first on a phone. */
async function clickNavLink(page, name) {
  await openMenu(page);
  await page.getByRole('navigation').getByRole('link', { name }).click();
}

async function logIn(page, email, password) {
  const res = await page.request.post('/api/auth/login', { data: { email, password } });
  expect(res.ok(), await res.text()).toBe(true);
}

/** The card of a hiker, by the name in its heading. */
const cardOf = (page, name) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });

/** The details of a card as { label: value }, from its terms and definitions. */
async function detailsOf(card) {
  const terms = (await card.getByRole('term').allTextContents()).map((text) => text.trim());
  const values = (await card.getByRole('definition').allTextContents()).map((text) => text.trim());
  expect(values).toHaveLength(terms.length);
  return Object.fromEntries(terms.map((term, i) => [term, values[i]]));
}

const shownNames = async (page) =>
  (await page.getByRole('heading', { level: 2 }).allTextContents()).map((text) => text.trim());

test.describe('Active hikes (staff)', () => {
  test('an employee sees who is out, earliest return first, with their contacts; Refresh reads it again', async ({
    page,
  }) => {
    await logIn(page, 'employee@example.com', 'employeepass');
    await page.goto('/');
    await clickNavLink(page, 'Active hikes');

    await expect(page).toHaveURL(ADDRESS);
    await expect(page.getByRole('heading', { level: 1, name: 'Active hikes' })).toBeVisible();
    await expect(page).toHaveTitle('Active hikes – Mountain Hut');
    await expect(cardOf(page, 'Luca Verdi')).toBeVisible();

    // The same hikes and order as the server (A2), the seeded ones among them.
    const fromApi = await (await page.request.get('/api/staff/hikes/active')).json();
    const expected = fromApi.map(({ hiker }) => `${hiker.firstName} ${hiker.lastName}`);
    expect(await shownNames(page)).toEqual(expected);
    expect(expected.filter((name) => ['Luca Verdi', 'Hannah Hiker', 'Anna Bianchi'].includes(name))).toEqual([
      'Luca Verdi',
      'Hannah Hiker',
      'Anna Bianchi',
    ]);
    await expect(page.getByText(/Hikers on a hike now, earliest expected return first/)).toContainText(
      `· ${expected.length} hikes`,
    );

    // A3–A5: Luca is back late (09:00) and is shown like the others; what he did not give is said in words.
    const luca = cardOf(page, 'Luca Verdi');
    await expect(luca).toContainText(/Expected return\s*Mon 2 Nov, 09:00/);
    expect(await detailsOf(luca)).toMatchObject({
      Destination: 'Monviso summit',
      Route: 'normal route from Rifugio Quintino Sella',
      'Passage points': 'Rifugio Quintino Sella, Passo delle Sagnette',
      Departure: 'Mon 2 Nov, 04:00',
      'Emergency contact': 'No emergency contact',
      Email: 'luca.verdi@example.com',
      Notes: 'No notes',
    });
    await expect(luca).not.toContainText(/overdue|late/i);
    const hannah = await detailsOf(cardOf(page, 'Hannah Hiker'));
    expect(hannah).toMatchObject({ Destination: 'Rifugio Quintino Sella', Notes: 'Registered mountain guide' });
    expect(hannah['Emergency contact']).toMatch(/^Paul Hiker/);
    await expect(cardOf(page, 'Anna Bianchi')).toContainText(/Expected return\s*Tue 3 Nov, 17:00/);
    // Planned, cancelled and completed hikes are not listed: Hannah has one card, Marco none.
    await expect(cardOf(page, 'Hannah Hiker')).toHaveCount(1);
    await expect(cardOf(page, 'Marco Rossi')).toHaveCount(0);

    // F: Refresh reads the list again, keeps it on screen and gives the focus back.
    await expect(page.getByText('Updated at 10:00')).toBeVisible();
    const refresh = page.getByRole('button', { name: 'Refresh' });
    await refresh.click();
    await expect(refresh).toBeEnabled();
    await expect(refresh).toBeFocused();
    await expect(cardOf(page, 'Luca Verdi')).toBeVisible();

    // The pointer is still on the button, which was disabled: Chromium applies its hover colours a moment later,
    // with a transition, and axe could measure them halfway. Move the pointer away, then let the colours settle.
    await page.mouse.move(0, 0);
    await animationsDone(page);
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);
  });

  test('the warden sees it too; a hiker gets "Page not available" and a guest is sent to log in', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(ADDRESS)}`);

    await logIn(page, 'hiker@example.com', 'hikerpass');
    await page.goto('/');
    await openMenu(page);
    await expect(page.getByRole('navigation').getByRole('link', { name: 'My hikes' })).toBeVisible();
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Active hikes' })).toHaveCount(0);
    await page.goto(ADDRESS);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not available' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Luca Verdi' })).toHaveCount(0);

    await logIn(page, 'warden@example.com', 'wardenpass');
    await page.goto('/');
    await clickNavLink(page, 'Active hikes');
    await expect(cardOf(page, 'Luca Verdi')).toBeVisible();
    await expect(cardOf(page, 'Anna Bianchi')).toBeVisible();
    await expectAccessible(page);
  });
});
