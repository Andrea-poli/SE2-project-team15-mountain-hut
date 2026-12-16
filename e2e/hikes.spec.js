// MH-20 FT1 – E2E of Register a hike and My hikes (MH-20 FE1/FE2), at desktop and 360 px, with the real server.
// Same contract as client/test/unit/pages/RegisterHikePage.test.jsx (R1–R6) and MyHikesPage.test.jsx (H1–H6).
// Data: every test registers its own hiker, so it never depends on the seed and the desktop and phone runs never
// meet. Hikes use no slots or tables, so no day of the other specs is touched.
// E2E_NOW is Mon 2 Nov 2026, 10:00 (server and browser).
import { expectAccessible } from './helpers/axe.js';
import { registerHiker } from './helpers/booking.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';
import { clickNavLink } from './helpers/navbar.js';

const field = (page, label) => page.getByLabel(label, { exact: true });
const registerButton = (page) => page.getByRole('button', { name: 'Register hike' });
const myHikes = async (page) => (await page.request.get('/api/hikes')).json();

/** Registers a hike through the API for the hiker logged in on `page`. */
async function hikeByApi(page, fields) {
  const data = {
    route: 'Out-and-back walk from the hut',
    departureAt: '2026-11-05T08:00',
    expectedReturnAt: '2026-11-05T12:00',
    ...fields,
  };
  const res = await page.request.post('/api/hikes', { data });
  expect(res.status(), await res.text()).toBe(201);
}

test.describe('Register a hike and My hikes', () => {
  test('a hiker registers a suggested hike over two days and finds it in My hikes', async ({ page }) => {
    await registerHiker(page.request); // logs the page in (same cookies)

    await page.goto('/');
    await clickNavLink(page, 'Register a hike');
    await expect(page).toHaveURL('/hikes/register');
    await expect(page).toHaveTitle('Register a hike – Mountain Hut');
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);

    // A suggested hike fills the texts; the hiker changes the route and enters the times.
    await field(page, 'Suggested hike (optional)').selectOption({ label: 'Alpe Fontana' });
    await expect(field(page, 'Destination')).toHaveValue('Alpe Fontana');
    await expect(field(page, 'Passage points (optional)')).toHaveValue('Belvedere delle Marmotte');
    await field(page, 'Route').fill('From the hut to the shepherds’ huts, back by the upper path');
    await field(page, 'Departure').fill('2026-11-03T08:30');
    await field(page, 'Expected return').fill('2026-11-04T15:00');
    await registerButton(page).click();

    await expect(page).toHaveURL('/my-hikes');
    await expect(page).toHaveTitle('My hikes – Mountain Hut');
    await expect(page.getByRole('status').filter({ hasText: 'Hike registered' })).toHaveText(
      'Hike registered: Alpe Fontana, Tue 3 Nov 2026, 08:30 → Wed 4 Nov 2026, 15:00',
    );
    const upcoming = page.getByRole('region', { name: 'Upcoming' });
    const card = upcoming.getByRole('listitem').filter({ hasText: 'Alpe Fontana' });
    await expect(card).toContainText('Registered');
    await expect(card).toContainText('back by the upper path');
    await expect(card).toContainText('Belvedere delle Marmotte');
    await expect(card).toContainText('Tue 3 Nov 2026, 08:30 → Wed 4 Nov 2026, 15:00');
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);

    // Saved on the server: after a reload the message is gone, the hike is still there.
    await page.reload();
    await expect(page.getByRole('heading', { level: 3, name: 'Alpe Fontana' })).toBeVisible();
    await expect(page.getByText(/Hike registered/)).toHaveCount(0);
    const [saved] = await myHikes(page);
    expect(saved).toMatchObject({
      destination: 'Alpe Fontana',
      passagePoints: 'Belvedere delle Marmotte',
      departureAt: '2026-11-03T08:30',
      expectedReturnAt: '2026-11-04T15:00',
      state: 'planned',
      cancelled: false,
    });
  });

  test('wrong or missing fields are shown on the form and nothing is registered', async ({ page }) => {
    await registerHiker(page.request);
    await page.goto('/hikes/register');

    await registerButton(page).click();
    await expect(page.getByText('Destination is required')).toBeVisible();
    await expect(page.getByText('Route is required')).toBeVisible();
    await expect(field(page, 'Destination')).toBeFocused();
    await expectAccessible(page);

    await field(page, 'Destination').fill('Lago Bianco');
    await field(page, 'Route').fill('Down to the lake and back');
    await field(page, 'Departure').fill('2026-11-02T10:00'); // this very minute: not before the hike (PO #62)
    await field(page, 'Expected return').fill('2026-11-02T08:00');
    await registerButton(page).click();
    await expect(page.getByText('Departure must be in the future', { exact: true })).toBeVisible();
    await expect(page.getByText('Expected return must be after departure')).toBeVisible();
    await expect(page).toHaveURL('/hikes/register');
    expect(await myHikes(page)).toEqual([]);
  });

  test('a hike overlapping another of the hiker\'s hikes is refused under Departure (PO #62)', async ({ page }) => {
    await registerHiker(page.request);
    await hikeByApi(page, { destination: 'Lago Bianco' }); // Thu 5 Nov 2026, 08:00 – 12:00
    await page.goto('/hikes/register');

    await field(page, 'Destination').fill("Punta dell'Aquila");
    await field(page, 'Route').fill('Climb from the hut to the summit');
    await field(page, 'Departure').fill('2026-11-05T10:00');
    await field(page, 'Expected return').fill('2026-11-05T16:00');
    await registerButton(page).click();

    await expect(page.getByText('This hike overlaps another of your hikes')).toBeVisible();
    await expect(field(page, 'Departure')).toBeFocused();
    await expect(page).toHaveURL('/hikes/register');
    await expectAccessible(page);
    expect((await myHikes(page)).map((h) => h.destination)).toEqual(['Lago Bianco']);

    // Leaving when the other is back: no overlap.
    await field(page, 'Departure').fill('2026-11-05T12:00');
    await registerButton(page).click();
    await expect(page).toHaveURL('/my-hikes');
    await expect(page.getByRole('region', { name: 'Upcoming' }).getByRole('listitem')).toHaveCount(2);
  });

  test('My hikes shows only the hiker\'s own hikes; a new hiker is offered to register one', async ({ page }) => {
    await registerHiker(page.request);
    await hikeByApi(page, { destination: 'Punta dell\'Aquila' });
    await registerHiker(page.request); // another hiker logs in on the same page

    await page.goto('/');
    await clickNavLink(page, 'My hikes');
    await expect(page).toHaveURL('/my-hikes');
    await expect(page.getByText('You have no hikes yet')).toBeVisible();
    await expect(page.getByText('Punta dell\'Aquila')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
    const link = page.getByRole('main').getByRole('link', { name: 'Register a hike' });
    await expect(link).toHaveAttribute('href', '/hikes/register');
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);
  });
});

