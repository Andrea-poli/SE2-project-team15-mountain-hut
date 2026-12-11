import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  booked,
  clearDb,
  createSlot,
  loggedIn,
} from '../helpers/bookingApi.js';
import { useFixedClock } from '../helpers/fixedClock.js';

const TOMORROW = '2026-11-03';
useFixedClock('2026-11-02T10:00');

const app = createApp();
let employee;

const listSlots = () => employee.get('/api/slots').query({ from: TOMORROW, to: TOMORROW });
const getAvailability = (slotId, partySize) =>
  request(app).get(`/api/public/slots/${slotId}/availability`).query({ partySize });
const cancel = (agent, bookingId) => agent.post(`/api/bookings/${bookingId}/cancel`);

beforeEach(async () => {
  await clearDb();
  employee = (await loggedIn(app, 'employee')).agent;
});

describe('GET /api/slots occupancy', () => {
  it('counts several bookings on several tables and sums occupancy per slot', async () => {
    const dinner = await createSlot({ date: TOMORROW });
    const lunch = await createSlot({
      date: TOMORROW,
      startTime: '12:00',
      endTime: '14:00',
      label: 'Lunch',
      seats: [2, 3],
    });
    const firstHiker = await loggedIn(app);
    const secondHiker = await loggedIn(app);
    const thirdHiker = await loggedIn(app);

    const splitParty = await booked(firstHiker.agent, dinner.id, 8);
    expect(splitParty.tables.map(({ tableName, seats }) => `${tableName}:${seats}`)).toEqual(['T1:4', 'T2:4']);
    await booked(secondHiker.agent, dinner.id, 2);
    await booked(thirdHiker.agent, lunch.id, 5);

    const response = await listSlots();
    expect(response.status).toBe(200);
    const slots = Object.fromEntries(response.body.map((slot) => [slot.id, slot]));
    expect(slots[dinner.id]).toMatchObject({
      bookedSeats: 10,
      freeSeats: 4,
      tables: [
        { name: 'T1', seats: 4, bookedSeats: 4, freeSeats: 0 },
        { name: 'T2', seats: 4, bookedSeats: 4, freeSeats: 0 },
        { name: 'T3', seats: 6, bookedSeats: 2, freeSeats: 4 },
      ],
    });
    expect(slots[lunch.id]).toMatchObject({
      bookedSeats: 5,
      freeSeats: 0,
      tables: [
        { name: 'T1', seats: 2, bookedSeats: 2, freeSeats: 0 },
        { name: 'T2', seats: 3, bookedSeats: 3, freeSeats: 0 },
      ],
    });
    for (const slot of Object.values(slots)) {
      expect(slot.bookedSeats).toBe(slot.tables.reduce((sum, table) => sum + table.bookedSeats, 0));
      expect(slot.freeSeats).toBe(slot.tables.reduce((sum, table) => sum + table.freeSeats, 0));
    }
  });

  it('excludes a cancelled booking from table and slot counts', async () => {
    const slot = await createSlot({ date: TOMORROW, seats: [4, 4] });
    const firstHiker = await loggedIn(app);
    const secondHiker = await loggedIn(app);
    const cancelled = await booked(firstHiker.agent, slot.id, 4);
    await booked(secondHiker.agent, slot.id, 2);

    expect((await cancel(firstHiker.agent, cancelled.id)).status).toBe(200);

    const response = await listSlots();
    const [answer] = response.body;
    expect(answer).toMatchObject({
      id: slot.id,
      bookedSeats: 2,
      freeSeats: 6,
      tables: [
        { name: 'T1', seats: 4, bookedSeats: 0, freeSeats: 4 },
        { name: 'T2', seats: 4, bookedSeats: 2, freeSeats: 2 },
      ],
    });
  });

  it('makes the only booking’s table empty when that booking is cancelled', async () => {
    const slot = await createSlot({ date: TOMORROW, seats: [4] });
    const hiker = await loggedIn(app);
    const booking = await booked(hiker.agent, slot.id, 4);

    expect((await cancel(hiker.agent, booking.id)).status).toBe(200);

    const [answer] = (await listSlots()).body;
    expect(answer).toMatchObject({
      bookedSeats: 0,
      freeSeats: 4,
      tables: [{ name: 'T1', seats: 4, bookedSeats: 0, freeSeats: 4 }],
    });
  });

  it('allows another booking to use exactly the seats freed by cancellation', async () => {
    const slot = await createSlot({ date: TOMORROW, seats: [4] });
    const firstHiker = await loggedIn(app);
    const nextHiker = await loggedIn(app);
    const booking = await booked(firstHiker.agent, slot.id, 4);
    expect((await nextHiker.agent.post('/api/bookings').send({ slotId: slot.id, partySize: 4 })).status).toBe(409);

    expect((await cancel(firstHiker.agent, booking.id)).status).toBe(200);
    await booked(nextHiker.agent, slot.id, 4);

    const [answer] = (await listSlots()).body;
    expect(answer).toMatchObject({
      bookedSeats: 4,
      freeSeats: 0,
      tables: [{ name: 'T1', seats: 4, bookedSeats: 4, freeSeats: 0 }],
    });
  });

  it('uses the same remaining seats for availability, booking allocation, and slot counts', async () => {
    const slot = await createSlot({ date: TOMORROW, seats: [4, 6] });
    const firstHiker = await loggedIn(app);
    const nextHiker = await loggedIn(app);
    const firstBooking = await booked(firstHiker.agent, slot.id, 3);
    expect(firstBooking.tables.map(({ tableName, seats }) => `${tableName}:${seats}`)).toEqual(['T1:3']);

    const [before] = (await listSlots()).body;
    expect(before).toMatchObject({
      bookedSeats: 3,
      freeSeats: 7,
      tables: [
        { name: 'T1', seats: 4, bookedSeats: 3, freeSeats: 1 },
        { name: 'T2', seats: 6, bookedSeats: 0, freeSeats: 6 },
      ],
    });

    const availability = await getAvailability(slot.id, 7);
    expect(availability.body).toEqual({
      available: true,
      split: [
        { slotTableId: slot.tables[0].id, tableName: 'T1', seats: 1 },
        { slotTableId: slot.tables[1].id, tableName: 'T2', seats: 6 },
      ],
    });

    const nextBooking = await booked(nextHiker.agent, slot.id, 7);
    expect(nextBooking.tables.map(({ slotTableId, tableName, seats }) => ({ slotTableId, tableName, seats })))
      .toEqual(availability.body.split);
    const [after] = (await listSlots()).body;
    expect(after).toMatchObject({
      bookedSeats: 10,
      freeSeats: 0,
      tables: [
        { name: 'T1', seats: 4, bookedSeats: 4, freeSeats: 0 },
        { name: 'T2', seats: 6, bookedSeats: 6, freeSeats: 0 },
      ],
    });
  });
});
