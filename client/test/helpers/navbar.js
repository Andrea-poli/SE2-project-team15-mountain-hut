// The navbar in unit tests: a hiker's entries are inside the "Bookings" and "Hikes" dropdowns (AppNavbar), whose
// links are rendered only once the dropdown is open. Same map as e2e/helpers/navbar.js.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const DROPDOWN_OF = {
  'Book a table': 'Bookings',
  'My bookings': 'Bookings',
  'Register a hike': 'Hikes',
  'My hikes': 'Hikes',
};

/** The navbar link `name`, once the navbar is past the login check; a hiker's entry opens its dropdown first. */
export async function findNavLink(name) {
  const navbar = screen.getByRole('navigation');
  const dropdown = DROPDOWN_OF[name];
  if (dropdown) await userEvent.click(await within(navbar).findByRole('button', { name: dropdown, exact: true }));
  return within(navbar).findByRole('link', { name, exact: true });
}
