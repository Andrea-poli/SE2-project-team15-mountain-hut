// MH-21 FT1 – unit tests of the "Active hikes" page of the staff (MH-21 FE1), written from the story, the contract
// (GET /api/staff/hikes/active → ActiveHike[], openapi.yaml) and the page of PR #109.
// Behaviour only: roles, labels, visible text and focus, never markup or classes.
//
//  R   routes.staffActiveHikes ('/staff/hikes') for employee and warden: a guest goes to the login, a hiker gets
//      "Page not available"; neither reads the list. Title "Active hikes – Mountain Hut".
//  A1  <h1> "Active hikes"; "Loading…" while the list is read the first time; if that fails, the server message
//      (alert) and no list.
//  A2  One list item per hike, in the order the server sends (earliest expected return first): the page does not
//      sort. The line under the heading counts them: "· 3 hikes", "· 1 hike".
//  A3  Each item: an <h2> with the hiker's name; "Expected return" with day and time ("Mon 2 Nov 2026, 09:00", hut time,
//      as sent); "Hike": destination, route, passage points, departure; "Contacts": phone, emergency contact,
//      email, notes.
//  A4  A missing (null) value is said in words: "No passage points", "No phone", "No emergency contact",
//      "No notes"; never "null".
//  A5  A hike past its expected return is listed like the others, with no extra mark (late hikers are MH-24).
//  A6  No active hikes: "No hikers are on a hike now." and no list items.
//  A7  The only button is "Refresh": staff cannot complete a hike for the hiker.
//  F   "Refresh" reads the list again without reloading the page: "Updated at HH:MM" (the computer's clock) of the
//      list on screen; while reading, "Refreshing…" (disabled) and the old list stays; then the new list, a new
//      time and the focus back on "Refresh". A failed refresh keeps the list and the time, with the error above.
//      After a failed first read, "Refresh" tries again.
//  N   Navbar: "Active hikes" → /staff/hikes for employee and warden only (the full order: PageLayout.test.jsx).
// MH-24 FT1 (FE2, mockup UI-8; `overdue` of ActiveHike in openapi.yaml 0.4.1):
//  O1  An overdue hike has a badge next to the name, in words: "Overdue 3 h", and "Overdue 3 h · warden emailed"
//      once the warden was emailed at its current level; a hike not overdue (overdue null) has none. The page
//      keeps the server's order (overdue first).
//  O2  After every read of the staff popup but the first (once a minute, components/OverdueNotices.test.jsx) the
//      list is read again, silently: no "Refreshing…", the focus stays, the list stays until the new one arrives
//      and when the read fails (with the error above it). Not after leaving the page.
// The real server and the demo data are checked end to end in e2e/activeHikes.spec.js.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as staffApi from '../../../src/api/staff.js';
import RequireRole from '../../../src/auth/RequireRole.jsx';
import PageLayout from '../../../src/components/PageLayout.jsx';
import ActiveHikesPage from '../../../src/pages/staff/ActiveHikesPage.jsx';
import { pageRoles, routes } from '../../../src/routes.js';
import { renderPage } from '../../helpers/renderPage.jsx';
import { employee, hiker, warden } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/staff.js', () => ({
  searchHikers: vi.fn(),
  createStaffBooking: vi.fn(),
  listActiveHikes: vi.fn(),
  listOverdueHikes: vi.fn(), // MH-24: read by the layout's popup for staff (none overdue here)
}));

const ADDRESS = '/staff/hikes';
// "Now" on the computer of the hut: Mon 2 Nov 2026, 10:07.
const NOW = new Date(2026, 10, 2, 10, 7);

