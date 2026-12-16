// MH-13 FT1 – unit tests of the staff slot page (StaffSlotPage, MH-13 FE1), written from the story MH-13, the PO
// answers (SE2-Polito/AY26-27-Mountain-Hut#60: changes only until the slot starts, no manual moves across the
// tables; #48: a change is a new booking), mockup UI-2 and docs/openapi.yaml 0.4.1 (GET
// /api/staff/slots/{id}/bookings → SlotBookings). Behaviour only: roles, labels, visible text and the API calls;
// layout and styling are free. The change page is in StaffChangeReservationPage.test.jsx.
//
//  S1  routes.staffSlot ('/staff/slots/:id'): employee and warden. A hiker gets "Page not available", a guest
//      goes to /login?next=…. The open card of the week view links to it ("Slot details", SlotCard.test.jsx).
//  S2  Title "Slot details – Mountain Hut"; <h1> with the label and the date; the time and "<booked> of <seats>
//      seats booked · <free> free" of the whole slot (the server's numbers, MH-12).
//  S3  Tables: one box per table with its name, its seats and its occupancy ("<booked> booked · <free> free",
//      "Full"; never "Almost full" for a single table), and the parties seated there with their seats.
//  S4  Reservations (<n>): one item per confirmed booking, in the order of the API (oldest first): the hiker,
//      "Temporary" for a temporary hiker, the phone as people read it ("Phone not provided"), the people, the seats
//      per table, the requirements ("Allergies" badge) or "None".
//  S5  Each reservation of a slot not started has "Change" (named after the hiker for screen readers) to
//      routes.staffChangeReservation; a started or past slot is read only: no "Change" (PO #60, no late change).
//  S6  No reservations → "No reservations for this slot."; a load error (e.g. 404) → role="alert".
//  S7  A link "Back to week view" goes to the week of the slot.
//  S8  After a change the page shows the message of the change page, which can be closed.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as staffApi from '../../../src/api/staff.js';
import { AuthProvider } from '../../../src/auth/AuthContext.jsx';
import RequireRole from '../../../src/auth/RequireRole.jsx';
import StaffSlotPage from '../../../src/pages/staff/StaffSlotPage.jsx';
import { pageRoles, routes } from '../../../src/routes.js';
import {
  ANNA_BOOKING, DINNER, DINNER_BOOKINGS, NOW, staffBooking, staffSlot,
} from '../../helpers/slotBookings.js';
import { employee, hiker, warden } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/staff.js', () => ({ getSlotBookings: vi.fn(), changeStaffBooking: vi.fn() }));

const SLOT_URL = '/staff/slots/3?week=2026-11-05';

function Landing() {
  const location = useLocation();
  return <p>Landed on {location.pathname + location.search}</p>;
}

