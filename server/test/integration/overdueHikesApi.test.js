// MH-24 BT1 – integration tests of the overdue hikers, written from MH-24, its clarifications (PO issues #52, #69)
// and docs/openapi.yaml 0.4.1. Real app, real SQLite (temporary DB from setupTestDb.js), real sessions, the test
// mailbox (/api/test/emails); the hikes are created through the DAO (a test can put a departure in the past), the
// clock is fixed.
//
//   GET /api/staff/hikes/overdue   employee and warden (hikers: 403 "Staff only"): the active hikes 2 hours or more
//                                  after their expected return, as ActiveHike with `overdue` never null, the most
//                                  late first; reading it sends no email
//   GET /api/staff/hikes/active    `overdue` in every hike: null until the hike is overdue
//   POST /api/hikes/{id}/complete  the wardens get a "hiker returned" email when they were alerted (PO #69)
// The warden emails themselves (levels, downtime, failures) are in test/unit/hikes/overdueAlerts.test.js.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../../src/clock.js';
import { createApp } from '../../src/app.js';
import { getDb } from '../../src/dao/db.js';
import * as hikeDao from '../../src/dao/hikeDao.js';
import * as userDao from '../../src/dao/userDao.js';
import { checkOverdueHikes } from '../../src/services/overdueAlerts.js';
import { clearDb, loggedIn } from '../helpers/bookingApi.js';
import { useFixedClock } from '../helpers/fixedClock.js';

// "Now" for every test: Monday 2 Nov 2026, 10:00 in the hut.
const DAY = '2026-11-02';
useFixedClock(`${DAY}T10:00`);

const app = createApp();
const OVERDUE = '/api/staff/hikes/overdue';
const ACTIVE = '/api/staff/hikes/active';