// ActiveHike as the server sends it (openapi.yaml): the Hike, always in progress, plus the hiker.
function activeHike(id, fields, hikerFields) {
  return {
    id,
    destination: 'Rifugio Quintino Sella',
    route: 'via the Chiaretto lake',
    passagePoints: 'Lago Chiaretto, Colle del Viso',
    departureAt: '2026-11-02T08:00',
    expectedReturnAt: '2026-11-02T14:00',
    partySize: null,
    partyMembers: [],
    state: 'inProgress',
    cancelled: false,
    completedAt: null,
    createdAt: '2026-11-01T18:05:12.000Z',
    ...fields,
    hiker: {
      id: 100 + id,
      firstName: 'Hannah',
      lastName: 'Hiker',
      email: 'hiker@example.com',
      phone: '+39 347 555 0101',
      notes: 'Vegetarian',
      emergencyContact: 'Paul Hiker, +44 20 7946 0958',
      ...hikerFields,
    },
  };
}
// Back 1 h ago (late at 10:00), with every detail.
const LUCA = activeHike(
  11,
  {
    destination: 'Monviso summit',
    route: 'normal route from Rifugio Quintino Sella',
    passagePoints: 'Rifugio Quintino Sella, Passo delle Sagnette',
    departureAt: '2026-11-02T04:00',
    expectedReturnAt: '2026-11-02T09:00',
  },
  {
    firstName: 'Luca',
    lastName: 'Verdi',
    email: 'luca.verdi@example.com',
    phone: '+39 333 123 4567',
    notes: 'Asthma, carries an inhaler',
    emergencyContact: 'Maria Verdi, +39 333 765 4321',
  },
);
const HANNAH = activeHike(12);
// Back tomorrow, with nothing optional: no passage points, phone, notes or emergency contact.
const ANNA = activeHike(
  13,
  {
    destination: 'Rifugio Vallanta',
    route: 'Giro del Monviso, first two stages',
    passagePoints: null,
    departureAt: '2026-11-02T07:00',
    expectedReturnAt: '2026-11-03T17:00',
  },
  { firstName: 'Anna', lastName: 'Bianchi', email: 'anna.bianchi@example.com', phone: null, notes: null,
    emergencyContact: null },
);

function renderActive(user = employee) {
  vi.mocked(authApi.me).mockResolvedValue(user);
  return renderPage(<ActiveHikesPage />, {
    path: ADDRESS,
    guard: <RequireRole roles={pageRoles[routes.staffActiveHikes]} />,
  });
}
const heading = () => screen.findByRole('heading', { level: 1, name: 'Active hikes' });
const refreshButton = () => screen.getByRole('button', { name: /^(Refresh|Refreshing…)$/ });
/** The hikers' names, in the order of the list on screen. */
const names = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent.trim());
/** The item of a hiker, e.g. "Luca Verdi", once the list is there. */
async function itemOf(name) {
  await screen.findByRole('heading', { level: 2, name });
  return screen.getAllByRole('listitem').find((li) => within(li).queryByRole('heading', { level: 2, name }));
}
/** The details of an item as { label: value }, from its lists of terms and definitions. */
function detailsOf(item) {
  const terms = within(item).getAllByRole('term').map((term) => term.textContent.trim());
  const values = within(item).getAllByRole('definition').map((value) => value.textContent.trim());
  expect(values).toHaveLength(terms.length);
  return Object.fromEntries(terms.map((term, i) => [term, values[i]]));
}
/** A promise and the functions that settle it, to keep a read waiting. */
function pending() {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(staffApi.listActiveHikes).mockResolvedValue([LUCA, HANNAH, ANNA]);
  vi.mocked(staffApi.listOverdueHikes).mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe('Active hikes – address and roles (R)', () => {
  it('is /staff/hikes, for the employee role (the warden passes it), with its title', async () => {
    expect(routes.staffActiveHikes).toBe(ADDRESS);
    expect(pageRoles[ADDRESS]).toEqual(['employee']);

    renderActive();
    await heading();
    await waitFor(() => expect(document.title).toBe('Active hikes – Mountain Hut'));
  });

  it.each([
    ['employee', employee],
    ['warden', warden],
  ])('shows the list to the %s', async (_role, user) => {
    renderActive(user);
    await screen.findByRole('heading', { level: 2, name: 'Luca Verdi' });
    expect(names()).toEqual(['Luca Verdi', 'Hannah Hiker', 'Anna Bianchi']);
  });

  it('sends a guest to the login, back here afterwards, without reading the list', async () => {
    renderActive(null);
    expect(await screen.findByText(`Landed on /login?next=${encodeURIComponent(ADDRESS)}`)).toBeInTheDocument();
    expect(staffApi.listActiveHikes).not.toHaveBeenCalled();
  });

  it('shows "Page not available" to a hiker, without reading the list', async () => {
    renderActive(hiker);
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not available' })).toBeInTheDocument();
    expect(staffApi.listActiveHikes).not.toHaveBeenCalled();
  });
});

describe('Active hikes – first read (A1)', () => {
  it('shows "Loading…" until the list arrives; meanwhile "Refresh" is disabled', async () => {
    const read = pending();
    vi.mocked(staffApi.listActiveHikes).mockReturnValue(read.promise);
    renderActive();

    await heading();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(refreshButton()).toBeDisabled();
    expect(refreshButton()).toHaveTextContent('Refresh');
    expect(screen.queryByText(/Updated at/)).not.toBeInTheDocument();

    await act(async () => read.resolve([HANNAH]));
    expect(await screen.findByRole('heading', { level: 2, name: 'Hannah Hiker' })).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    expect(refreshButton()).toBeEnabled();
  });

  it('shows the server message when the list cannot be read, and no list', async () => {
    vi.mocked(staffApi.listActiveHikes).mockRejectedValue(new ApiError(500, 'Something went wrong on the server'));
    renderActive();

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText(/Updated at/)).not.toBeInTheDocument();
  });

  it('ignores an answer or an error that arrives after leaving the page', async () => {
    const answer = pending();
    vi.mocked(staffApi.listActiveHikes).mockReturnValue(answer.promise);
    const first = renderActive();
    await heading();
    first.unmount();
    await act(async () => answer.resolve([HANNAH])); // no update on an unmounted page

    const failure = pending();
    vi.mocked(staffApi.listActiveHikes).mockReturnValue(failure.promise);
    const second = renderActive();
    await heading();
    second.unmount();
    await act(async () => failure.reject(new ApiError(500, 'Too late')));
    expect(screen.queryByText('Too late')).not.toBeInTheDocument();
  });
});

