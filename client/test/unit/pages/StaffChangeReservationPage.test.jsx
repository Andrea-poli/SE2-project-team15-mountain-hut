// MH-13 FT1 – unit tests of the staff change of a reservation (StaffChangeReservationPage, MH-13 FE2), written from
// the story MH-13 ("add new people to a party", "change / add dietary restrictions or allergies"), the PO answers
// (SE2-Polito/AY26-27-Mountain-Hut#60: the time slot can be changed, only until the slot starts, no extra seats or
// tables, every change emailed, people never moved by hand; #48: a change is seated again as a new booking),
// and docs/openapi.yaml 0.4.1 (GET /api/staff/slots/{id}/bookings, PATCH /api/staff/bookings/{id} →
// StaffSlotBooking). Behaviour only: roles, labels, visible text and the API calls; layout and styling are free.
//
//  C1  routes.staffChangeReservation ('/staff/slots/:slotId/bookings/:id/change'): employee and warden. The page
//      reads the slot of the address (it works in a new tab too). Unknown slot → its error; a booking that is not
//      in that slot → "Reservation not found in this slot."; a started slot → a message and no form.
//  C2  <h1> "Change reservation", title "Change reservation – Mountain Hut"; the hiker (Temporary, phone as people
//      read it or "Phone not provided"), the booked slot, the people and the seats now. Date, Time (the booking's
//      own slot " – your booking"; full, closed and started slots cannot be chosen), Number of people and the
//      requirements editor of MH-05 are prefilled. "Current tables" shows the seats now: the server seats the
//      booking again when it is saved (PO #48), nobody chooses the tables.
//  C3  Number of people: "was <n> · <k> added / removed / no change".
//  C4  "Save changes" sends changeStaffBooking(id, change) with only what changed (numbers; requirements trimmed, the
//      whole list); nothing changed → "Nothing to change", nothing sent. Then the slot page of the (new) slot says
//      "<hiker> was emailed about the reservation change." (a temporary hiker has no email: "<hiker>'s reservation
//      was changed."), the new tables, and where it moved from. One request at a time; with unsaved changes,
//      reloading or closing the tab asks first.
//  C5  More people than the free seats (plus the booking's own): an error on the field at once. Empty or not at
//      least 1: an error on submit, nothing sent. Server: 409 "Not enough seats available for this party" → on
//      Number of people; anything else → role="alert" above the form.
//  C6  Another slot (same day or another day): its free seats are read; slotId is sent.
//  C7  "Cancel" goes back to the slot page without saving.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as slotsApi from '../../../src/api/slots.js';
import * as staffApi from '../../../src/api/staff.js';
import App from '../../../src/App.jsx';
import { AuthProvider } from '../../../src/auth/AuthContext.jsx';
import RequireRole from '../../../src/auth/RequireRole.jsx';
import StaffChangeReservationPage from '../../../src/pages/staff/StaffChangeReservationPage.jsx';
import StaffSlotPage from '../../../src/pages/staff/StaffSlotPage.jsx';
import { pageRoles, routes } from '../../../src/routes.js';
import {
  DAY, DINNER, DINNER_BOOKINGS, GIORGIO_BOOKING, MARCO_BOOKING, NOW, staffSlot,
} from '../../helpers/slotBookings.js';
import { employee, hiker, warden } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/staff.js', () => ({ 
  getSlotBookings: vi.fn(), 
  changeStaffBooking: vi.fn(), 
  listOverdueHikes: vi.fn().mockResolvedValue([]) 
}));
vi.mock('../../../src/api/slots.js', async (importOriginal) => ({ ...(await importOriginal()), listSlots: vi.fn() }));

const TODAY = '2026-11-03';
// The slots of the dinner's day (staff Slots, MH-12): Lunch has room, Tea is full, Brunch is closed.
const LUNCH = staffSlot({ id: 4, startTime: '12:00', endTime: '14:00', label: 'Lunch',
  tables: [[11, 'T1', 4, 4], [12, 'T2', 6, 6]] });