async function hiker(fields = {}) {
  return userDao.create(await getDb(), {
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

/** A hike of `owner` (hut-local times), completed at `completedAt` (ISO UTC) when given. */
async function hike(owner, { completedAt = null, ...fields } = {}) {
  const db = await getDb();
  const saved = await hikeDao.create(db, {
    hikerId: owner.id,
    destination: 'Rifugio Quintino Sella',
    route: 'via the Chiaretto lake',
    passagePoints: 'Lago Chiaretto',
    departureAt: `${DAY}T06:00`,
    expectedReturnAt: `${DAY}T08:00`,
    partySize: 2,
    createdAt: '2026-11-01T18:00:00.000Z',
    ...fields,
  });
  if (completedAt) await hikeDao.complete(db, saved.id, completedAt);
  return saved;
}

const staff = async (role = 'employee') => (await loggedIn(app, role)).agent;
const mailbox = async (recipient) =>
  (await request(app).get('/api/test/emails').query(recipient ? { recipient } : {})).body;

function expectError(res, status, message) {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error: expect.any(String) });
  if (message) expect(res.body.error).toBe(message);
}

beforeEach(async () => {
  await clearDb();
  await request(app).delete('/api/test/emails');
  setNow(`${DAY}T07:00`);
  await checkOverdueHikes(); // empty database: no wardens left to try again from another test file's run
  setNow(`${DAY}T10:00`);
});

describe('GET /api/staff/hikes/overdue – who can see it', () => {
  it('answers 401 to a guest', async () => {
    expectError(await request(app).get(OVERDUE), 401);
  });

  it('answers 403 "Staff only" to a hiker, also one who is overdue', async () => {
    const { agent, user } = await loggedIn(app, 'hiker');
    await hike(user);
    expectError(await agent.get(OVERDUE), 403, 'Staff only');
  });

  it('gives the employee and the warden the same list', async () => {
    await hike(await hiker());
    const employee = await (await staff('employee')).get(OVERDUE);
    const warden = await (await staff('warden')).get(OVERDUE);

    expect(employee.status).toBe(200);
    expect(warden.status).toBe(200);
    expect(employee.body).toHaveLength(1);
    expect(warden.body).toEqual(employee.body);
  });
});

describe('GET /api/staff/hikes/overdue – 200', () => {
  it('answers each overdue hike as an ActiveHike with its overdue data and the hiker to call', async () => {
    const luca = await hiker();
    const saved = await hike(luca);

    const res = await (await staff()).get(OVERDUE);

    expect(res.status).toBe(200);
    // Every field of ActiveHike but the party (partySize, partyMembers), which comes with MH-23.
    expect(res.body).toEqual([
      expect.objectContaining({
        id: saved.id,
        destination: 'Rifugio Quintino Sella',
        route: 'via the Chiaretto lake',
        passagePoints: 'Lago Chiaretto',
        departureAt: `${DAY}T06:00`,
        expectedReturnAt: `${DAY}T08:00`,
        state: 'inProgress',
        cancelled: false,
        completedAt: null,
        createdAt: '2026-11-01T18:00:00.000Z',
        overdue: { hoursLate: 2, level: 2, lastEmailedLevel: null },
        hiker: {
          id: luca.id,
          firstName: 'Luca',
          lastName: 'Verdi',
          email: luca.email,
          phone: '+39 333 123 4567',
          notes: 'Asthma, carries an inhaler',
          emergencyContact: 'Maria Verdi, +39 333 765 4321',
        },
      }),
    ]);
  });

  it('lists only the hikes 2 hours or more late, the most late first; not on time, back or cancelled', async () => {
    const luca = await hiker();
    const twoHours = await hike(luca); // back at 08:00: exactly 2 hours
    const fourHours = await hike(luca, { departureAt: `${DAY}T04:00`, expectedReturnAt: `${DAY}T06:00` });
    await hike(luca, { expectedReturnAt: `${DAY}T08:01` }); // 1 h 59 min
    await hike(luca, { departureAt: `${DAY}T09:00`, expectedReturnAt: `${DAY}T18:00` }); // out, on time
    await hike(luca, { completedAt: '2026-11-02T08:30:00.000Z' }); // overdue, then back at 09:30
    await hike(luca, { departureAt: `${DAY}T12:00`, expectedReturnAt: `${DAY}T16:00` }); // not left yet
    await hike(luca, { completedAt: '2026-11-02T04:00:00.000Z' }); // cancelled before its departure

    const res = await (await staff()).get(OVERDUE);

    expect(res.body.map(({ id }) => id)).toEqual([fourHours.id, twoHours.id]);
    expect(res.body.map(({ overdue }) => overdue.hoursLate)).toEqual([4, 2]);
  });

  it('keeps the level at 6 for a hike late more than 6 hours', async () => {
    await hike(await hiker(), { departureAt: '2026-11-01T14:00', expectedReturnAt: '2026-11-01T20:00' });
    const [late] = (await (await staff()).get(OVERDUE)).body;
    expect(late.overdue).toEqual({ hoursLate: 14, level: 6, lastEmailedLevel: null });
  });

  it('answers an empty list when nobody is overdue', async () => {
    await hike(await hiker(), { expectedReturnAt: `${DAY}T18:00` });
    const res = await (await staff()).get(OVERDUE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('sends no email: only the check of the server does', async () => {
    await hike(await hiker());
    await loggedIn(app, 'warden');
    await (await staff()).get(OVERDUE);
    await (await staff()).get(ACTIVE);
    expect(await mailbox()).toEqual([]);
  });

  it('gives the last level emailed once the warden was alerted, in both lists', async () => {
    const saved = await hike(await hiker());
    await loggedIn(app, 'warden');
    await checkOverdueHikes();
    const agent = await staff();

    expect((await agent.get(OVERDUE)).body[0].overdue).toEqual({ hoursLate: 2, level: 2, lastEmailedLevel: 2 });
    const active = (await agent.get(ACTIVE)).body.find(({ id }) => id === saved.id);
    expect(active.overdue).toEqual({ hoursLate: 2, level: 2, lastEmailedLevel: 2 });
  });
});

describe('GET /api/staff/hikes/active – overdue in every hike', () => {
  it('is null for a hike not overdue and the same as in the overdue list for an overdue one', async () => {
    const luca = await hiker();
    const late = await hike(luca);
    const onTime = await hike(luca, { expectedReturnAt: `${DAY}T18:00` });
    const agent = await staff();

    const active = (await agent.get(ACTIVE)).body;
    const overdueList = (await agent.get(OVERDUE)).body;

    expect(active.map(({ id, overdue }) => [id, overdue])).toEqual([
      [late.id, { hoursLate: 2, level: 2, lastEmailedLevel: null }],
      [onTime.id, null],
    ]);
    expect(overdueList).toEqual([active[0]]);
  });
});

describe('POST /api/hikes/{id}/complete – "hiker returned" (PO issue #69)', () => {
  it('after an alert, the safe arrival emails every warden and the hike leaves the overdue list', async () => {
    const { agent: hikerAgent, user } = await loggedIn(app, 'hiker');
    const saved = await hike(user);
    const wardens = [(await loggedIn(app, 'warden')).user, (await loggedIn(app, 'warden')).user];
    await checkOverdueHikes();
    await request(app).delete('/api/test/emails');

    setNow(`${DAY}T10:20`);
    const res = await hikerAgent.post(`/api/hikes/${saved.id}/complete`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: saved.id, state: 'completed', cancelled: false });
    const emails = await mailbox();
    expect(emails.map(({ to }) => to).sort()).toEqual(wardens.map(({ email }) => email).sort());
    for (const email of emails) {
      expect(email.subject).toMatch(/returned|back/i);
      expect(email.text).toContain('Rifugio Quintino Sella');
    }
    expect((await (await staff()).get(OVERDUE)).body).toEqual([]);
  });

  it('without an alert there is no "hiker returned" email: the warden was never told about the hiker', async () => {
    const { agent: hikerAgent, user } = await loggedIn(app, 'hiker');
    const late = await hike(user); // overdue, but no check ran
    await loggedIn(app, 'warden');

    expect((await hikerAgent.post(`/api/hikes/${late.id}/complete`)).status).toBe(200);
    expect(await mailbox()).toEqual([]);
  });
});
