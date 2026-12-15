// MH-21 BT1 – integration tests of the active hikes of the staff, written from the story and docs/openapi.yaml
// 0.3.1 (team rule: tests come from the contract, before the code). Real app, real SQLite (temporary DB from
// setupTestDb.js), real sessions; the hikes are created through the DAO (a test can put a departure in the past),
// the clock is fixed.
//
//   GET /api/staff/hikes/active   employee and warden (hikers: 403 "Staff only"): every hike that has started and is
//                                 not completed, also after its expected return, with the hiker's contact details;
//                                 earliest expected return first, then departure, then id. Planned and cancelled
//                                 hikes are never included (PO issue #53: active from the planned departure time).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../../src/clock.js';
import { createApp } from '../../src/app.js';
import { getDb } from '../../src/dao/db.js';
import * as hikeDao from '../../src/dao/hikeDao.js';
import * as userDao from '../../src/dao/userDao.js';
import { clearDb, loggedIn } from '../helpers/bookingApi.js';
import { useFixedClock } from '../helpers/fixedClock.js';

// "Now" for every test: Monday 2 Nov 2026, 10:00 in the hut.
useFixedClock('2026-11-02T10:00');

const app = createApp();
const ACTIVE = '/api/staff/hikes/active';

/** A hiker of the hut (no login needed: the staff reads the hikes). */
async function hiker(fields = {}) {
  const db = await getDb();
  return userDao.create(db, {
    email: `hiker-${randomUUID()}@example.com`,
    firstName: 'Luca',
    lastName: 'Verdi',
    phone: '+39 333 123 4567',
    notes: 'Asthma, carries an inhaler',
    emergencyContact: 'Maria Verdi, +39 333 765 4321',
    role: 'hiker',
    ...fields,
  });
}

/** A hike of `owner`, completed at `completedAt` (ISO UTC) when given. Times are hut-local 'YYYY-MM-DDTHH:MM'. */
async function hike(owner, { completedAt = null, ...fields } = {}) {
  const db = await getDb();
  const saved = await hikeDao.create(db, {
    hikerId: owner.id,
    destination: 'Rifugio Quintino Sella',
    route: 'via the Chiaretto lake',
    passagePoints: 'Lago Chiaretto, Colle del Viso',
    departureAt: '2026-11-02T08:00',
    expectedReturnAt: '2026-11-02T16:00',
    createdAt: '2026-11-01T18:05:12.000Z',
    ...fields,
  });
  if (completedAt) await hikeDao.complete(db, saved.id, completedAt);
  return saved;
}

async function staff(role = 'employee') {
  return (await loggedIn(app, role)).agent;
}
const activeIds = async () => (await (await staff()).get(ACTIVE)).body.map(({ id }) => id);

function expectError(res, status, message) {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error: expect.any(String) });
  if (message) expect(res.body.error).toBe(message);
}

beforeEach(async () => {
  await clearDb();
});

describe('GET /api/staff/hikes/active – who can see it', () => {
  it('answers 401 to a guest', async () => {
    expectError(await request(app).get(ACTIVE), 401);
  });

  it('answers 403 "Staff only" to a hiker, also one who has an active hike', async () => {
    const { agent, user } = await loggedIn(app, 'hiker');
    await hike(user);

    expectError(await agent.get(ACTIVE), 403, 'Staff only');
  });

  it('gives the employee and the warden the same list', async () => {
    await hike(await hiker());
    await hike(await hiker({ firstName: 'Anna', lastName: 'Bianchi' }), { expectedReturnAt: '2026-11-03T17:00' });

    const employee = await (await staff('employee')).get(ACTIVE);
    const warden = await (await staff('warden')).get(ACTIVE);

    expect(employee.status).toBe(200);
    expect(employee.body).toHaveLength(2);
    expect(warden.status).toBe(200);
    expect(warden.body).toEqual(employee.body);
  });
});