const TEA = staffSlot({ id: 6, startTime: '16:00', endTime: '17:00', label: 'Tea', tables: [[13, 'T1', 4, 0]] });
const BRUNCH = staffSlot({ id: 7, startTime: '10:30', endTime: '11:30', label: 'Brunch', status: 'closed',
  tables: [[14, 'T1', 4, 4]] });
// Today: Breakfast has started, Supper has room.
const BREAKFAST = staffSlot({ id: 5, date: TODAY, startTime: '08:00', endTime: '09:30', label: 'Breakfast', past: true,
  tables: [[15, 'T1', 4, 4]] });
const SUPPER = staffSlot({ id: 8, date: TODAY, startTime: '19:00', endTime: '20:30', label: 'Supper',
  tables: [[16, 'T1', 8, 8]] });
const SLOTS_OF = { [DAY]: [BRUNCH, LUNCH, TEA, DINNER], [TODAY]: [BREAKFAST, SUPPER] };
const BOOKINGS_OF = { 3: DINNER_BOOKINGS, 4: { slot: LUNCH, bookings: [] }, 8: { slot: SUPPER, bookings: [] } };
const SLOT_PAGE = '/staff/slots/3?week=2026-11-05';
const SUMMARY_OF = (booking) => ({ id: booking.slot.id, date: booking.slot.date, startTime: booking.slot.startTime,
  endTime: booking.slot.endTime, label: booking.slot.label });

const changeUrl = (id, slotId = 3) => `/staff/slots/${slotId}/bookings/${id}/change`;

function Landing() {
  const location = useLocation();
  return <p>Landed on {location.pathname + location.search}</p>;
}

/** The change page (and the slot page it goes back to) as in App.jsx, staff only. */
function renderChange(url = changeUrl(101)) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route element={<RequireRole roles={pageRoles[routes.staffChangeReservation]} />}>
            <Route path={routes.staffChangeReservation} element={<StaffChangeReservationPage />} />
            <Route path={routes.staffSlot} element={<StaffSlotPage />} />
          </Route>
          <Route path="*" element={<Landing />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'Change reservation' });
const people = () => screen.getByLabelText('Number of people');
const time = () => screen.getByLabelText('Time');
const save = () => screen.getByRole('button', { name: /^(Save changes|Saving…)$/ });
const currentTables = () => screen.getByRole('region', { name: 'Current tables' });
const summary = () => screen.getByRole('heading', { level: 1 }).nextElementSibling;
const description = (n) => screen.getByLabelText(`Description for requirement ${n}`);
const form = () => save().closest('form');
const slotPageNotice = async (text) => expect(await screen.findByText(text)).toBeInTheDocument();

/** Opens the page and waits until the form is there with its prefilled time (the slots of the day have arrived). */
async function openForm(url = changeUrl(101), slotId = 3) {
  renderChange(url);
  await heading();
  await waitFor(() => expect(time()).toHaveValue(String(slotId)));
}