/** The slot page as in App.jsx (staff only), every other address landing on a "Landed on …" line. */
function renderSlotPage(entry = SLOT_URL) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route element={<RequireRole roles={pageRoles[routes.staffSlot]} />}>
            <Route path={routes.staffSlot} element={<StaffSlotPage />} />
          </Route>
          <Route path="*" element={<Landing />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

const heading = () => screen.findByRole('heading', { level: 1, name: /Dinner/ });
const header = () => screen.getByRole('heading', { level: 1 }).parentElement;
const tablesSection = () => screen.getByRole('region', { name: 'Tables' });
const reservationsSection = () => screen.getByRole('region', { name: /^Reservations/ });
const tableBox = (name) => within(tablesSection()).getByRole('heading', { level: 3, name }).closest('.card');
/** The cards of the reservations (the outer list items), in page order. */
const reservations = () =>
  within(reservationsSection()).getAllByRole('listitem').filter((item) => item.parentElement.closest('section')
    === reservationsSection() && !item.parentElement.closest('li'));
const reservation = (text) => reservations().find((item) => item.textContent.includes(text));
/** "Change" of a reservation: a link (an <a> with the address), found by its visible text. */
const changeOf = (item) => within(item).queryByText('Change', { exact: true })?.closest('a') ?? null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(authApi.me).mockResolvedValue(employee);
  vi.mocked(staffApi.getSlotBookings).mockResolvedValue(DINNER_BOOKINGS);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('S1 – who can open the slot page', () => {
  it.each([
    ['employee', employee],
    ['warden', warden],
  ])('the %s sees the slot of the address', async (_role, user) => {
    vi.mocked(authApi.me).mockResolvedValue(user);
    renderSlotPage();
    expect(await heading()).toBeInTheDocument();
    expect(staffApi.getSlotBookings).toHaveBeenCalledWith('3');
  });

  it('a hiker gets "Page not available" and nothing is loaded', async () => {
    vi.mocked(authApi.me).mockResolvedValue(hiker);
    renderSlotPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not available' })).toBeInTheDocument();
    expect(staffApi.getSlotBookings).not.toHaveBeenCalled();
  });

  it('a guest goes to the login page, which comes back here', async () => {
    vi.mocked(authApi.me).mockRejectedValue(new ApiError(401, 'Not logged in'));
    renderSlotPage();
    expect(await screen.findByText(/^Landed on \/login\?next=/)).toHaveTextContent(
      `Landed on /login?next=${encodeURIComponent(SLOT_URL)}`,
    );
  });
});

describe('S2 – the slot', () => {
  it('shows the title, the label and date, the time and the seats of the whole slot', async () => {
    renderSlotPage();
    expect(await heading()).toHaveTextContent('Dinner · Thu 5 Nov 2026');
    await waitFor(() => expect(document.title).toBe('Slot details – Mountain Hut'));
    expect(header()).toHaveTextContent('19:00 – 20:30');
    expect(header()).toHaveTextContent('9 of 14 seats booked');
    expect(header()).toHaveTextContent('5 free');
  });

  it('says "seat" for a slot of one seat', async () => {
    const tiny = staffSlot({ tables: [[1, 'Bar', 1, 1]] });
    vi.mocked(staffApi.getSlotBookings).mockResolvedValue({ slot: tiny, bookings: [] });
    renderSlotPage();
    await heading();
    expect(header()).toHaveTextContent('0 of 1 seat booked');
    expect(tableBox('Bar')).toHaveTextContent('1 seat');
  });

  it('shows "Loading…" until the slot arrives', async () => {
    let answer;
    vi.mocked(staffApi.getSlotBookings).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    renderSlotPage();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    answer(DINNER_BOOKINGS);
    expect(await heading()).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });
});

describe('S3 – tables', () => {
  it('one box per table: name, seats, occupancy, and who sits there with how many seats', async () => {
    renderSlotPage();
    await heading();

    expect(within(tablesSection()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'T1', 'T2', 'T3',
    ]);
    const t1 = tableBox('T1');
    expect(t1).toHaveTextContent('4 seats');
    expect(t1).toHaveTextContent('4 booked · 0 free');
    expect(t1).toHaveTextContent('Full');
    expect(within(t1).getByRole('listitem')).toHaveTextContent('Marco Rossi4 seats');

    // A party split over two tables is in both boxes, with the seats it has at each one.
    const t2 = tableBox('T2');
    expect(within(t2).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Marco Rossi1 seat', 'Giorgio2 seats',
    ]);
    expect(t2).toHaveTextContent('3 booked · 1 free');
    expect(t2).not.toHaveTextContent(/Almost full|Full/); // 3 of 4: "Almost full" is only for a whole slot
    expect(within(tableBox('T3')).getByRole('listitem')).toHaveTextContent('Anna Bianchi2 seats');
    expect(tableBox('T3')).toHaveTextContent('2 booked · 4 free');
  });

  it('a table where nobody sits says so, and a slot without tables too', async () => {
    vi.mocked(staffApi.getSlotBookings).mockResolvedValueOnce({ slot: staffSlot({ tables: [[1, 'T1', 4, 4]] }),
      bookings: [] });
    const { unmount } = renderSlotPage();
    await heading();
    expect(tableBox('T1')).toHaveTextContent('No parties seated');
    expect(tableBox('T1')).toHaveTextContent('0 booked · 4 free');
    unmount();

    vi.mocked(staffApi.getSlotBookings).mockResolvedValueOnce({ slot: staffSlot({ tables: [] }), bookings: [] });
    renderSlotPage();
    await heading();
    expect(tablesSection()).toHaveTextContent('No tables are set up for this slot.');
  });
});

describe('S4 – reservations', () => {
  it('lists the confirmed reservations in the order of the API, with the count', async () => {
    renderSlotPage();
    await heading();
    expect(within(reservationsSection()).getByRole('heading', { level: 2 })).toHaveTextContent('Reservations (3)');
    expect(reservations().map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^HikerMarco Rossi/),
      expect.stringMatching(/^HikerGiorgio/),
      expect.stringMatching(/^HikerAnna Bianchi/),
    ]);
  });

  it('shows hiker, phone as people read it, people, seats per table and requirements with "Allergies"', async () => {
    renderSlotPage();
    await heading();
    const marco = reservation('Marco Rossi');
    expect(marco).toHaveTextContent('+39 333 123 4567');
    expect(marco).toHaveTextContent('People5 people');
    expect(marco).toHaveTextContent('SeatsT1: 4, T2: 1');
    expect(within(marco).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Allergies1 peanut allergy', '2 vegetarians',
    ]);
    expect(marco).not.toHaveTextContent('Temporary');
  });

  it('marks a temporary hiker, without phone: "Phone not provided"; no requirements: "None"', async () => {
    renderSlotPage();
    await heading();
    const giorgio = reservation('Giorgio');
    expect(giorgio).toHaveTextContent('Temporary');
    expect(giorgio).toHaveTextContent('Phone not provided');
    expect(giorgio).toHaveTextContent('2 people');
    expect(giorgio).toHaveTextContent('Party requirementsNone');
  });

  it('never shows a cancelled booking, and says when a booking has no seats', async () => {
    const cancelled = staffBooking({ id: 104, hiker: { ...ANNA_BOOKING.hiker, firstName: 'Carla' }, seats: [[3, 1]],
      status: 'cancelled' });
    const unseated = { ...ANNA_BOOKING, tables: [] };
    vi.mocked(staffApi.getSlotBookings).mockResolvedValue({ slot: DINNER, bookings: [unseated, cancelled] });
    renderSlotPage();
    await heading();
    expect(reservationsSection()).toHaveTextContent('Reservations (1)');
    expect(reservationsSection()).not.toHaveTextContent('Carla');
    expect(reservation('Anna Bianchi')).toHaveTextContent('Not assigned');
  });
});

