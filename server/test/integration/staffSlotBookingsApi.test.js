// MH-13 BT2 – integration tests of the staff slot page and of the staff change of a reservation, written from MH-13,
// the PO answers (SE2-Polito/AY26-27-Mountain-Hut#48, #60) and docs/openapi.yaml 0.4.1. Real app, real SQLite
// (temporary DB from setupTestDb.js), real sessions, the test mailbox (/api/test/emails); bookings written through
// the DAO when a test needs exact tables; the clock is fixed.
//
//   GET   /api/staff/slots/{id}/bookings   employee and warden (hikers 403 "Staff only"): SlotBookings
//   PATCH /api/staff/bookings/{id}         employee and warden: the MH-06 change for any hiker, until the slot starts
//   No staff endpoint deletes a booking (only the warden, MH-15, PO #60).
// The rules one by one are in test/unit/staff/staffSlotBookingService.test.js.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import * as bookingDao from '../../src/dao/bookingDao.js';
import { getDb } from '../../src/dao/db.js';
import * as userDao from '../../src/dao/userDao.js';
import { booked, clearDb, createSlot, loggedIn } from '../helpers/bookingApi.js';
import { useFixedClock } from '../helpers/fixedClock.js';

// "Now": Monday 2 Nov 2026, 10:00 in the hut.
const TODAY = '2026-11-02';
const TOMORROW = '2026-11-03';
const NEXT_WEEK = '2026-11-09';
useFixedClock(`${TODAY}T10:00`);

const app = createApp();
const CHANGED = 'Your booking at the mountain hut has been changed';
const page = (agent, slotId) => agent.get(`/api/staff/slots/${slotId}/bookings`);
const change = (agent, id, body) => agent.patch(`/api/staff/bookings/${id}`).send(body);
const seatsOf = ({ tables }) =>
  tables
    .map(({ tableName, seats }) => `${tableName}:${seats}`)
    .sort()
    .join('+');
const mailbox = async () => (await request(app).get('/api/test/emails')).body;

function expectError(res, status, message) {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error: message ?? expect.any(String) });
}

/** A confirmed booking written with the DAO, seated as given: { T1: 4 }. */
async function storedBooking(hikerId, slot, seats, createdAt = '2026-11-01T09:00:00.000Z') {
  const tables = Object.entries(seats).map(([name, count]) => ({
    slotTableId: slot.tables.find((table) => table.name === name).id,
    seats: count,
  }));
  const partySize = tables.reduce((sum, { seats: count }) => sum + count, 0);
  return bookingDao.create(await getDb(), { slotId: slot.id, hikerId, partySize, createdAt, tables });
}

const staff = async (role = 'employee') => (await loggedIn(app, role)).agent;

beforeEach(async () => {
  await clearDb();
  await request(app).delete('/api/test/emails');
});

// ---------------------------------------------------------------- rights

describe('MH-13 staff endpoints – who can use them', () => {
  it('answers 401 to a guest on both endpoints', async () => {
    const dinner = await createSlot({ date: TOMORROW });
    expectError(await request(app).get(`/api/staff/slots/${dinner.id}/bookings`), 401);
    expectError(await request(app).patch('/api/staff/bookings/1').send({ partySize: 2 }), 401);
  });

  it('answers 403 "Staff only" to a hiker, also for the hiker\'s own booking, and changes nothing', async () => {
    const dinner = await createSlot({ date: NEXT_WEEK });
    const { agent } = await loggedIn(app, 'hiker');
    const mine = await booked(agent, dinner.id, 2);

    expectError(await page(agent, dinner.id), 403, 'Staff only');
    expectError(await change(agent, mine.id, { partySize: 3 }), 403, 'Staff only');
    expect((await bookingDao.findById(await getDb(), mine.id)).partySize).toBe(2);
  });

  it.each(['employee', 'warden'])('lets the %s read the slot page and change a reservation', async (role) => {
    const dinner = await createSlot({ date: TOMORROW });
    const { user } = await loggedIn(app, 'hiker');
    const saved = await storedBooking(user.id, dinner, { T1: 2 });
    const agent = await staff(role);

    expect((await page(agent, dinner.id)).status).toBe(200);
    const res = await change(agent, saved.id, { partySize: 3 });
    expect(res.status).toBe(200);
    expect(res.body.partySize).toBe(3);
  });

  it('has no staff endpoint that deletes a booking (only the warden, MH-15)', async () => {
    const dinner = await createSlot({ date: TOMORROW });
    const { user } = await loggedIn(app, 'hiker');
    const saved = await storedBooking(user.id, dinner, { T1: 2 });

    for (const role of ['employee', 'warden']) {
      const res = await (await staff(role)).delete(`/api/staff/bookings/${saved.id}`);
      expectError(res, 404, `No API endpoint for DELETE /api/staff/bookings/${saved.id}`);
    }
    expect((await bookingDao.findById(await getDb(), saved.id)).status).toBe('confirmed');
  });
});

