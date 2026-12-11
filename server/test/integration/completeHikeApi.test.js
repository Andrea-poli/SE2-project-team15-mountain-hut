// MH-22 BT1 – integration tests of "complete a hike", written from the story, the MH-22 clarification (PO issue
// #53) and docs/openapi.yaml 0.3.1 (team rule: tests come from the contract, before the code). Real app, real
// SQLite (temporary DB from setupTestDb.js), real sessions; the hikes are created through the DAO (a test can put a
// departure in the past), the clock is fixed.
//
//   POST /api/hikes/{id}/complete   the hiker who registered the hike only (another hiker's hike: 404, as an unknown
//                                   one; staff: 403). In progress → completed, the safe arrival (`cancelled: false`);
//                                   still planned → completed too, which for the PO means cancelled
//                                   (`cancelled: true`). `completedAt` = now (ISO UTC). Already completed → 409,
//                                   keeping the first `completedAt`. The hike leaves the active hikes of the staff.
// "Leaves the active list" is checked with hikeDao.findActive (U2), so these tests do not need MH-21 BE1; the staff
// page is checked end to end in MH-21/MH-22 FT1.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { now, setNow } from '../../src/clock.js';
import { createApp } from '../../src/app.js';
import { getDb } from '../../src/dao/db.js';
import * as hikeDao from '../../src/dao/hikeDao.js';
import { clearDb, loggedIn } from '../helpers/bookingApi.js';
import { useFixedClock } from '../helpers/fixedClock.js';

// "Now" for every test: Monday 2 Nov 2026, 10:00 in the hut (09:00 UTC, winter time).
useFixedClock('2026-11-02T10:00');
const NOW_UTC = '2026-11-02T09:00:00.000Z';

const app = createApp();
const complete = (agent, id) => agent.post(`/api/hikes/${id}/complete`);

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
const saved = async (id) => hikeDao.findById(await getDb(), id);
const activeIds = async (nowLocal = '2026-11-02T10:00') =>
  (await hikeDao.findActive(await getDb(), nowLocal)).map(({ id }) => id);

function expectError(res, status, message) {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error: expect.any(String) });
  if (message) expect(res.body.error).toBe(message);
}

let agent;
let owner;
beforeEach(async () => {
  await clearDb();
  ({ agent, user: owner } = await loggedIn(app, 'hiker'));
});

describe('POST /api/hikes/{id}/complete – safe arrival (in progress)', () => {
  it('completes a hike in progress: the whole Hike, state completed, cancelled false, completedAt now', async () => {
    const out = await hike(owner);

    const res = await complete(agent, out.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: out.id,
      destination: 'Rifugio Quintino Sella',
      route: 'via the Chiaretto lake',
      passagePoints: 'Lago Chiaretto, Colle del Viso',
      departureAt: '2026-11-02T08:00',
      expectedReturnAt: '2026-11-02T16:00',
      partySize: null,
      partyMembers: [],
      state: 'completed',
      cancelled: false,
      completedAt: NOW_UTC,
      createdAt: '2026-11-01T18:05:12.000Z',
    });
    expect((await saved(out.id)).completedAt).toBe(NOW_UTC);
  });

  it('completes a hike past its expected return (an overdue hiker who is back)', async () => {
    const overdue = await hike(owner, { departureAt: '2026-11-02T04:00', expectedReturnAt: '2026-11-02T09:00' });

    const res = await complete(agent, overdue.id);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ state: 'completed', cancelled: false });
  });

  it('is a safe arrival, not a cancel, also when the hike left this very minute', async () => {
    const leftNow = await hike(owner, { departureAt: '2026-11-02T10:00' });

    expect((await complete(agent, leftNow.id)).body).toMatchObject({ state: 'completed', cancelled: false });
  });

  it('is not shown as cancelled when the hiker is back within an hour of the departure (winter, UTC+1)', async () => {
    // Departure 09:30 hut time, back at 10:15 hut time = 09:15 UTC: completedAt (UTC) looks "before" 09:30.
    const short = await hike(owner, { departureAt: '2026-11-02T09:30', expectedReturnAt: '2026-11-02T11:00' });
    setNow('2026-11-02T10:15');

    const res = await complete(agent, short.id);

    expect(res.body).toMatchObject({ state: 'completed', cancelled: false, completedAt: '2026-11-02T09:15:00.000Z' });
  });

  it('is not shown as cancelled when the hiker is back within two hours of the departure (summer, UTC+2)', async () => {
    const short = await hike(owner, { departureAt: '2027-07-10T09:30', expectedReturnAt: '2027-07-10T12:00' });
    setNow('2027-07-10T11:15'); // 09:15 UTC

    const res = await complete(agent, short.id);

    expect(res.body).toMatchObject({ state: 'completed', cancelled: false, completedAt: '2027-07-10T09:15:00.000Z' });
  });

  it('takes the hike out of the active hikes of the staff', async () => {
    const out = await hike(owner);
    const other = await hike(owner, { expectedReturnAt: '2026-11-02T18:00' });
    expect(await activeIds()).toEqual([out.id, other.id]);

    await complete(agent, out.id);

    expect(await activeIds()).toEqual([other.id]);
  });
});

