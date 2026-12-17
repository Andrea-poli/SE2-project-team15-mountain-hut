// MH-24 FT1 – E2E of the overdue hikers (MH-24 FE1, FE2 and the backend of #128), at desktop and 360 px, with the
// real server. Same contract as client/test/unit/components/OverdueNotices.test.jsx (P3–P5) and
// client/test/unit/pages/ActiveHikesPage.test.jsx (O1); the warden emails are read in the test mailbox.
// Data: each project registers a hiker of its own, with a hike back at 10:30 on E2E_NOW (Mon 2 Nov 2026, 10:00);
// then the clocks move to 12:30 (PUT /api/test/now on the server, page.clock in the browser) and the hike is 2 hours
// late. Luca Verdi of the demo data (back at 09:00) is then overdue too, 3 hours. After each test the server clock
// goes back to E2E_NOW: for the other specs nobody is overdue (an overdue hike in the demo data would put the popup
// in front of every staff page).
import { animationsDone } from './helpers/animations.js';
import { expectAccessible } from './helpers/axe.js';
import { registerHiker } from './helpers/booking.js';
import { E2E_NOW, expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';

const LATER = '2026-11-02T12:30';
// Phones in the form the server keeps them (E.164, no spaces), so the warden email shows them as written here.
const HIKER_BY_PROJECT = {
  desktop: { firstName: 'Marta', lastName: 'Ferrero', phone: '+393475550177', destination: 'Punta Venezia' },
  phone: { firstName: 'Piero', lastName: 'Gallo', phone: '+393475550178', destination: 'Lago Chiaretto' },
};

/** Moves the server clock (hut time), or back to E2E_NOW with null. */
async function serverClock(request, now) {
  const res = await request.put('/api/test/now', { data: { now } });
  expect(res.status(), await res.text()).toBe(204);
}

const wardenEmails = async (request, name) =>
  (await (await request.get('/api/test/emails?recipient=warden@example.com')).json()).filter((email) =>
    email.subject.includes(name),
  );

const cardOf = (page, name) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });

test.afterEach(async ({ request }) => {
  await serverClock(request, null);
});

test.describe('Overdue hikers (staff)', () => {
  test('a hiker 2 hours late: popup on staff pages, badge in Active hikes, warden emailed; then back safely', async ({
    page,
    playwright,
    baseURL,
  }, testInfo) => {
    const { destination, ...fields } = HIKER_BY_PROJECT[testInfo.project.name];
    const name = `${fields.firstName} ${fields.lastName}`;

    // At 10:00 the hiker registers a hike from 10:15 to 10:30.
    const hikerApi = await playwright.request.newContext({ baseURL });
    await registerHiker(hikerApi, { ...fields, email: `${fields.firstName.toLowerCase()}.overdue@example.com` });
    const created = await hikerApi.post('/api/hikes', {
      data: {
        destination,
        route: 'Out-and-back walk from the hut',
        departureAt: '2026-11-02T10:15',
        expectedReturnAt: '2026-11-02T10:30',
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const hike = await created.json();
    expect(E2E_NOW).toBe('2026-11-02T10:00');

    // 12:30: the hike is 2 hours late; the check of the server has emailed the warden.
    await serverClock(page.request, LATER);
    await page.clock.setFixedTime(LATER);
    const alerts = await wardenEmails(page.request, name);
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts[0].subject).toContain('2 hours late');
    expect(alerts[0].text).toContain(destination);
    expect(alerts[0].text).toContain(fields.phone);

    // The employee opens a staff page: the popup lists the overdue hikers, the most late first.
    const login = await page.request.post('/api/auth/login', {
      data: { email: 'employee@example.com', password: 'employeepass' },
    });
    expect(login.ok(), await login.text()).toBe(true);
    await page.goto('/staff/slots');
    const popup = page.getByRole('alertdialog', { name: '2 hikers overdue' });
    await expect(popup).toBeVisible();
    const items = popup.getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText('Luca Verdi');
    await expect(items.nth(1)).toHaveText(
      `${name} has not confirmed the safe arrival: 2 hours late ` +
        `(expected back Mon 2 Nov 2026, 10:30, ${destination}).The warden has been emailed.`,
    );
    await expect(popup.getByRole('button', { name: 'Open Active hikes' })).toBeFocused();
    await animationsDone(page);
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);

    // Open Active hikes: the overdue hikes first, with their badge.
    await popup.getByRole('button', { name: 'Open Active hikes' }).click();
    await expect(page).toHaveURL('/staff/hikes');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    const card = cardOf(page, name);
    await expect(card.getByText('Overdue 2 h · warden emailed')).toBeVisible();
    await expect(cardOf(page, 'Luca Verdi').getByText(/^Overdue 3 h/)).toBeVisible();
    const names = (await page.getByRole('heading', { level: 2 }).allTextContents()).map((text) => text.trim());
    expect(names.slice(0, 2)).toEqual(['Luca Verdi', name]);
    await animationsDone(page);
    await expectAccessible(page);
    await expectNoHorizontalScroll(page);

    // The hiker confirms the safe arrival: "hiker returned" to the warden, "Hiker back safely" to the staff.
    expect((await hikerApi.post(`/api/hikes/${hike.id}/complete`)).status()).toBe(200);
    const returned = (await wardenEmails(page.request, name)).filter((email) => /returned|back/i.test(email.subject));
    expect(returned).toHaveLength(1);
    expect(returned[0].text).toContain(destination);
    await hikerApi.dispose();

    await page.reload();
    const back = page.getByRole('alertdialog', { name: 'Hiker back safely' });
    await expect(back).toHaveText(
      new RegExp(
        `${name} has confirmed the safe arrival \\(${destination}, expected back Mon 2 Nov 2026, 10:30\\)\\. ` +
          'The alerts have stopped\\.',
      ),
    );
    await expect(back.getByRole('button', { name: 'OK' })).toBeFocused();
    await animationsDone(page);
    await expectAccessible(page);
    await back.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0); // Luca was dismissed with "Open Active hikes"
    await expect(cardOf(page, name)).toHaveCount(0);
    await expect(cardOf(page, 'Luca Verdi')).toBeVisible();
  });
});
