// MH-21 BT1 – unit tests of hikeService.listActiveHikes (name fixed in the MH-21/MH-22 test contract, D5) with a
// fixed clock and the temporary DB of setupTestDb.js. The rights and the HTTP side are in
// test/integration/activeHikesApi.test.js.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../../../src/clock.js';
import { getDb } from '../../../src/dao/db.js';
import * as hikeDao from '../../../src/dao/hikeDao.js';
import * as userDao from '../../../src/dao/userDao.js';
import { listActiveHikes } from '../../../src/services/hikeService.js';
import { clearDb } from '../../helpers/bookingApi.js';
import { useFixedClock } from '../../helpers/fixedClock.js';

// "Now" for every test: Monday 2 Nov 2026, 10:00 in the hut.
useFixedClock('2026-11-02T10:00');

let owner;
beforeEach(async () => {
  await clearDb();
  owner = await userDao.create(await getDb(), {
    email: `anna-${randomUUID()}@example.com`,
    firstName: 'Anna',
    lastName: 'Bianchi',
    phone: '+39 347 555 0101',
    notes: null,
    emergencyContact: 'Paolo Bianchi, +39 347 555 0102',
    role: 'hiker',
  });
});

async function hike(fields) {
  return hikeDao.create(await getDb(), {
    hikerId: owner.id,
    destination: 'Rifugio Vallanta',
    route: 'Giro del Monviso, first two stages',
    passagePoints: null,
    departureAt: '2026-11-02T07:00',
    expectedReturnAt: '2026-11-03T17:00',
    createdAt: '2026-11-01T08:00:00.000Z',
    ...fields,
  });
}

describe('listActiveHikes', () => {
  it('maps each active hike to an ActiveHike: the Hike (in progress) plus its hiker, no hikerId', async () => {
    const saved = await hike();

    await expect(listActiveHikes()).resolves.toEqual([
      {
        id: saved.id,
        destination: 'Rifugio Vallanta',
        route: 'Giro del Monviso, first two stages',
        passagePoints: null,
        departureAt: '2026-11-02T07:00',
        expectedReturnAt: '2026-11-03T17:00',
        partySize: null,
        partyMembers: [],
        state: 'inProgress',
        cancelled: false,
        completedAt: null,
        createdAt: '2026-11-01T08:00:00.000Z',
        overdue: null,
        hiker: {
          id: owner.id,
          firstName: 'Anna',
          lastName: 'Bianchi',
          email: owner.email,
          phone: '+39 347 555 0101',
          notes: null,
          emergencyContact: 'Paolo Bianchi, +39 347 555 0102',
        },
      },
    ]);
  });

  it('reads the clock at each call: the hikes started by now, in the order of the DAO', async () => {
    const first = await hike({ departureAt: '2026-11-02T09:00', expectedReturnAt: '2026-11-02T18:00' });
    const second = await hike({ departureAt: '2026-11-02T12:00', expectedReturnAt: '2026-11-02T15:00' });

    await expect(listActiveHikes()).resolves.toEqual([expect.objectContaining({ id: first.id })]);
    setNow('2026-11-02T12:00');
    const later = await listActiveHikes();
    expect(later.map(({ id }) => id)).toEqual([second.id, first.id]); // earliest expected return first
    expect(later.every(({ state }) => state === 'inProgress')).toBe(true);
  });

  it('gives an empty list when no hike has started or every started one is completed', async () => {
    await hike({ departureAt: '2026-11-02T11:00' });
    const back = await hike();
    await hikeDao.complete(await getDb(), back.id, '2026-11-02T08:30:00.000Z');

    await expect(listActiveHikes()).resolves.toEqual([]);
  });
});