describe('POST /api/hikes/{id}/complete – cancel (still planned, PO issue #53)', () => {
  it('completes a planned hike as cancelled: state completed, cancelled true, completedAt now', async () => {
    const planned = await hike(owner, { departureAt: '2026-11-03T07:00', expectedReturnAt: '2026-11-03T15:00' });

    const res = await complete(agent, planned.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: planned.id,
      destination: 'Rifugio Quintino Sella',
      route: 'via the Chiaretto lake',
      passagePoints: 'Lago Chiaretto, Colle del Viso',
      departureAt: '2026-11-03T07:00',
      expectedReturnAt: '2026-11-03T15:00',
      partySize: null,
      partyMembers: [],
      state: 'completed',
      cancelled: true,
      completedAt: NOW_UTC,
      createdAt: '2026-11-01T18:05:12.000Z',
    });
  });

  it('cancels a hike that leaves in one minute', async () => {
    const soon = await hike(owner, { departureAt: '2026-11-02T10:01' });

    expect((await complete(agent, soon.id)).body).toMatchObject({ state: 'completed', cancelled: true });
  });

  it('never lets a cancelled hike become active, also after its departure time', async () => {
    const planned = await hike(owner, { departureAt: '2026-11-02T11:00' });
    await complete(agent, planned.id);

    setNow('2026-11-02T12:00');
    expect(await activeIds('2026-11-02T12:00')).toEqual([]);
  });

  it('shows the result in My hikes (GET /api/hikes): the cancelled one and the safe arrival', async () => {
    const planned = await hike(owner, { departureAt: '2026-11-03T07:00', expectedReturnAt: '2026-11-03T15:00' });
    const out = await hike(owner);
    const notYet = await hike(owner, { departureAt: '2026-11-04T07:00', expectedReturnAt: '2026-11-04T15:00' });
    await complete(agent, planned.id);
    await complete(agent, out.id);

    const mine = (await agent.get('/api/hikes')).body;

    const byId = Object.fromEntries(mine.map((h) => [h.id, h]));
    expect(byId[planned.id]).toMatchObject({ state: 'completed', cancelled: true, completedAt: NOW_UTC });
    expect(byId[out.id]).toMatchObject({ state: 'completed', cancelled: false, completedAt: NOW_UTC });
    expect(byId[notYet.id]).toMatchObject({ state: 'planned', cancelled: false, completedAt: null });
  });
});

describe('POST /api/hikes/{id}/complete – once only (409)', () => {
  it('refuses a hike already back, keeping its first completedAt', async () => {
    const out = await hike(owner);
    await complete(agent, out.id);
    setNow('2026-11-02T10:30');

    expectError(await complete(agent, out.id), 409, 'The hike is already completed');
    expect((await saved(out.id)).completedAt).toBe(NOW_UTC);
  });

  it('refuses a hike already cancelled', async () => {
    const cancelled = await hike(owner, { departureAt: '2026-11-02T11:00', completedAt: '2026-11-02T08:00:00.000Z' });

    expectError(await complete(agent, cancelled.id), 409, 'The hike is already completed');
    expect((await saved(cancelled.id)).completedAt).toBe('2026-11-02T08:00:00.000Z');
  });

  it('accepts only one of two completions sent at the same time', async () => {
    const out = await hike(owner);

    const answers = await Promise.all([complete(agent, out.id), complete(agent, out.id)]);

    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
  });
});

describe('POST /api/hikes/{id}/complete – who can do it', () => {
  it('answers 401 to a guest', async () => {
    const out = await hike(owner);

    expectError(await complete(request(app), out.id), 401);
    expect((await saved(out.id)).completedAt).toBeNull();
  });

  it.each(['employee', 'warden'])('answers 403 to the %s: staff cannot complete a hike for the hiker', async (role) => {
    const out = await hike(owner);
    const staff = (await loggedIn(app, role)).agent;

    expectError(await complete(staff, out.id), 403, 'Only hikers can complete a hike');
    expect((await saved(out.id)).completedAt).toBeNull();
  });

  it('answers 404 for the hike of another hiker, as for an unknown one, and leaves it as it was', async () => {
    const someoneElse = (await loggedIn(app, 'hiker')).user;
    const theirs = await hike(someoneElse);

    expectError(await complete(agent, theirs.id), 404, 'Hike not found');
    expect((await saved(theirs.id)).completedAt).toBeNull();
    expect(await activeIds()).toEqual([theirs.id]);
  });

  it('answers 404 for an unknown hike', async () => {
    expectError(await complete(agent, 999999), 404, 'Hike not found');
  });

  it.each(['abc', '0', '-1', '1.5', '1e3'])('answers 400 for the id %s', async (id) => {
    expectError(await complete(agent, id), 400, 'id must be a positive integer');
  });

  it('uses the clock of the server (completedAt is now() as ISO UTC)', async () => {
    const out = await hike(owner);
    setNow('2026-11-02T13:47');

    expect((await complete(agent, out.id)).body.completedAt).toBe(now().toISOString());
  });
});