async function setPeople(value) {
  await userEvent.clear(people());
  if (value !== '') await userEvent.type(people(), String(value));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(authApi.me).mockResolvedValue(employee);
  vi.mocked(slotsApi.listSlots).mockImplementation(async (from) => SLOTS_OF[from] ?? []);
  vi.mocked(staffApi.getSlotBookings).mockImplementation(async (id) => {
    if (!BOOKINGS_OF[id]) throw new ApiError(404, 'Slot not found');
    return BOOKINGS_OF[id];
  });
  vi.mocked(staffApi.changeStaffBooking).mockImplementation(async (_id, change) => ({
    ...MARCO_BOOKING, partySize: change.partySize ?? 5, tables: [
      { slotTableId: 1, tableName: 'T1', seats: 4 }, { slotTableId: 2, tableName: 'T2', seats: 2 },
    ],
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.history.pushState({}, '', '/');
});

describe('C1 – opening the page', () => {
  it.each([
    ['employee', employee],
    ['warden', warden],
  ])('the %s gets the form, with the reservation read from the slot of the address', async (_role, user) => {
    vi.mocked(authApi.me).mockResolvedValue(user);
    await openForm();
    expect(staffApi.getSlotBookings).toHaveBeenCalledWith('3');
    expect(save()).toBeEnabled();
  });

  it('a hiker gets "Page not available"', async () => {
    vi.mocked(authApi.me).mockResolvedValue(hiker);
    renderChange();
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not available' })).toBeInTheDocument();
    expect(staffApi.getSlotBookings).not.toHaveBeenCalled();
  });

  it('shows "Loading…" until the slot arrives', async () => {
    let answer;
    vi.mocked(staffApi.getSlotBookings).mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    renderChange();
    await heading();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    answer(DINNER_BOOKINGS);
    await waitFor(() => expect(time()).toHaveValue('3'));
  });

  it('an unknown slot: the error of the server, no form', async () => {
    renderChange(changeUrl(101, 999));
    await heading();
    expect(await screen.findByRole('alert')).toHaveTextContent('Slot not found');
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('a reservation that is not in the slot of the address: a message, no form', async () => {
    renderChange(changeUrl(999));
    await heading();
    expect(await screen.findByRole('alert')).toHaveTextContent('Reservation not found in this slot.');
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('a slot that has started cannot be changed (PO #60): a message, no form', async () => {
    vi.mocked(staffApi.getSlotBookings).mockResolvedValue({ ...DINNER_BOOKINGS, slot: { ...DINNER, past: true } });
    renderChange();
    await heading();
    expect(await screen.findByText('Reservations can be changed only until the slot starts.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('is a route of the app (loaded on its own)', async () => {
    window.history.pushState({}, '', changeUrl(101));
    render(
      <AuthProvider>
        <App />
      </AuthProvider>,
    );
    expect(await heading()).toBeInTheDocument();
    await waitFor(() => expect(time()).toHaveValue('3'));
  });
});

describe('C2 – the reservation, prefilled', () => {
  it('shows who, the slot, the people and the seats now', async () => {
    await openForm();
    await waitFor(() => expect(document.title).toBe('Change reservation – Mountain Hut'));
    expect(summary()).toHaveTextContent('Marco Rossi');
    expect(summary()).toHaveTextContent('+39 333 123 4567');
    expect(summary()).toHaveTextContent('Thu 5 Nov 2026');
    expect(summary()).toHaveTextContent('Dinner · 19:00 – 20:30');
    expect(summary()).toHaveTextContent('5 people');
    expect(summary()).toHaveTextContent('T1: 4, T2: 1');
    expect(summary()).not.toHaveTextContent('Temporary');
  });

  it('a temporary hiker is marked, without a phone', async () => {
    await openForm(changeUrl(102));
    expect(summary()).toHaveTextContent('Giorgio');
    expect(summary()).toHaveTextContent('Temporary');
    expect(summary()).toHaveTextContent('Phone not provided');
  });

  it('prefills date, time, people and requirements; only free slots of the day can be chosen', async () => {
    await openForm();
    expect(screen.getByLabelText('Date')).toHaveValue(DAY);
    expect(slotsApi.listSlots).toHaveBeenCalledWith(DAY, DAY);
    expect(within(time()).getAllByRole('option').map((option) => [option.textContent, option.disabled])).toEqual([
      ['Choose a time', false],
      ['Brunch, 10:30 – 11:30 – full', true],
      ['Lunch, 12:00 – 14:00', false],
      ['Tea, 16:00 – 17:00 – full', true],
      ['Dinner, 19:00 – 20:30 – your booking', false],
    ]);
    expect(people()).toHaveValue(5);
    expect(people()).toHaveAccessibleDescription('was 5 · no change');
    expect(description(1)).toHaveValue('1 peanut allergy');
    expect(description(2)).toHaveValue('2 vegetarians');
    expect(screen.getAllByRole('checkbox', { name: 'Allergies' }).map((box) => box.checked)).toEqual([true, false]);
  });

  it('"Current tables": the seats now; the server seats the booking again when it is saved (PO #48)', async () => {
    await openForm();
    expect(currentTables()).toHaveTextContent('T1: 4, T2: 1');
    expect(currentTables()).toHaveTextContent('Seats are reassigned when you save');
    expect(screen.queryByRole('spinbutton', { name: /table|seat/i })).not.toBeInTheDocument(); // no seat editor
  });

  it('a reservation without seats or requirements', async () => {
    const bare = { ...GIORGIO_BOOKING, tables: [], requirements: undefined };
    vi.mocked(staffApi.getSlotBookings).mockResolvedValue({ slot: DINNER, bookings: [bare] });
    await openForm(changeUrl(102));
    expect(currentTables()).toHaveTextContent('No tables assigned');
    expect(screen.queryByLabelText('Description for requirement 1')).not.toBeInTheDocument();
  });

  it('leaving the page before the slot arrives is harmless (no update after it is gone)', async () => {
    let answer;
    let refuse;
    vi.mocked(staffApi.getSlotBookings)
      .mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }))
      .mockReturnValueOnce(new Promise((_resolve, reject) => { refuse = reject; }));
    const error = vi.spyOn(console, 'error');
    // Unmounted once the request has left (the page waits for the login check first).
    for (const times of [1, 2]) {
      const page = renderChange();
      await waitFor(() => expect(staffApi.getSlotBookings).toHaveBeenCalledTimes(times));
      page.unmount();
    }
    answer(DINNER_BOOKINGS);
    refuse(new ApiError(404, 'Slot not found'));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(error).not.toHaveBeenCalled();
  });
});

describe('C3, C4 – people added or removed (the story: "add new people to a party")', () => {
  it('one more person: the hint, and only partySize is sent', async () => {
    await openForm();
    await setPeople(6);
    expect(people()).toHaveAccessibleDescription('was 5 · 1 added');
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, { partySize: 6 }));
    expect(staffApi.changeStaffBooking).toHaveBeenCalledTimes(1);
  });

  it('back on the slot page, which says the hiker was emailed and the new tables', async () => {
    await openForm();
    await setPeople(6);
    await userEvent.click(save());
    expect(await screen.findByRole('heading', { level: 1, name: /Dinner · Thu 5 Nov 2026/ })).toBeInTheDocument();
    await slotPageNotice('Marco Rossi was emailed about the reservation change. Tables: T1: 4, T2: 2.');
    expect(staffApi.getSlotBookings).toHaveBeenLastCalledWith('3');
  });

  it('a temporary hiker has no email: the slot page only says the reservation was changed', async () => {
    vi.mocked(staffApi.changeStaffBooking).mockResolvedValue({ ...GIORGIO_BOOKING, partySize: 3, tables: [] });
    await openForm(changeUrl(102));
    await setPeople(3);
    await userEvent.click(save());
    await slotPageNotice("Giorgio's reservation was changed.");
  });

  it('fewer people: the hint, and the number sent', async () => {
    await openForm();
    await setPeople(3);
    expect(people()).toHaveAccessibleDescription('was 5 · 2 removed');
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, { partySize: 3 }));
  });

  it('nothing changed: "Nothing to change", nothing sent; a change removes the message', async () => {
    await openForm();
    await setPeople(6);
    await setPeople(5);
    expect(people()).toHaveAccessibleDescription('was 5 · no change');
    await userEvent.click(save());
    expect(screen.getByRole('status')).toHaveTextContent('Nothing to change');
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();

    await setPeople(4);
    expect(screen.queryByText('Nothing to change')).not.toBeInTheDocument();
  });

  it('one request at a time: "Saving…" and disabled until the answer', async () => {
    let answer;
    vi.mocked(staffApi.changeStaffBooking).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await openForm();
    await setPeople(6);
    await userEvent.click(save());
    expect(save()).toHaveTextContent('Saving…');
    expect(save()).toBeDisabled();
    fireEvent.submit(form());
    expect(staffApi.changeStaffBooking).toHaveBeenCalledTimes(1);
    answer({ ...MARCO_BOOKING, partySize: 6 });
    await slotPageNotice('Marco Rossi was emailed about the reservation change. Tables: T1: 4, T2: 1.');
  });

  it('with unsaved changes, reloading or closing the tab asks first; not before a change', async () => {
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await openForm();
    expect(leave()).toBe(false);
    await setPeople(6);
    expect(leave()).toBe(true);
  });
});

describe('C5 – errors', () => {
  it('more people than the free seats plus its own: an error on the field at once, nothing sent', async () => {
    await openForm();
    await setPeople(11); // 5 free + its own 5
    expect(people()).toHaveAttribute('aria-invalid', 'true');
    expect(people()).toHaveAccessibleDescription(/Not enough seats available for this party\./);
    await userEvent.click(save());
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
    expect(people()).toHaveFocus();

    await setPeople(10); // exactly every seat it can have
    expect(people()).not.toHaveAttribute('aria-invalid');
  });

  it.each([['an empty field', ''], ['zero', 0]])('%s: an error on submit only, nothing sent', async (_c, value) => {
    await openForm();
    await setPeople(value);
    expect(people()).not.toHaveAttribute('aria-invalid'); // not while typing a new number
    expect(people()).toHaveAccessibleDescription('was 5');
    await userEvent.click(save());
    expect(people()).toHaveAccessibleDescription(/Enter the number of people, at least 1\./);
    expect(people()).toHaveFocus();
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
  });

  it('the server finds no room (409): the error on Number of people, with the focus', async () => {
    vi.mocked(staffApi.changeStaffBooking).mockRejectedValue(
      new ApiError(409, 'Not enough seats available for this party'),
    );
    await openForm();
    await setPeople(6);
    await userEvent.click(save());
    await waitFor(() =>
      expect(people()).toHaveAccessibleDescription(/^Not enough seats available for this party was 5/)); // the server's
    expect(people()).toHaveFocus();
    expect(save()).toHaveTextContent('Save changes');
  });

  it.each([
    [400, 'Bookings can be changed only until the slot starts'],
    [409, 'This hiker already has a booking for this slot'],
  ])('any other refusal (%i): above the form, with the focus; it can be sent again', async (status, message) => {
    vi.mocked(staffApi.changeStaffBooking).mockRejectedValueOnce(new ApiError(status, message));
    await openForm();
    await setPeople(6);
    await userEvent.click(save());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(alert).toHaveFocus();
    expect(save()).toBeEnabled();
  });
});

describe('C4 – requirements (the MH-05 editor)', () => {
  it('a changed description sends the whole list, trimmed', async () => {
    await openForm();
    await userEvent.clear(description(2));
    await userEvent.type(description(2), '  3 vegetarians  ');
    await userEvent.click(save());
    await waitFor(() =>
      expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, {
        requirements: [
          { hasAllergies: true, description: '1 peanut allergy' },
          { hasAllergies: false, description: '3 vegetarians' },
        ],
      }),
    );
  });

  it('only spaces added: nothing to change', async () => {
    await openForm();
    await userEvent.type(description(1), '  ');
    await userEvent.click(save());
    expect(screen.getByRole('status')).toHaveTextContent('Nothing to change');
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
  });

  it('allergies ticked on a requirement are sent', async () => {
    await openForm();
    await userEvent.click(screen.getAllByRole('checkbox', { name: 'Allergies' })[1]);
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, {
      requirements: [
        { hasAllergies: true, description: '1 peanut allergy' },
        { hasAllergies: true, description: '2 vegetarians' },
      ],
    }));
  });

  it('every requirement removed: an empty list is sent', async () => {
    await openForm();
    await userEvent.click(screen.getByRole('button', { name: 'Remove requirement 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove requirement 1' }));
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, { requirements: [] }));
  });

  it('a requirement without description: nothing sent, the focus on it', async () => {
    await openForm(changeUrl(102));
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await userEvent.click(save());
    await waitFor(() => expect(description(1)).toHaveFocus());
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
  });
});