// MH-23 FT1 – each project uses its own hiker and the real list after registration.
test('a hiker corrects a member and registers a party with one companion still unknown', async ({ page }) => {
  await registerHiker(page.request);
  await page.goto('/hikes/register');
  await field(page, 'Suggested hike (optional)').selectOption({ label: 'Lago Bianco' });
  await field(page, 'Departure').fill('2026-11-03T08:30');
  await field(page, 'Expected return').fill('2026-11-03T12:00');
  await field(page, 'Number of people, you included').fill('4');
  const add = page.getByRole('button', { name: 'Add member' });
  await add.click();
  await field(page, 'Member 1 First name').fill('Anna');
  await field(page, 'Member 1 Last name').fill('Rossi');
  await field(page, 'Member 1 Mobile (optional)').fill('3401234567');
  await add.click();
  await field(page, 'Member 2 First name').fill('Luca');
  await registerButton(page).click();

  const last = field(page, 'Member 2 Last name');
  await expect(last).toBeFocused();
  await expect(page.getByText('Last name is required')).toBeVisible();
  expect(await myHikes(page)).toEqual([]);
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  await last.fill('Verdi');
  await registerButton(page).click();
  await expect(page).toHaveURL('/my-hikes');
  await page.reload();
  const members = page.getByRole('list', { name: 'Party members, Lago Bianco' });
  await expect(members.getByRole('listitem')).toHaveText([/Anna Rossi.*340 123 4567/, 'Luca Verdi']);
  await expect(page.getByText('4 people · 2 of 3 members known')).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
  expect(await myHikes(page)).toMatchObject([{
    partySize: 4,
    partyMembers: [
      { firstName: 'Anna', lastName: 'Rossi', phone: '+393401234567' },
      { firstName: 'Luca', lastName: 'Verdi', phone: null },
    ],
  }]);
});
