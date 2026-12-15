// I1T – E2E of the menu in the New slot form (issue #123, mockup UI-9), at desktop and 360 px.
// The employee creates a slot with its menu (the MH-10 editor in the form); a guest then sees that menu,
// formatted, in the public Meals page (MH-11).
//
// Data: Wed 18 Nov, after the last seeded day (16 Nov) and used by no other spec. The desktop and phone runs
// share the database, so each run creates its own slot: 15:00 desktop, 16:00 phone (no 409 overlap).
import { animationsDone } from './helpers/animations.js';
import { expectAccessible } from './helpers/axe.js';
import { expect, test } from './helpers/clock.js';
import { expectNoHorizontalScroll } from './helpers/layout.js';
import { logInByApi } from './helpers/slots.js';

const DAY = '2026-11-18';
const LABEL = 'Strudel tasting';

test('the employee creates a slot with its menu, and a guest sees the menu in Meals', async ({ page }, testInfo) => {
  const hour = testInfo.project.name === 'phone' ? 16 : 15;
  await logInByApi(page.request, 'employee@example.com', 'employeepass');

  await page.goto(`/staff/slots/new?date=${DAY}`);
  await expect(page.getByRole('heading', { level: 1, name: 'New slot' })).toBeVisible();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(DAY);
  await page.getByLabel('Start time', { exact: true }).fill(`${hour}:00`);
  await page.getByLabel('End time', { exact: true }).fill(`${hour}:45`);
  await page.getByLabel('Label', { exact: true }).fill(LABEL);
  await page.getByLabel('Table name', { exact: true }).first().fill('T1');
  await page.getByLabel('Seats', { exact: true }).first().fill('6');

  // The menu, written in the form's editor: "Apple strudel" selected and made bold with the toolbar.
  const menu = page.getByRole('textbox', { name: 'Menu (optional)' });
  await menu.fill('Apple strudel\n- Vanilla sauce');
  await menu.evaluate((textarea) => {
    textarea.focus();
    textarea.setSelectionRange(0, 'Apple strudel'.length);
  });
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(menu).toHaveValue('**Apple strudel**\n- Vanilla sauce');
  const preview = page.getByRole('region', { name: 'Preview' });
  await expect(preview.locator('strong')).toHaveText('Apple strudel');
  await expect(preview.getByRole('listitem')).toHaveText('Vanilla sauce');

  await page.mouse.move(0, 0); // no hover colour half-way through its transition during the axe check
  await animationsDone(page);
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);

  await page.getByRole('button', { name: 'Create slot', exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/slots(\?|$)/);
  await expect(page.getByRole('status').filter({ hasText: new RegExp(`^Slot created: ${LABEL}`) })).toBeVisible();

  // A guest (no session any more) sees the menu of this slot in the Meals page, formatted.
  await page.context().clearCookies();
  await page.goto('/meals?week=2026-11-16');
  const meal = page
    .getByRole('region', { name: 'Wed 18 Nov' })
    .locator('.mh-meal-card')
    .filter({ hasText: `${hour}:00` });
  await expect(meal).toHaveCount(1);
  await expect(meal.getByRole('heading', { name: LABEL })).toBeVisible();
  await expect(meal.locator('strong')).toHaveText('Apple strudel');
  await expect(meal.getByRole('listitem')).toHaveText('Vanilla sauce');
  await expect(meal).not.toContainText('No menu yet');
  await expectAccessible(page);
  await expectNoHorizontalScroll(page);
});