describe('GET /api/staff/hikes/active – 200', () => {
  it('answers each hike with every field of ActiveHike and the contact details of the hiker, no more', async () => {
    const luca = await hiker();
    const saved = await hike(luca);

    const res = await (await staff()).get(ACTIVE);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: saved.id,
        destination: 'Rifugio Quintino Sella',
        route: 'via the Chiaretto lake',
        passagePoints: 'Lago Chiaretto, Colle del Viso',
        departureAt: '2026-11-02T08:00',
        expectedReturnAt: '2026-11-02T16:00',
        partySize: null,
        partyMembers: [],
        state: 'inProgress',
        cancelled: false,
        completedAt: null,
        createdAt: '2026-11-01T18:05:12.000Z',
        overdue: null,
        hiker: {
          id: luca.id,
          firstName: 'Luca',
          lastName: 'Verdi',
          email: luca.email,
          phone: '+39 333 123 4567',
          notes: 'Asthma, carries an inhaler',
          emergencyContact: 'Maria Verdi, +39 333 765 4321',
        },
      },
    ]);
  });

  it('gives null for the missing passage points, phone, notes and emergency contact', async () => {
    await hike(await hiker({ phone: null, notes: null, emergencyContact: null }), { passagePoints: null });

    const [active] = (await (await staff()).get(ACTIVE)).body;

    expect(active.passagePoints).toBeNull();
    expect(active.hiker).toMatchObject({ phone: null, notes: null, emergencyContact: null });
  });

  it('lists a hike from its planned departure minute (included), not before', async () => {
    const owner = await hiker();
    const leavingNow = await hike(owner, { departureAt: '2026-11-02T10:00' });
    await hike(owner, { departureAt: '2026-11-02T10:01' });
    await hike(owner, { departureAt: '2026-11-03T07:00', expectedReturnAt: '2026-11-03T15:00' });

    expect(await activeIds()).toEqual([leavingNow.id]);
  });

  it('keeps a hike past its expected return in the list (an overdue hiker is still out)', async () => {
    const owner = await hiker();
    const overdue = await hike(owner, { departureAt: '2026-11-02T04:00', expectedReturnAt: '2026-11-02T09:00' });
    const longAgo = await hike(owner, { departureAt: '2026-10-30T07:00', expectedReturnAt: '2026-10-31T18:00' });

    expect(await activeIds()).toEqual([longAgo.id, overdue.id]);
  });

  it('leaves out completed hikes: the safe arrivals and the cancelled ones', async () => {
    const owner = await hiker();
    const out = await hike(owner);
    await hike(owner, { departureAt: '2026-11-02T06:00', completedAt: '2026-11-02T08:30:00.000Z' }); // back 09:30
    // cancelled at 08:00, before its departure at 09:30
    await hike(owner, { departureAt: '2026-11-02T09:30', completedAt: '2026-11-02T07:00:00.000Z' });

    expect(await activeIds()).toEqual([out.id]);
  });

  it('orders by expected return (earliest first), then departure, then id', async () => {
    const owner = await hiker();
    const tomorrow = await hike(owner, { expectedReturnAt: '2026-11-03T17:00' });
    const tieLater = await hike(owner, { departureAt: '2026-11-02T09:00', expectedReturnAt: '2026-11-02T14:00' });
    const tieFirstId = await hike(owner, { departureAt: '2026-11-02T08:00', expectedReturnAt: '2026-11-02T14:00' });
    const tieSecondId = await hike(owner, { departureAt: '2026-11-02T08:00', expectedReturnAt: '2026-11-02T14:00' });
    const overdue = await hike(owner, { departureAt: '2026-11-02T05:00', expectedReturnAt: '2026-11-02T09:00' });

    expect(await activeIds()).toEqual([overdue.id, tieFirstId.id, tieSecondId.id, tieLater.id, tomorrow.id]);
  });

  it('lists the hikes of every hiker, each with its own hiker', async () => {
    const luca = await hiker();
    const anna = await hiker({ firstName: 'Anna', lastName: 'Bianchi', email: 'anna.bianchi@example.com' });
    await hike(luca, { expectedReturnAt: '2026-11-02T12:00' });
    await hike(anna, { expectedReturnAt: '2026-11-02T13:00' });

    const res = await (await staff()).get(ACTIVE);

    expect(res.body.map(({ hiker: h }) => [h.id, h.firstName, h.lastName])).toEqual([
      [luca.id, 'Luca', 'Verdi'],
      [anna.id, 'Anna', 'Bianchi'],
    ]);
  });

  it('answers an empty list when nobody is out', async () => {
    await hike(await hiker(), { departureAt: '2026-11-03T07:00', expectedReturnAt: '2026-11-03T15:00' });

    const res = await (await staff()).get(ACTIVE);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('follows the clock: a planned hike enters the list at its departure, a completed one leaves it', async () => {
    const owner = await hiker();
    const later = await hike(owner, { departureAt: '2026-11-02T11:00' });
    const out = await hike(owner);
    expect(await activeIds()).toEqual([out.id]);

    setNow('2026-11-02T11:00');
    await hikeDao.complete(await getDb(), out.id, '2026-11-02T09:55:00.000Z'); // back at 10:55

    expect(await activeIds()).toEqual([later.id]);
  });
});
