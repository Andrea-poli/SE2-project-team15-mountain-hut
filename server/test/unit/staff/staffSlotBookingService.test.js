// MH-13 BT1 – unit tests of the staff slot page and of the staff change of a reservation
// (services/staffSlotBookingService.js), written from MH-13, the PO answers (SE2-Polito/AY26-27-Mountain-Hut#48:
// a change is a new booking; #60: the time slot can be changed, until the slot starts, no extra seats or tables,
// every change emailed, no manual moves across the tables) and docs/openapi.yaml 0.4.1 (listSlotBookings,
// changeStaffBooking, SlotBookings, StaffSlotBooking, BookingChange). Real SQLite (temporary DB of setupTestDb.js),
// clock fixed, emails captured (NODE_ENV=test). The HTTP side is in test/integration/staffSlotBookingsApi.test.js.
//
//   L1 A slot with its occupancy (MH-12) and tables in name order, and its confirmed bookings only, oldest first,
//      each with its hiker (temporary too), seats per table and requirements; started slots too (past: true).
//   C1 The staff change slot, party size and/or requirements of the booking of any hiker; what is not sent stays.
//   C2 Re-seated as a new booking with the allocation rule (PO #48): the own seats count as free, the tables may
//      change; no extra seats or tables: 409 when the party does not fit, and the booking stays exactly as it was.
//   C3 Until the slot starts (no 48-hour window, no 2-hour rule); the new slot must exist, be open, not have started
//      and have no other booking of the same hiker. Cancelled bookings cannot be changed.
//   C4 One "booking changed" email to the hiker after the change; none for a temporary hiker or a refused change;
//      a failed email does not undo the change.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as bookingDao from '../../../src/dao/bookingDao.js';
import { getDb } from '../../../src/dao/db.js';
import * as slotDao from '../../../src/dao/slotDao.js';
import * as userDao from '../../../src/dao/userDao.js';
import { capturedEmails, clearCapturedEmails, setTransport } from '../../../src/notifications/mailer.js';
import { bookingChangedEmail } from '../../../src/notifications/templates/bookingConfirmed.js';
import { changeStaffBooking, listSlotBookings } from '../../../src/services/staffSlotBookingService.js';
import { clearDb } from '../../helpers/bookingApi.js';
import { useFixedClock } from '../../helpers/fixedClock.js';

// "Now": Monday 2 Nov 2026, 10:00 in the hut.
const TODAY = '2026-11-02';
const TOMORROW = '2026-11-03';
const NEXT_WEEK = '2026-11-09';
useFixedClock(`${TODAY}T10:00`);

const ERR = {
  slotNotFound: 'Slot not found',
  bookingNotFound: 'Booking not found',
  nothing: 'Nothing to change',
  invalid: 'slotId and partySize must be positive integers',
  cancelled: 'A cancelled booking cannot be changed',
  tooLate: 'Bookings can be changed only until the slot starts',
  closed: 'This slot is closed',
  started: 'This slot has already started',
  seats: 'Not enough seats available for this party',
  alreadyBooked: 'This hiker already has a booking for this slot',
};
const CHANGED = 'Your booking at the mountain hut has been changed';

let db;
let n = 0;

/** A slot on `date` (default tomorrow); seats = table sizes, names T1, T2, … unless `names` are given. */
function slot({ date = TOMORROW, startTime = '19:00', label = 'Dinner', status = 'open', seats = [4, 6], names } = {}) {
  return slotDao.create(db, {
    date,
    startTime,
    endTime: '20:30',
    label,
    status,
    tables: seats.map((size, i) => ({ name: names?.[i] ?? `T${i + 1}`, seats: size })),
  });
}

function hiker(fields = {}) {
  n += 1;
  return userDao.create(db, {
    email: `hiker-${n}@example.com`,
    firstName: `Hiker${n}`,
    lastName: 'Rossi',
    phone: '+393331234567',
    role: 'hiker',
    ...fields,
  });
}
const temporaryHiker = () => userDao.create(db, { firstName: 'Giorgio', phone: '+393336789000', role: 'hiker' });