// ---------------------------------------------------------------- GET

describe('GET /api/staff/slots/{id}/bookings', () => {
  it('answers the slot with its occupancy and its confirmed reservations, oldest first, with the hikers', async () => {
    const dinner = await createSlot({ date: TOMORROW, seats: [4, 6] });
    const { user: anna } = await loggedIn(app, 'hiker', { firstName: 'Anna', lastName: 'Bianchi' });
    const giorgio = await userDao.create(await getDb(), {
      firstName: 'Giorgio',
      phone: '+393336789000',
      role: 'hiker',
    });
    const second = await storedBooking(anna.id, dinner, { T2: 5 }, '2026-11-01T12:00:00.000Z');
    const first = await storedBooking(giorgio.id, dinner, { T1: 2 }, '2026-10-31T12:00:00.000Z');

    const res = await page(await staff(), dinner.id);

    expect(res.status).toBe(200);
    expect(res.body.slot).toMatchObject({ id: dinner.id, date: TOMORROW, past: false, bookedSeats: 7, freeSeats: 3 });
    expect(res.body.slot.tables.map(({ name, freeSeats }) => [name, freeSeats])).toEqual([
      ['T1', 2],
      ['T2', 1],
    ]);
    expect(res.body.bookings.map(({ id }) => id)).toEqual([first.id, second.id]);
    expect(res.body.bookings[0]).toMatchObject({
      partySize: 2,
      status: 'confirmed',
      requirements: [],
      hiker: { id: giorgio.id, firstName: 'Giorgio', email: null, phone: '+393336789000', temporary: true },
    });
    expect(res.body.bookings[1].hiker).toMatchObject({ firstName: 'Anna', lastName: 'Bianchi', temporary: false });
  });

  it('answers a started slot too, marked past', async () => {
    const lunch = await createSlot({ date: TODAY, startTime: '09:30', label: 'Breakfast' });
    const res = await page(await staff(), lunch.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ slot: { past: true }, bookings: [] });
  });

  it.each(['0', '-1', 'abc', '1.5', '99999999999999999999'])('answers 400 for the id "%s"', async (id) => {
    expectError(await page(await staff(), id), 400, 'id must be a positive integer');
  });

  it('answers 404 for an unknown slot', async () => {
    expectError(await page(await staff(), 999_999), 404, 'Slot not found');
  });
});

// ---------------------------------------------------------------- PATCH

