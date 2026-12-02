// The navbar in E2E tests: on a phone the menu is collapsed behind "Open menu"; a hiker's entries are inside the
// "Bookings" and "Hikes" dropdowns (AppNavbar), whose links are on the page only once the dropdown is open.

// The hiker's entries and the dropdown that holds each one.
const DROPDOWN_OF = {
  'Book a table': 'Bookings',
  'My bookings': 'Bookings',
  'Register a hike': 'Hikes',
  'My hikes': 'Hikes',
};

/** Opens the navbar menu when it is collapsed (phone): its entries are visible only then. */
export async function openMenu(page) {
  const toggle = page.getByRole('button', { name: 'Open menu' });
  if (await toggle.isVisible()) await toggle.click();
}

/** Opens the menu (phone) and, for a hiker's entry, its dropdown; returns the link `name` in the navbar. */
export async function navLink(page, name) {
  await openMenu(page);
  const navbar = page.getByRole('navigation');
  const dropdown = DROPDOWN_OF[name];
  if (dropdown) await navbar.getByRole('button', { name: dropdown, exact: true }).click();
  return navbar.getByRole('link', { name, exact: true });
}

/** Follows the navbar link `name`, opening the menu (phone) and the dropdown first. */
export async function clickNavLink(page, name) {
  await (await navLink(page, name)).click();
}