describe('S5 – Change, only until the slot starts', () => {
  it('each reservation has "Change" to its change page, named after the hiker for screen readers', async () => {
    renderSlotPage();
    await heading();
    const change = changeOf(reservation('Giorgio'));
    expect(change).toHaveAttribute('href', '/staff/slots/3/bookings/102/change');
    expect(change).toHaveAccessibleName(/^Change ?reservation of Giorgio$/); // jsdom drops the space
    expect(changeOf(reservation('Marco Rossi'))).toHaveAccessibleName(/reservation of Marco Rossi$/);

    await userEvent.click(change);
    expect(await screen.findByText(/^Landed on/)).toHaveTextContent('Landed on /staff/slots/3/bookings/102/change');
  });

  it('a started or past slot is read only: the reservations have no "Change"', async () => {
    vi.mocked(staffApi.getSlotBookings).mockResolvedValue({ ...DINNER_BOOKINGS, slot: { ...DINNER, past: true } });
    renderSlotPage();
    await heading();
    expect(reservations()).toHaveLength(3);
    expect(reservations().map(changeOf)).toEqual([null, null, null]);
  });
});

describe('S6 – empty slot and errors', () => {
  it('a slot without reservations says so', async () => {
    vi.mocked(staffApi.getSlotBookings).mockResolvedValue({ slot: DINNER, bookings: [] });
    renderSlotPage();
    await heading();
    expect(reservationsSection()).toHaveTextContent('Reservations (0)');
    expect(reservationsSection()).toHaveTextContent('No reservations for this slot.');
  });

  it('an unknown slot shows the error of the server, and the way back to the week view', async () => {
    vi.mocked(staffApi.getSlotBookings).mockRejectedValue(new ApiError(404, 'Slot not found'));
    renderSlotPage('/staff/slots/999?week=2026-11-05');
    expect(await screen.findByRole('alert')).toHaveTextContent('Slot not found');
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to week view' })).toHaveAttribute(
      'href',
      '/staff/slots?week=2026-11-05',
    );
  });
});

describe('S6 – answers that come too late', () => {
  it('leaving the page before the slot arrives is harmless (no update after it is gone)', async () => {
    let answer;
    let refuse;
    vi.mocked(staffApi.getSlotBookings)
      .mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }))
      .mockReturnValueOnce(new Promise((_resolve, reject) => { refuse = reject; }));
    const error = vi.spyOn(console, 'error');
    // Unmounted once the request has left (the page waits for the login check first).
    for (const times of [1, 2]) {
      const page = renderSlotPage();
      await waitFor(() => expect(staffApi.getSlotBookings).toHaveBeenCalledTimes(times));
      page.unmount();
    }
    answer(DINNER_BOOKINGS);
    refuse(new ApiError(404, 'Slot not found'));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(error).not.toHaveBeenCalled();
  });
});

describe('S7 – back to the week', () => {
  it('"Back to week view" goes to the week (Monday) of the slot', async () => {
    renderSlotPage('/staff/slots/3');
    await heading();
    const back = screen.getByRole('link', { name: 'Back to week view' });
    expect(back).toHaveAttribute('href', '/staff/slots?week=2026-11-02');
    await userEvent.click(back);
    expect(await screen.findByText(/^Landed on/)).toHaveTextContent('Landed on /staff/slots?week=2026-11-02');
  });
});

describe('S8 – after a change', () => {
  it('shows the message of the change page once, and closes it', async () => {
    renderSlotPage({
      pathname: '/staff/slots/3',
      search: '?week=2026-11-05',
      state: { reservationChanged: 'Marco Rossi was emailed about the reservation change.' },
    });
    await heading();
    const notice = screen.getByText('Marco Rossi was emailed about the reservation change.').closest('[role="alert"]');
    expect(notice).toHaveClass('alert-success');

    await userEvent.click(within(notice).getByRole('button', { name: /close/i }));
    expect(screen.queryByText('Marco Rossi was emailed about the reservation change.')).not.toBeInTheDocument();
  });

  it('a slot page opened normally has no message', async () => {
    renderSlotPage();
    await heading();
    expect(screen.queryByText(/reservation change|was changed/)).not.toBeInTheDocument();
  });
});