describe('C6 – another slot (PO #60: the time slot can be changed)', () => {
  it('another slot of the day: slotId is sent; the page of the new slot says where it moved from', async () => {
    vi.mocked(staffApi.changeStaffBooking).mockResolvedValue({
      ...MARCO_BOOKING, slot: SUMMARY_OF({ slot: LUNCH }), tables: [{ slotTableId: 12, tableName: 'T2', seats: 5 }],
    });
    await openForm();
    await userEvent.selectOptions(time(), 'Lunch, 12:00 – 14:00');
    await waitFor(() => expect(staffApi.getSlotBookings).toHaveBeenCalledWith(4));
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, { slotId: 4 }));

    expect(await screen.findByRole('heading', { level: 1, name: /Lunch · Thu 5 Nov 2026/ })).toBeInTheDocument();
    await slotPageNotice('Moved from Thu 5 Nov 2026, Dinner to Thu 5 Nov 2026, Lunch. '
      + 'Marco Rossi was emailed about the reservation change. Tables: T2: 5.');
  });

  it('a party too big for the new slot: an error on the field, nothing sent', async () => {
    await openForm();
    await setPeople(10); // fits in the dinner with its own seats, and in the lunch (10 free)
    await userEvent.selectOptions(time(), 'Lunch, 12:00 – 14:00');
    await waitFor(() => expect(staffApi.getSlotBookings).toHaveBeenCalledWith(4));
    expect(people()).not.toHaveAttribute('aria-invalid');
    await setPeople(11);
    expect(people()).toHaveAccessibleDescription(/Not enough seats available for this party\./);
    await userEvent.click(save());
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
  });

  it('while the new slot is loading nothing is sent', async () => {
    let answer;
    await openForm();
    vi.mocked(staffApi.getSlotBookings).mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await userEvent.selectOptions(time(), 'Lunch, 12:00 – 14:00');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a slot with enough free seats.');
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
    answer({ slot: LUNCH, bookings: [] });
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, { slotId: 4 }));
  });

  it('an older answer for a slot no longer chosen is ignored', async () => {
    let lunch;
    let supperRefusal;
    await openForm();
    vi.mocked(staffApi.getSlotBookings)
      .mockReturnValueOnce(new Promise((resolve) => { lunch = resolve; }))
      .mockReturnValueOnce(new Promise((_resolve, reject) => { supperRefusal = reject; }));
    await userEvent.selectOptions(time(), 'Lunch, 12:00 – 14:00');
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: TODAY } });
    await waitFor(() => expect(within(time()).getAllByRole('option')).toHaveLength(3));
    await userEvent.selectOptions(time(), 'Supper, 19:00 – 20:30');
    await userEvent.selectOptions(time(), 'Choose a time');
    lunch({ slot: LUNCH, bookings: [] });
    supperRefusal(new ApiError(404, 'Slot not found'));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(screen.queryByText('Slot not found')).not.toBeInTheDocument();
    expect(time()).toHaveValue('');
  });

  it('the new slot cannot be read: its error, nothing sent', async () => {
    await openForm();
    vi.mocked(staffApi.getSlotBookings).mockRejectedValueOnce(new ApiError(404, 'Slot not found'));
    await userEvent.selectOptions(time(), 'Lunch, 12:00 – 14:00');
    expect(await screen.findByText('Slot not found')).toBeInTheDocument();
    await userEvent.click(save());
    // The error is also shown above the form, with the focus.
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
  });

  it('another day: the time is chosen again; a started slot cannot be chosen', async () => {
    await openForm();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: TODAY } });
    await waitFor(() => expect(within(time()).getAllByRole('option')).toHaveLength(3));
    expect(time()).toHaveValue('');
    expect(within(time()).getByRole('option', { name: 'Breakfast, 08:00 – 09:30 – started' })).toBeDisabled();
    await userEvent.click(save());
    expect(time()).toHaveAccessibleDescription(/Choose a time\./);
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();

    await userEvent.selectOptions(time(), 'Supper, 19:00 – 20:30');
    await waitFor(() => expect(staffApi.getSlotBookings).toHaveBeenCalledWith(8));
    await userEvent.click(save());
    await waitFor(() => expect(staffApi.changeStaffBooking).toHaveBeenCalledWith(101, { slotId: 8 }));
  });
});

describe('C7 – cancel', () => {
  it('"Cancel" goes back to the slot page and saves nothing', async () => {
    await openForm();
    await setPeople(6);
    const cancel = screen.getByRole('link', { name: 'Cancel' });
    expect(cancel).toHaveAttribute('href', SLOT_PAGE);
    await userEvent.click(cancel);
    expect(await screen.findByRole('heading', { level: 1, name: /Dinner · Thu 5 Nov 2026/ })).toBeInTheDocument();
    expect(staffApi.changeStaffBooking).not.toHaveBeenCalled();
  });
});