/** A confirmed booking of `who` in `at`, seated as given: { T1: 4 } (table names of the slot). */
async function booking(who, at, seats, { createdAt = '2026-11-01T09:00:00.000Z', status, requirements } = {}) {
  const tables = Object.entries(seats).map(([name, count]) => ({
    slotTableId: at.tables.find((table) => table.name === name).id,
    seats: count,
  }));
  const partySize = tables.reduce((sum, { seats: count }) => sum + count, 0);
  const saved = await bookingDao.create(db, { slotId: at.id, hikerId: who.id, partySize, status, createdAt, tables });
  if (requirements) await bookingDao.saveRequirements(db, saved.id, requirements);
  return saved;
}

/** The seats of a booking as "T1:2+T2:4", in table name order. */
const seatsOf = ({ tables }) =>
  tables
    .map(({ tableName, seats }) => `${tableName}:${seats}`)
    .sort()
    .join('+');
const stored = (id) => bookingDao.findById(db, id);
const freeSeats = async (slotId) => (await listSlotBookings(slotId)).slot.freeSeats;

/** The error a call throws, with its status and message. */
async function failure(promise) {
  const err = await promise.then(
    () => null,
    (error) => error,
  );
  expect(err, 'expected the call to be refused').not.toBeNull();
  return { status: err.status, message: err.message };
}

beforeEach(async () => {
  db = await getDb();
  await clearDb();
  clearCapturedEmails();
});