describe('Active hikes – the list (A2–A7)', () => {
  it('A2 keeps the order of the server, whatever it is, and counts the hikes', async () => {
    vi.mocked(staffApi.listActiveHikes).mockResolvedValue([ANNA, LUCA, HANNAH]);
    renderActive();

    await screen.findByRole('heading', { level: 2, name: 'Anna Bianchi' });
    expect(names()).toEqual(['Anna Bianchi', 'Luca Verdi', 'Hannah Hiker']);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/Hikers on a hike now/)).toHaveTextContent('· 3 hikes');
  });

  it('A2 says "1 hike" for one hike', async () => {
    vi.mocked(staffApi.listActiveHikes).mockResolvedValue([HANNAH]);
    renderActive();

    await screen.findByRole('heading', { level: 2, name: 'Hannah Hiker' });
    expect(screen.getByText(/Hikers on a hike now/)).toHaveTextContent(/· 1 hike$/);
  });

  it('A3 shows who, when they are expected back, the hike and how to reach them', async () => {
    renderActive();
    const item = await itemOf('Luca Verdi');

    expect(item).toHaveTextContent(/Expected return\s*Mon 2 Nov 2026, 09:00/);
    expect(detailsOf(item)).toEqual({
      Destination: 'Monviso summit',
      Route: 'normal route from Rifugio Quintino Sella',
      'Passage points': 'Rifugio Quintino Sella, Passo delle Sagnette',
      Departure: 'Mon 2 Nov 2026, 04:00',
      Party: 'Party not given',
      Phone: '+39 333 123 4567',
      'Emergency contact': 'Maria Verdi, +39 333 765 4321',
      Email: 'luca.verdi@example.com',
      Notes: 'Asthma, carries an inhaler',
    });
    expect(within(item).getByRole('region', { name: /^Hike of / })).toHaveTextContent('Monviso summit');
    expect(within(item).getByRole('region', { name: /^Contacts of / })).toHaveTextContent('Maria Verdi');
  });

  it('A3 shows the times as sent (hut time), also on another day: "Tue 3 Nov 2026, 17:00"', async () => {
    renderActive();
    const item = await itemOf('Anna Bianchi');

    expect(item).toHaveTextContent(/Expected return\s*Tue 3 Nov 2026, 17:00/);
    expect(detailsOf(item).Departure).toBe('Mon 2 Nov 2026, 07:00');
  });

  it('A4 says in words what is missing, never "null"', async () => {
    renderActive();
    const item = await itemOf('Anna Bianchi');

    expect(detailsOf(item)).toMatchObject({
      'Passage points': 'No passage points',
      Phone: 'No phone',
      'Emergency contact': 'No emergency contact',
      Email: 'anna.bianchi@example.com',
      Notes: 'No notes',
    });
    expect(item.textContent).not.toMatch(/null|undefined/);
  });

  it('A5 lists a hike past its expected return like the others, with no "late" or "overdue" mark', async () => {
    renderActive();
    const late = await itemOf('Luca Verdi');
    const onTime = await itemOf('Hannah Hiker');

    expect(late.textContent).not.toMatch(/overdue|late/i);
    expect(within(late).getAllByRole('term').map((t) => t.textContent.trim())).toEqual(
      within(onTime).getAllByRole('term').map((t) => t.textContent.trim()),
    );
  });

  it('A6 says "No hikers are on a hike now." when nobody is out, with no list items', async () => {
    vi.mocked(staffApi.listActiveHikes).mockResolvedValue([]);
    renderActive();

    expect(await screen.findByText('No hikers are on a hike now.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByText(/Hikers on a hike now/)).toHaveTextContent('· 0 hikes');
  });

  it('A7 has no button but "Refresh", and reads the list once when the page opens', async () => {
    renderActive();
    await screen.findByRole('heading', { level: 2, name: 'Luca Verdi' });

    expect(screen.getAllByRole('button').map((b) => b.textContent.trim())).toEqual(['Refresh']);
    expect(staffApi.listActiveHikes).toHaveBeenCalledTimes(1);
    expect(staffApi.listActiveHikes).toHaveBeenCalledWith();
  });
});