describe('PATCH /api/staff/bookings/{id}', () => {
  it('changes party size and requirements; answers the StaffSlotBooking; the hiker gets the email', async () => {
    const dinner = await createSlot({ date: TOMORROW, seats: [4, 6] });
    const { user } = await loggedIn(app, 'hiker', { firstName: 'Marco', lastName: 'Rossi' });
    const saved = await storedBooking(user.id, dinner, { T1: 4 });
    const requirements = [{ hasAllergies: true, description: '1 shellfish allergy' }];

    const res = await change(await staff(), saved.id, { partySize: 6, requirements });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: saved.id,
      slot: expect.objectContaining({ id: dinner.id, date: TOMORROW }),
      partySize: 6,
      tables: [expect.objectContaining({ tableName: 'T2', seats: 6 })],
      requirements,
      status: 'confirmed',
      createdAt: '2026-11-01T09:00:00.000Z',
      hiker: { id: user.id, firstName: 'Marco', lastName: 'Rossi', email: user.email, phone: null, temporary: false },
    });
    // The slot page reads the same booking.
    expect((await page(await staff(), dinner.id)).body.bookings).toEqual([res.body]);
    expect((await mailbox()).map(({ to, subject }) => [to, subject])).toEqual([[user.email, CHANGED]]);
  });

  it('moves a reservation to another slot: it leaves the old slot page and appears in the new one', async () => {
    const dinner = await createSlot({ date: TOMORROW });
    const lunch = await createSlot({ date: NEXT_WEEK, startTime: '12:00', label: 'Lunch' });
    const { user } = await loggedIn(app, 'hiker');
    const saved = await storedBooking(user.id, dinner, { T1: 3 });
    const agent = await staff();

    const res = await change(agent, saved.id, { slotId: lunch.id });

    expect(res.status).toBe(200);
    expect(res.body.slot).toMatchObject({ id: lunch.id, date: NEXT_WEEK, label: 'Lunch' });
    expect((await page(agent, dinner.id)).body).toMatchObject({ slot: { bookedSeats: 0 }, bookings: [] });
    expect((await page(agent, lunch.id)).body.bookings.map(({ id }) => id)).toEqual([saved.id]);
    expect(await mailbox()).toHaveLength(1);
  });

  it('works where the hiker\'s own change is refused: within 48 hours, until the slot starts', async () => {
    const tonight = await createSlot({ date: TODAY, startTime: '19:00' });
    const { agent: hikerAgent, user } = await loggedIn(app, 'hiker');
    const saved = await storedBooking(user.id, tonight, { T1: 2 });

    expect((await hikerAgent.patch(`/api/bookings/${saved.id}`).send({ partySize: 3 })).status).toBe(400);
    const res = await change(await staff(), saved.id, { partySize: 3 });
    expect(res.status).toBe(200);
    expect(res.body.partySize).toBe(3);
  });

  it('one transaction: 409 when the party does not fit, and the booking, the slot and the mailbox stay as they were',
    async () => {
      const dinner = await createSlot({ date: TOMORROW, seats: [4, 6] });
      const { user } = await loggedIn(app, 'hiker');
      const other = await loggedIn(app, 'hiker');
      const saved = await storedBooking(user.id, dinner, { T1: 4 });
      await storedBooking(other.user.id, dinner, { T2: 6 });
      const agent = await staff();
      const before = (await page(agent, dinner.id)).body;

      const res = await change(agent, saved.id, {
        partySize: 5,
        requirements: [{ hasAllergies: false, description: '1 vegan' }],
      });

      expectError(res, 409, 'Not enough seats available for this party');
      expect((await page(agent, dinner.id)).body).toEqual(before);
      expect(await mailbox()).toEqual([]);
    });

  it('two staff members changing at the same moment for the last seats: one 200, one 409, never overbooked',
    async () => {
      const dinner = await createSlot({ date: TOMORROW, seats: [4, 4] });
      const first = await storedBooking((await loggedIn(app, 'hiker')).user.id, dinner, { T1: 2 });
      const second = await storedBooking((await loggedIn(app, 'hiker')).user.id, dinner, { T2: 2 });
      const [employee, warden] = [await staff('employee'), await staff('warden')];

      const answers = await Promise.all([
        change(employee, first.id, { partySize: 4 }),
        change(warden, second.id, { partySize: 4 }),
      ]);
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 200]); // each fits at its own table

      const third = await Promise.all([
        change(employee, first.id, { partySize: 6 }),
        change(warden, second.id, { partySize: 6 }),
      ]);
      expect(third.map(({ status }) => status)).toEqual([409, 409]); // 8 seats in all: no room for 6 + 4

      const after = (await page(employee, dinner.id)).body;
      expect(after.slot).toMatchObject({ bookedSeats: 8, freeSeats: 0 });
      expect(after.bookings.map(seatsOf).sort()).toEqual(['T1:4', 'T2:4']);
    });

  it('the last free seats go to one change only when two staff members ask for them at once', async () => {
    const dinner = await createSlot({ date: TOMORROW, seats: [4, 4] });
    const a = await storedBooking((await loggedIn(app, 'hiker')).user.id, dinner, { T1: 2 });
    const b = await storedBooking((await loggedIn(app, 'hiker')).user.id, dinner, { T1: 2 });
    const [employee, warden] = [await staff('employee'), await staff('warden')];

    // Each wants 6: possible for one of them only (its own 2 + the 4 of T2).
    const answers = await Promise.all([
      change(employee, a.id, { partySize: 6 }),
      change(warden, b.id, { partySize: 6 }),
    ]);

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const after = (await page(employee, dinner.id)).body;
    expect(after.slot).toMatchObject({ bookedSeats: 8, freeSeats: 0 });
    expect(after.bookings.map(({ partySize }) => partySize).sort()).toEqual([2, 6]);
  });

  it('emails nobody for a temporary hiker', async () => {
    const dinner = await createSlot({ date: TOMORROW });
    const giorgio = await userDao.create(await getDb(), { firstName: 'Giorgio', role: 'hiker' });
    const saved = await storedBooking(giorgio.id, dinner, { T1: 2 });

    const res = await change(await staff(), saved.id, { partySize: 1 });
    expect(res.status).toBe(200);
    expect(res.body.hiker).toMatchObject({ temporary: true, email: null });
    expect(await mailbox()).toEqual([]);
  });

  it.each([
    ['the id "abc"', 'abc', { partySize: 2 }, 400, 'id must be a positive integer'],
    ['an empty body', 'ID', {}, 400, 'Nothing to change'],
    ['party size 0', 'ID', { partySize: 0 }, 400, 'slotId and partySize must be positive integers'],
    ['an unknown booking', '999999', { partySize: 2 }, 404, 'Booking not found'],
    ['an unknown new slot', 'ID', { slotId: 999_999 }, 404, 'Slot not found'],
  ])('answers the contract error for %s', async (_case, id, body, status, message) => {
    const dinner = await createSlot({ date: TOMORROW });
    const saved = await storedBooking((await loggedIn(app, 'hiker')).user.id, dinner, { T1: 2 });
    expectError(await change(await staff(), id === 'ID' ? saved.id : id, body), status, message);
    expect(await mailbox()).toEqual([]);
  });

  it('answers 400 for a slot that has started, and for a new slot that is closed or has started', async () => {
    const started = await createSlot({ date: TODAY, startTime: '10:00', label: 'Brunch' });
    const dinner = await createSlot({ date: TOMORROW });
    const closed = await createSlot({ date: NEXT_WEEK, status: 'closed' });
    const late = await storedBooking((await loggedIn(app, 'hiker')).user.id, started, { T1: 2 });
    const saved = await storedBooking((await loggedIn(app, 'hiker')).user.id, dinner, { T1: 2 });
    const agent = await staff();

    const tooLate = 'Bookings can be changed only until the slot starts';
    expectError(await change(agent, late.id, { partySize: 3 }), 400, tooLate);
    expectError(await change(agent, saved.id, { slotId: closed.id }), 400, 'This slot is closed');
    expectError(await change(agent, saved.id, { slotId: started.id }), 400, 'This slot has already started');
  });

  it('answers 409 when the hiker already has a booking in the new slot', async () => {
    const dinner = await createSlot({ date: TOMORROW });
    const lunch = await createSlot({ date: NEXT_WEEK });
    const { user } = await loggedIn(app, 'hiker');
    const saved = await storedBooking(user.id, dinner, { T1: 2 });
    await storedBooking(user.id, lunch, { T1: 2 });

    expectError(await change(await staff(), saved.id, { slotId: lunch.id }), 409,
      'This hiker already has a booking for this slot');
  });
});