afterEach(() => {
  setTransport(null);
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- L1

describe('listSlotBookings – the slot page (L1)', () => {
  it('gives the slot with its occupancy and tables, and each confirmed booking with its hiker', async () => {
    const dinner = await slot({ seats: [4, 6] });
    const anna = await hiker({ firstName: 'Anna', lastName: 'Bianchi', phone: '+393471112222' });
    const requirements = [
      { hasAllergies: true, description: '1 peanut allergy' },
      { hasAllergies: false, description: '2 vegetarians' },
    ];
    const saved = await booking(anna, dinner, { T2: 5 }, { requirements });

    const { slot: answerSlot, bookings } = await listSlotBookings(dinner.id);

    expect(answerSlot).toMatchObject({
      id: dinner.id,
      date: TOMORROW,
      startTime: '19:00',
      endTime: '20:30',
      label: 'Dinner',
      status: 'open',
      past: false,
      bookedSeats: 5,
      freeSeats: 5,
    });
    expect(answerSlot.tables.map(({ name, seats, bookedSeats, freeSeats: free }) => [name, seats, bookedSeats, free]))
      .toEqual([
        ['T1', 4, 0, 4],
        ['T2', 6, 5, 1],
      ]);
    expect(bookings).toEqual([
      {
        id: saved.id,
        slot: expect.objectContaining({ id: dinner.id, date: TOMORROW, startTime: '19:00', label: 'Dinner' }),
        partySize: 5,
        tables: [expect.objectContaining({ tableName: 'T2', seats: 5 })],
        requirements,
        status: 'confirmed',
        createdAt: '2026-11-01T09:00:00.000Z',
        hiker: {
          id: anna.id,
          firstName: 'Anna',
          lastName: 'Bianchi',
          email: anna.email,
          phone: '+393471112222',
          temporary: false,
        },
      },
    ]);
  });

  it('lists only the confirmed bookings, oldest first (then by id), temporary hikers too', async () => {
    const dinner = await slot({ seats: [4, 4, 6] });
    const late = await booking(await hiker(), dinner, { T1: 2 }, { createdAt: '2026-11-01T12:00:00.000Z' });
    const first = await booking(await hiker(), dinner, { T2: 3 }, { createdAt: '2026-10-30T08:00:00.000Z' });
    await booking(await hiker(), dinner, { T3: 6 }, { createdAt: '2026-10-29T08:00:00.000Z', status: 'cancelled' });
    const giorgio = await temporaryHiker();
    const sameTime = await booking(giorgio, dinner, { T3: 2 }, { createdAt: '2026-11-01T12:00:00.000Z' });

    const { slot: answerSlot, bookings } = await listSlotBookings(dinner.id);

    expect(bookings.map(({ id }) => id)).toEqual([first.id, late.id, sameTime.id]);
    expect(bookings.at(-1).hiker).toEqual({
      id: giorgio.id,
      firstName: 'Giorgio',
      lastName: null,
      email: null,
      phone: '+393336789000',
      temporary: true,
    });
    expect(answerSlot).toMatchObject({ bookedSeats: 7, freeSeats: 7 }); // the cancelled seats are free
  });

  it('gives a slot without bookings with an empty list and every seat free', async () => {
    const dinner = await slot({ seats: [4, 6] });
    expect(await listSlotBookings(dinner.id)).toMatchObject({ slot: { bookedSeats: 0, freeSeats: 10 }, bookings: [] });
  });

  it('lists the tables in name order, numbers as numbers: T2 before T10', async () => {
    const dinner = await slot({ seats: [4, 4, 4, 4], names: ['T10', 'Terrace', 'T2', 'T1'] });
    const { slot: answerSlot } = await listSlotBookings(dinner.id);
    expect(answerSlot.tables.map(({ name }) => name)).toEqual(['T1', 'T2', 'T10', 'Terrace']);
  });

  it.each([
    ['a slot that started at this minute', TODAY, '10:00'],
    ['a past slot', '2026-10-30', '19:00'],
  ])('gives %s too, marked past', async (_case, date, startTime) => {
    const started = await slot({ date, startTime });
    await booking(await hiker(), started, { T1: 2 });
    const answer = await listSlotBookings(started.id);
    expect(answer.slot.past).toBe(true);
    expect(answer.bookings).toHaveLength(1);
  });

  it('refuses an unknown slot (404)', async () => {
    expect(await failure(listSlotBookings(999_999))).toEqual({ status: 404, message: ERR.slotNotFound });
  });
});

// ---------------------------------------------------------------- C1, C2

describe('changeStaffBooking – what can change, and the seats (C1, C2)', () => {
  it('changes the party size of any hiker, re-seated as a new booking: another table if needed (PO #48)', async () => {
    const dinner = await slot({ seats: [4, 6] });
    const marco = await hiker({ firstName: 'Marco' });
    const requirements = [{ hasAllergies: false, description: 'x' }];
    const saved = await booking(marco, dinner, { T1: 4 }, { requirements });

    const answer = await changeStaffBooking(saved.id, { partySize: 6 });

    expect(answer).toMatchObject({ id: saved.id, partySize: 6, status: 'confirmed', slot: { id: dinner.id } });
    expect(seatsOf(answer)).toBe('T2:6'); // its own 4 seats at T1 count as free; one table first
    expect(answer.requirements).toEqual(requirements); // not sent: unchanged
    expect(answer.hiker).toMatchObject({ id: marco.id, firstName: 'Marco', temporary: false });
    expect(answer).not.toHaveProperty('hikerId');
    expect(seatsOf(await stored(saved.id))).toBe('T2:6');
    expect(await freeSeats(dinner.id)).toBe(4);
  });

  it('may use the seats the booking itself had: a party that grows into its own table and the free ones', async () => {
    const dinner = await slot({ seats: [4, 4, 6] });
    const saved = await booking(await hiker(), dinner, { T1: 4 });
    await booking(await hiker(), dinner, { T3: 6 });

    const answer = await changeStaffBooking(saved.id, { partySize: 8 });
    expect(seatsOf(answer)).toBe('T1:4+T2:4');
    expect(await freeSeats(dinner.id)).toBe(0);
  });

  it('a smaller party frees seats; the party stays at one table', async () => {
    const dinner = await slot({ seats: [4, 6] });
    const saved = await booking(await hiker(), dinner, { T2: 6 });

    const answer = await changeStaffBooking(saved.id, { partySize: 2 });
    expect(answer.partySize).toBe(2);
    expect(answer.tables).toHaveLength(1);
    expect(answer.tables[0].seats).toBe(2);
    expect(await freeSeats(dinner.id)).toBe(8);
  });

  it('moves a booking to another slot: its seats in the old slot are free again', async () => {
    const dinner = await slot({ seats: [4, 6] });
    const lunch = await slot({ date: NEXT_WEEK, startTime: '12:00', label: 'Lunch', seats: [4, 4] });
    const saved = await booking(await hiker(), dinner, { T2: 3 });

    const answer = await changeStaffBooking(saved.id, { slotId: lunch.id });

    expect(answer).toMatchObject({ partySize: 3, slot: { id: lunch.id, date: NEXT_WEEK, label: 'Lunch' } });
    expect(answer.tables.reduce((sum, { seats }) => sum + seats, 0)).toBe(3);
    expect(await listSlotBookings(dinner.id)).toMatchObject({ slot: { freeSeats: 10 }, bookings: [] });
    expect((await listSlotBookings(lunch.id)).bookings.map(({ id }) => id)).toEqual([saved.id]);
  });

  it('changes slot and party size together', async () => {
    const dinner = await slot();
    const lunch = await slot({ date: NEXT_WEEK, startTime: '12:00', seats: [8] });
    const saved = await booking(await hiker(), dinner, { T1: 2 });

    const answer = await changeStaffBooking(saved.id, { slotId: lunch.id, partySize: 7 });
    expect(answer).toMatchObject({ partySize: 7, slot: { id: lunch.id } });
    expect(seatsOf(answer)).toBe('T1:7');
  });

  it('replaces the whole list of requirements (trimmed), or empties it; party and slot stay', async () => {
    const dinner = await slot();
    const saved = await booking(await hiker(), dinner, { T1: 3 }, {
      requirements: [{ hasAllergies: false, description: '2 vegetarians' }],
    });

    const answer = await changeStaffBooking(saved.id, {
      requirements: [{ hasAllergies: true, description: '  1 gluten-free  ' }],
    });
    expect(answer).toMatchObject({ partySize: 3, slot: { id: dinner.id } });
    expect(answer.requirements).toEqual([{ hasAllergies: true, description: '1 gluten-free' }]);

    expect((await changeStaffBooking(saved.id, { requirements: [] })).requirements).toEqual([]);
    expect((await stored(saved.id)).requirements).toEqual([]);
  });

  it('changes the booking of a temporary hiker', async () => {
    const dinner = await slot();
    const saved = await booking(await temporaryHiker(), dinner, { T1: 2 });

    const answer = await changeStaffBooking(saved.id, { partySize: 3 });
    expect(answer).toMatchObject({ partySize: 3, hiker: { firstName: 'Giorgio', email: null, temporary: true } });
  });

  it('409 when the party does not fit; no extra seats: the booking stays exactly as it was', async () => {
    const dinner = await slot({ seats: [4, 6] });
    const requirements = [{ hasAllergies: true, description: '1 nut allergy' }];
    const saved = await booking(await hiker(), dinner, { T1: 4 }, { requirements });
    await booking(await hiker(), dinner, { T2: 6 });
    const before = await stored(saved.id);

    const refused = await failure(
      changeStaffBooking(saved.id, { partySize: 5, requirements: [{ hasAllergies: false, description: 'new' }] }),
    );

    expect(refused).toEqual({ status: 409, message: ERR.seats });
    expect(await stored(saved.id)).toEqual(before);
    expect(await freeSeats(dinner.id)).toBe(0);
  });

  it('409 when the party does not fit in the new slot; nothing moves', async () => {
    const dinner = await slot();
    const full = await slot({ date: NEXT_WEEK, seats: [4] });
    await booking(await hiker(), full, { T1: 2 });
    const saved = await booking(await hiker(), dinner, { T1: 3 });
    const before = await stored(saved.id);

    const refused = await failure(changeStaffBooking(saved.id, { slotId: full.id }));
    expect(refused).toEqual({ status: 409, message: ERR.seats });
    expect(await stored(saved.id)).toEqual(before);
    expect(await freeSeats(full.id)).toBe(2);
  });
});

// ---------------------------------------------------------------- C3

describe('changeStaffBooking – until the slot starts, and the new slot (C3)', () => {
  it('has no 48-hour window: a booking for tonight can be changed in the morning', async () => {
    const tonight = await slot({ date: TODAY, startTime: '19:00' });
    const saved = await booking(await hiker(), tonight, { T1: 2 });
    expect((await changeStaffBooking(saved.id, { partySize: 4 })).partySize).toBe(4);
  });

  it('accepts a change one minute before the start, and refuses it from the start on', async () => {
    const soon = await slot({ date: TODAY, startTime: '10:01' });
    const now = await slot({ date: TODAY, startTime: '10:00' });
    const ok = await booking(await hiker(), soon, { T1: 2 });
    const late = await booking(await hiker(), now, { T1: 2 });

    expect((await changeStaffBooking(ok.id, { partySize: 3 })).partySize).toBe(3);
    expect(await failure(changeStaffBooking(late.id, { partySize: 3 }))).toEqual({ status: 400, message: ERR.tooLate });
  });

  it('refuses a booking of a past slot, also to move it to a future one', async () => {
    const past = await slot({ date: '2026-10-30' });
    const future = await slot({ date: NEXT_WEEK });
    const saved = await booking(await hiker(), past, { T1: 2 });
    expect(await failure(changeStaffBooking(saved.id, { slotId: future.id }))).toEqual({
      status: 400,
      message: ERR.tooLate,
    });
  });

  it('accepts a new slot starting within 2 hours (no 2-hour rule for the staff)', async () => {
    const dinner = await slot();
    const soon = await slot({ date: TODAY, startTime: '11:00', label: 'Lunch' });
    const saved = await booking(await hiker(), dinner, { T1: 2 });
    expect((await changeStaffBooking(saved.id, { slotId: soon.id })).slot.id).toBe(soon.id);
  });

  it.each([
    ['started at this minute', { date: TODAY, startTime: '10:00' }, 400, ERR.started],
    ['in the past', { date: '2026-10-30' }, 400, ERR.started],
    ['closed', { date: NEXT_WEEK, status: 'closed' }, 400, ERR.closed],
  ])('refuses a new slot %s', async (_case, fields, status, message) => {
    const dinner = await slot();
    const other = await slot({ label: 'Other', ...fields });
    const saved = await booking(await hiker(), dinner, { T1: 2 });
    const before = await stored(saved.id);

    expect(await failure(changeStaffBooking(saved.id, { slotId: other.id }))).toEqual({ status, message });
    expect(await stored(saved.id)).toEqual(before);
  });

  it('refuses a new slot where the hiker already has a booking (409), one per hiker per slot', async () => {
    const dinner = await slot();
    const lunch = await slot({ date: NEXT_WEEK });
    const marco = await hiker();
    const saved = await booking(marco, dinner, { T1: 2 });
    await booking(marco, lunch, { T1: 2 });

    expect(await failure(changeStaffBooking(saved.id, { slotId: lunch.id }))).toEqual({
      status: 409,
      message: ERR.alreadyBooked,
    });
  });

  it('accepts a cancelled booking of the same hiker in the new slot (only confirmed ones count)', async () => {
    const dinner = await slot();
    const lunch = await slot({ date: NEXT_WEEK });
    const marco = await hiker();
    const saved = await booking(marco, dinner, { T1: 2 });
    await booking(marco, lunch, { T1: 2 }, { status: 'cancelled' });
    expect((await changeStaffBooking(saved.id, { slotId: lunch.id })).slot.id).toBe(lunch.id);
  });

  it('the database still refuses a second booking that slips past the check (409), and passes on other errors',
    async () => {
      const dinner = await slot();
      const lunch = await slot({ date: NEXT_WEEK });
      const marco = await hiker();
      const saved = await booking(marco, dinner, { T1: 2 });
      await booking(marco, lunch, { T1: 2 });
      const before = await stored(saved.id);
      vi.spyOn(bookingDao, 'hasConfirmedBooking').mockResolvedValue(false); // as if two changes ran at once

      const refused = await failure(changeStaffBooking(saved.id, { slotId: lunch.id }));
      expect(refused).toEqual({ status: 409, message: ERR.alreadyBooked });
      expect(await stored(saved.id)).toEqual(before);

      const diskError = new Error('disk I/O error');
      vi.spyOn(bookingDao, 'update').mockRejectedValueOnce(diskError);
      await expect(changeStaffBooking(saved.id, { partySize: 3 })).rejects.toBe(diskError);
      expect(await stored(saved.id)).toEqual(before);
      expect(capturedEmails()).toEqual([]);
    });

    it('keeps the booking in its own slot when slotId is the same slot', async () => {
    const dinner = await slot();
    const saved = await booking(await hiker(), dinner, { T1: 2 });
    expect(await changeStaffBooking(saved.id, { slotId: dinner.id, partySize: 3 })).toMatchObject({
      slot: { id: dinner.id },
      partySize: 3,
    });
  });

  it('refuses an unknown booking or new slot (404) and a cancelled booking (400)', async () => {
    const dinner = await slot();
    const saved = await booking(await hiker(), dinner, { T1: 2 });
    const cancelled = await booking(await hiker(), dinner, { T2: 2 }, { status: 'cancelled' });

    expect(await failure(changeStaffBooking(999_999, { partySize: 2 }))).toEqual({
      status: 404,
      message: ERR.bookingNotFound,
    });
    expect(await failure(changeStaffBooking(saved.id, { slotId: 999_999 }))).toEqual({
      status: 404,
      message: ERR.slotNotFound,
    });
    expect(await failure(changeStaffBooking(cancelled.id, { partySize: 2 }))).toEqual({
      status: 400,
      message: ERR.cancelled,
    });
  });

  it.each([
    ['an empty body', {}, ERR.nothing],
    ['no body', undefined, ERR.nothing],
    ['only unknown fields', { tables: [{ name: 'T2', seats: 2 }] }, ERR.nothing],
    ['party size 0', { partySize: 0 }, ERR.invalid],
    ['a party size in words', { partySize: 'four' }, ERR.invalid],
    ['a slot id of 1.5', { slotId: 1.5 }, ERR.invalid],
    ['requirements that are not a list', { requirements: 'vegan' }, null],
    ['a requirement with a blank description', { requirements: [{ hasAllergies: true, description: '  ' }] }, null],
  ])('refuses %s (400) before reading the booking', async (_case, body, message) => {
    const refused = await failure(changeStaffBooking(999_999, body));
    expect(refused.status).toBe(400);
    if (message) expect(refused.message).toBe(message);
  });
});

// ---------------------------------------------------------------- C4

describe('changeStaffBooking – the "booking changed" email (C4, PO #60)', () => {
  it('emails the hiker once after the change, with the booking as it is now', async () => {
    const dinner = await slot();
    const lunch = await slot({ date: NEXT_WEEK, startTime: '12:00', label: 'Lunch' });
    const anna = await hiker({ firstName: 'Anna' });
    const saved = await booking(anna, dinner, { T1: 2 });

    const { hiker: _hiker, ...changed } = await changeStaffBooking(saved.id, { slotId: lunch.id, partySize: 3 });

    const emails = capturedEmails();
    expect(emails.map(({ to, subject }) => [to, subject])).toEqual([[anna.email, CHANGED]]);
    // The MH-06 "booking changed" email of the booking as it is now: the new slot (lunch next week) and 3 people.
    expect(changed).toMatchObject({ partySize: 3, slot: { id: lunch.id } });
    expect(emails[0].text).toBe(bookingChangedEmail(changed, anna).text);
  });

  it('emails no one for a temporary hiker, or when the change is refused', async () => {
    const dinner = await slot({ seats: [4] });
    const temporary = await booking(await temporaryHiker(), dinner, { T1: 2 });
    const other = await booking(await hiker(), dinner, { T1: 2 });

    await changeStaffBooking(temporary.id, { partySize: 1 });
    await failure(changeStaffBooking(other.id, { partySize: 9 }));
    await failure(changeStaffBooking(other.id, {}));

    expect(capturedEmails()).toEqual([]);
  });

  it('keeps the change when the email cannot be sent, and logs the error', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    setTransport({ sendMail: vi.fn().mockRejectedValue(new Error('SMTP down')) });
    const dinner = await slot();
    const saved = await booking(await hiker(), dinner, { T1: 2 });

    expect((await changeStaffBooking(saved.id, { partySize: 3 })).partySize).toBe(3);
    expect((await stored(saved.id)).partySize).toBe(3);
    expect(logged).toHaveBeenCalled();
  });
});
