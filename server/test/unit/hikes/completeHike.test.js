// MH-22 BT1 – unit tests of hikeService.completeHike and of `cancelled` in hikeService.toHike (names fixed in the
// MH-21/MH-22 test contract, D5), with a fixed clock and the temporary DB of setupTestDb.js. The rights, the id
// check and the HTTP side are in test/integration/completeHikeApi.test.js.
// Errors are checked by status and message only, not by class.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../../../src/clock.js';
import { getDb } from '../../../src/dao/db.js';
import * as hikeDao from '../../../src/dao/hikeDao.js';
import * as userDao from '../../../src/dao/userDao.js';
import { completeHike, toHike } from '../../../src/services/hikeService.js';
import { clearDb } from '../../helpers/bookingApi.js';
import { useFixedClock } from '../../helpers/fixedClock.js';

// "Now" for every test: Monday 2 Nov 2026, 10:00 in the hut (09:00 UTC).
useFixedClock('2026-11-02T10:00');

const NOT_FOUND = { status: 404, message: 'Hike not found' };
const ALREADY = { status: 409, message: 'The hike is already completed' };

async function newHiker() {
  const email = `hiker-${randomUUID()}@example.com`;
  return userDao.create(await getDb(), { email, firstName: 'Hannah', role: 'hiker' });
}

let owner;
beforeEach(async () => {
  await clearDb();
  owner = await newHiker();
});

async function hike(fields) {
  return hikeDao.create(await getDb(), {
    hikerId: owner.id,
    destination: 'Punta Gastaldi',
    route: 'from Pian del Re via Lago Fiorenza',
    passagePoints: null,
    departureAt: '2026-11-02T08:00',
    expectedReturnAt: '2026-11-02T15:00',
    createdAt: '2026-11-01T20:00:00.000Z',
    ...fields,
  });
}

describe('completeHike', () => {
  it('completes a hike in progress: the Hike as the hiker sees it, safe arrival, completedAt = now()', async () => {
    const out = await hike();

    await expect(completeHike(owner, out.id)).resolves.toEqual({
      id: out.id,
      destination: 'Punta Gastaldi',
      route: 'from Pian del Re via Lago Fiorenza',
      passagePoints: null,
      departureAt: '2026-11-02T08:00',
      expectedReturnAt: '2026-11-02T15:00',
      partySize: null,
      partyMembers: [],
      state: 'completed',
      cancelled: false,
      completedAt: '2026-11-02T09:00:00.000Z',
      createdAt: '2026-11-01T20:00:00.000Z',
    });
    expect((await hikeDao.findById(await getDb(), out.id)).completedAt).toBe('2026-11-02T09:00:00.000Z');
  });

  it('completes a planned hike as cancelled', async () => {
    const planned = await hike({ departureAt: '2026-11-03T07:00', expectedReturnAt: '2026-11-03T15:00' });

    await expect(completeHike(owner, planned.id)).resolves.toMatchObject({ state: 'completed', cancelled: true });
  });

  it('rejects an unknown hike and the hike of another hiker with 404 "Hike not found"', async () => {
    const theirs = await hike({ hikerId: (await newHiker()).id });

    await expect(completeHike(owner, 999999)).rejects.toMatchObject(NOT_FOUND);
    await expect(completeHike(owner, theirs.id)).rejects.toMatchObject(NOT_FOUND);
    expect((await hikeDao.findById(await getDb(), theirs.id)).completedAt).toBeNull();
  });

  it('rejects a second completion with 409 and keeps the first completedAt', async () => {
    const out = await hike();
    await completeHike(owner, out.id);
    setNow('2026-11-02T11:00');

    await expect(completeHike(owner, out.id)).rejects.toMatchObject(ALREADY);
    expect((await hikeDao.findById(await getDb(), out.id)).completedAt).toBe('2026-11-02T09:00:00.000Z');
  });

  it('rejects a hike already cancelled with 409 too', async () => {
    const planned = await hike({ departureAt: '2026-11-03T07:00', expectedReturnAt: '2026-11-03T15:00' });
    await completeHike(owner, planned.id);

    await expect(completeHike(owner, planned.id)).rejects.toMatchObject(ALREADY);
  });
});

describe('toHike – cancelled', () => {
  // A DAO hike (hikeDao shape); `completedAt` is ISO UTC, `departureAt` hut-local, as in the contract.
  const daoHike = (departureAt, completedAt) => ({
    id: 1,
    hikerId: 7,
    destination: 'Lago Fiorenza',
    route: 'path from Pian del Re',
    passagePoints: null,
    departureAt,
    expectedReturnAt: '2027-12-31T23:00',
    completedAt,
    createdAt: '2026-10-01T08:00:00.000Z',
  });
  const cancelled = (departureAt, completedAt, nowLocal = '2026-11-02T10:00') =>
    toHike(daoHike(departureAt, completedAt), nowLocal).cancelled;

  it('is false for a hike not completed, planned or in progress', () => {
    expect(cancelled('2026-11-03T07:00', null)).toBe(false);
    expect(cancelled('2026-11-02T08:00', null)).toBe(false);
  });

  it('is true when the hike was completed before its departure, in hut time', () => {
    expect(cancelled('2026-11-03T07:00', '2026-11-02T09:00:00.000Z')).toBe(true); // a day before
    expect(cancelled('2026-11-02T10:00', '2026-11-02T08:59:59.000Z')).toBe(true); // 09:59:59, the minute before
  });

  it('is false when completed in the departure minute or later (in progress from the departure, included)', () => {
    expect(cancelled('2026-11-02T10:00', '2026-11-02T09:00:00.000Z')).toBe(false); // 10:00 hut time
    expect(cancelled('2026-11-02T10:00', '2026-11-02T09:00:30.000Z')).toBe(false); // 10:00:30
    expect(cancelled('2026-11-02T08:00', '2026-11-02T13:30:00.000Z')).toBe(false);
  });

  it('compares in hut time, not in UTC: back within 1 h in winter and 2 h in summer is a safe arrival', () => {
    expect(cancelled('2026-11-02T09:30', '2026-11-02T09:15:00.000Z')).toBe(false); // 10:15 hut time (UTC+1)
    expect(cancelled('2027-07-10T09:30', '2027-07-10T08:15:00.000Z', '2027-07-10T10:15')).toBe(false); // UTC+2
    expect(cancelled('2027-07-10T09:30', '2027-07-10T07:15:00.000Z', '2027-07-10T10:15')).toBe(true); // 09:15
  });

  it('keeps the state as it is: completed in both cases', () => {
    expect(toHike(daoHike('2026-11-03T07:00', '2026-11-02T09:00:00.000Z'), '2026-11-02T10:00').state).toBe('completed');
    expect(toHike(daoHike('2026-11-02T08:00', '2026-11-02T09:00:00.000Z'), '2026-11-02T10:00').state).toBe('completed');
  });
});