describe('Active hikes – Refresh (F)', () => {
  it('says when the list on screen was read ("Updated at 10:07", the computer\'s clock)', async () => {
    renderActive();
    await screen.findByRole('heading', { level: 2, name: 'Luca Verdi' });

    expect(screen.getByText('Updated at 10:07')).toBeInTheDocument();
  });

  it('reads the list again, keeping the old one meanwhile; then the new list, time and focus', async () => {
    const user = userEvent.setup();
    renderActive();
    await screen.findByRole('heading', { level: 2, name: 'Luca Verdi' });
    const again = pending();
    vi.mocked(staffApi.listActiveHikes).mockReturnValue(again.promise);
    vi.setSystemTime(new Date(2026, 10, 2, 11, 5));

    await user.click(refreshButton());

    expect(refreshButton()).toHaveTextContent('Refreshing…');
    expect(refreshButton()).toBeDisabled();
    expect(names()).toEqual(['Luca Verdi', 'Hannah Hiker', 'Anna Bianchi']);
    expect(screen.getByText('Updated at 10:07')).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    // A browser takes the focus away from a button once it is disabled (jsdom does not): move it away here.
    const elsewhere = document.body.appendChild(document.createElement('button'));
    act(() => elsewhere.focus());
    expect(refreshButton()).not.toHaveFocus();

    await act(async () => again.resolve([HANNAH, ANNA])); // Luca is back
    await waitFor(() => expect(names()).toEqual(['Hannah Hiker', 'Anna Bianchi']));
    expect(screen.getByText('Updated at 11:05')).toBeInTheDocument();
    expect(refreshButton()).toHaveTextContent('Refresh');
    await waitFor(() => expect(refreshButton()).toHaveFocus());
    expect(staffApi.listActiveHikes).toHaveBeenCalledTimes(2);
    elsewhere.remove();
  });

  it('keeps the list and its time when a refresh fails, with the error above; the next one clears it', async () => {
    const user = userEvent.setup();
    renderActive();
    await screen.findByRole('heading', { level: 2, name: 'Luca Verdi' });
    vi.mocked(staffApi.listActiveHikes).mockRejectedValueOnce(new ApiError(0, 'The server cannot be reached'));
    vi.setSystemTime(new Date(2026, 10, 2, 11, 5));

    await user.click(refreshButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('The server cannot be reached');
    expect(names()).toEqual(['Luca Verdi', 'Hannah Hiker', 'Anna Bianchi']);
    expect(screen.getByText('Updated at 10:07')).toBeInTheDocument();
    await waitFor(() => expect(refreshButton()).toBeEnabled());

    await user.click(refreshButton());
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByText('Updated at 11:05')).toBeInTheDocument();
  });

  it('after a failed first read, "Refresh" tries again and shows the list', async () => {
    const user = userEvent.setup();
    vi.mocked(staffApi.listActiveHikes).mockRejectedValueOnce(new ApiError(500, 'Something went wrong'));
    renderActive();
    await screen.findByRole('alert');

    await user.click(refreshButton());

    expect(await screen.findByRole('heading', { level: 2, name: 'Luca Verdi' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Active hikes – navbar (N)', () => {
  function renderLayout(user) {
    vi.mocked(authApi.me).mockResolvedValue(user);
    renderPage(<p>Content</p>, { path: '/x', layout: <PageLayout /> });
  }
  const navbar = () => screen.getByRole('navigation');

  it.each([
    ['employee', employee],
    ['warden', warden],
  ])('has "Active hikes" for the %s, leading to /staff/hikes', async (_role, user) => {
    renderLayout(user);

    expect(await within(navbar()).findByRole('link', { name: 'Active hikes' })).toHaveAttribute('href', ADDRESS);
  });

  // Waits for an entry of that role first (a hiker's Bookings dropdown, a guest's Log in), so the navbar is past
  // the login check.
  it.each([
    ['a hiker', hiker, 'button', 'Bookings'],
    ['a guest', null, 'link', 'Log in'],
  ])('has no "Active hikes" for %s', async (_who, user, role, ownEntry) => {
    renderLayout(user);
    await within(navbar()).findByRole(role, { name: ownEntry });

    expect(within(navbar()).queryByRole('link', { name: 'Active hikes' })).not.toBeInTheDocument();
  });
});

describe('Active hikes – overdue hikes (MH-24, O1)', () => {
  const overdue = (hike, hoursLate, lastEmailedLevel) => ({
    ...hike,
    overdue: { hoursLate, level: Math.min(hoursLate, 6), lastEmailedLevel },
  });

  it('marks an overdue hike next to the name, with the hours late and whether the warden was emailed', async () => {
    const lateAnna = overdue(ANNA, 2, null);
    const hannah = { ...HANNAH, overdue: null };
    vi.mocked(staffApi.listActiveHikes).mockResolvedValue([overdue(LUCA, 3, 3), lateAnna, hannah]);
    renderActive();

    const luca = await itemOf('Luca Verdi');
    expect(within(luca).getByText('Overdue 3 h · warden emailed')).toBeInTheDocument();
    expect(within(await itemOf('Anna Bianchi')).getByText('Overdue 2 h')).toBeInTheDocument();
    expect(await itemOf('Hannah Hiker')).not.toHaveTextContent(/overdue|warden/i);
    expect(names()).toEqual(['Luca Verdi', 'Anna Bianchi', 'Hannah Hiker']); // the server's order
  });

  it('says "warden emailed" only for the current level, and the real hours after 6', async () => {
    vi.mocked(staffApi.listActiveHikes).mockResolvedValue([overdue(LUCA, 9, 6), overdue(ANNA, 4, 3)]);
    renderActive();

    expect(within(await itemOf('Luca Verdi')).getByText('Overdue 9 h · warden emailed')).toBeInTheDocument();
    const anna = await itemOf('Anna Bianchi');
    expect(within(anna).getByText('Overdue 4 h')).toBeInTheDocument();
    expect(anna).not.toHaveTextContent('warden');
  });
});

describe('Active hikes – read again with the staff popup (MH-24, O2)', () => {
  const MINUTE = 60_000;

  beforeEach(() => {
    // The popup reads every minute: fake timers moving with the real time, so a test can jump one minute ahead.
    vi.useRealTimers();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
  });

  function renderInLayout() {
    vi.mocked(authApi.me).mockResolvedValue(employee);
    return renderPage(<ActiveHikesPage />, {
      path: ADDRESS,
      layout: <PageLayout />,
      guard: <RequireRole roles={pageRoles[routes.staffActiveHikes]} />,
    });
  }

  async function nextMinute() {
    // The first read starts after the layout is shown: wait for it, or this minute would only start that one.
    await waitFor(() => expect(staffApi.listOverdueHikes).toHaveBeenCalled());
    const before = vi.mocked(staffApi.listOverdueHikes).mock.calls.length;
    await act(async () => vi.advanceTimersByTime(MINUTE));
    expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(before + 1);
    await act(async () => {});
  }

  it('reads the list again after each minute read of the popup, not after the first one', async () => {
    renderInLayout();
    await itemOf('Luca Verdi');
    await waitFor(() => expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(staffApi.listActiveHikes).toHaveBeenCalledTimes(1);

    vi.mocked(staffApi.listActiveHikes).mockResolvedValue([ANNA]);
    await nextMinute();
    await waitFor(() => expect(names()).toEqual(['Anna Bianchi']));
    expect(staffApi.listActiveHikes).toHaveBeenCalledTimes(2);
    await nextMinute();
    expect(staffApi.listActiveHikes).toHaveBeenCalledTimes(3);
  });

  it('reads silently: no "Refreshing…", the focus and the list stay until the new list arrives', async () => {
    renderInLayout();
    await itemOf('Luca Verdi');
    refreshButton().focus();
    const read = pending();
    vi.mocked(staffApi.listActiveHikes).mockReturnValue(read.promise);

    await nextMinute();
    expect(refreshButton()).toHaveTextContent('Refresh');
    expect(refreshButton()).toBeEnabled();
    expect(refreshButton()).toHaveFocus();
    expect(names()).toEqual(['Luca Verdi', 'Hannah Hiker', 'Anna Bianchi']);

    await act(async () => read.resolve([HANNAH]));
    expect(names()).toEqual(['Hannah Hiker']);
    expect(refreshButton()).toHaveFocus();
  });

  it('keeps the list when the silent read fails, with the error above it', async () => {
    renderInLayout();
    await itemOf('Luca Verdi');
    vi.mocked(staffApi.listActiveHikes).mockRejectedValue(new ApiError(0, 'Cannot reach the server.'));

    await nextMinute();
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    expect(names()).toEqual(['Luca Verdi', 'Hannah Hiker', 'Anna Bianchi']);
  });

  it('stops reading the list after leaving the page', async () => {
    renderInLayout();
    await itemOf('Luca Verdi');
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Slots' }));
    await screen.findByText('Landed on /staff/slots');

    await nextMinute();
    expect(staffApi.listActiveHikes).toHaveBeenCalledTimes(1);
  });
});

it('MH-23 shows a lone hiker and the known companion in the staff party details', async () => {
  vi.mocked(staffApi.listActiveHikes).mockResolvedValue([
    { ...LUCA, partySize: 1 },
    { ...ANNA, partySize: 2, partyMembers: [{ firstName: 'Eva', lastName: 'Verdi', phone: null }] },
  ]);
  renderActive();
  expect(await screen.findByText('Alone')).toBeVisible();
  expect(screen.getByText('Eva Verdi')).toBeVisible();
  expect(screen.getByText(/1 of 1 member known/)).toBeVisible();
});
