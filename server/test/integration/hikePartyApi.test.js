// MH-23 BT1 – party registration and replacement through the API, from docs/openapi.yaml.
// Real app, temporary SQLite database and sessions; the clock is fixed.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { setNow } from '../../src/clock.js';
import { getDb } from '../../src/dao/db.js';
import * as hikeDao from '../../src/dao/hikeDao.js';
import * as userDao from '../../src/dao/userDao.js';
import { clearDb, loggedIn as loggedInOn } from '../helpers/bookingApi.js';
import { useFixedClock } from '../helpers/fixedClock.js';

useFixedClock('2026-11-02T10:00');

const app = createApp();
const HIKE = {
  destination: 'Rifugio Quintino Sella',
  route: 'via the Chiaretto lake',
  passagePoints: 'Lago Chiaretto',
  departureAt: '2026-11-03T08:30',
  expectedReturnAt: '2026-11-03T16:00',
};
const NO_PARTY = { partySize: null, partyMembers: [] };
const register = (agent, fields = {}) => agent.post('/api/hikes').send({ ...HIKE, ...fields });
const replace = (agent, id, body) => agent.put(`/api/hikes/${id}/party`).send(body);
const loggedIn = (role = 'hiker') => loggedInOn(app, role);

function expectError(res, status, message) {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error: expect.any(String) });
  if (message) expect(res.body.error).toBe(message);
}

async function expectNoPartyDataSaved() {
  const db = await getDb();
  expect((await db.get('SELECT COUNT(*) AS n FROM hikes')).n).toBe(0);
  expect((await db.get('SELECT COUNT(*) AS n FROM hike_party_members')).n).toBe(0);
}

beforeEach(async () => {
  await clearDb();
});

describe('POST /api/hikes – party (MH-23)', () => {
  it('accepts and persists partial details, trimming names and normalising phones without changing case', async () => {
    const { agent } = await loggedIn();
    const partyMembers = [
      { firstName: '  aNNa ', lastName: ' BIANCHI  ' },
      { firstName: ' Luca ', lastName: ' Verdi ', phone: ' +39 347 222 1111 ' },
    ];

    const res = await register(agent, { partySize: 3, partyMembers });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      partySize: 3,
      partyMembers: [
        { firstName: 'aNNa', lastName: 'BIANCHI', phone: null },
        { firstName: 'Luca', lastName: 'Verdi', phone: '+393472221111' },
      ],
    });
    await expect(hikeDao.findPartyMembers(await getDb(), res.body.id)).resolves.toEqual(res.body.partyMembers);
  });

  it('accepts a party size without known members', async () => {
    const { agent } = await loggedIn();

    const res = await register(agent, { partySize: 1 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ partySize: 1, partyMembers: [] });
  });

  it('does not impose a maximum party size', async () => {
    const { agent } = await loggedIn();

    const res = await register(agent, { partySize: 1_000_000 });

    expect(res.status).toBe(201);
    expect(res.body.partySize).toBe(1_000_000);
  });

  it('accepts 100-character first and last names', async () => {
    const { agent } = await loggedIn();
    const partyMembers = [{ firstName: 'f'.repeat(100), lastName: 'l'.repeat(100) }];

    const res = await register(agent, { partySize: 2, partyMembers });

    expect(res.status).toBe(201);
    expect(res.body.partyMembers).toEqual([{ ...partyMembers[0], phone: null }]);
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['fractional', 1.5],
  ])('refuses a %s party size with the contract error and saves nothing', async (_case, partySize) => {
    const { agent } = await loggedIn();

    expectError(await register(agent, { partySize }), 400, 'partySize must be a whole number of at least 1');
    await expectNoPartyDataSaved();
  });

  it('refuses members without a party size and saves nothing', async () => {
    const { agent } = await loggedIn();

    expectError(await register(agent, { partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }] }),
      400, 'partyMembers need a partySize');
    await expectNoPartyDataSaved();
  });

  it('refuses a non-list of party members and saves nothing', async () => {
    const { agent } = await loggedIn();

    expectError(await register(agent, { partySize: 2, partyMembers: {} }), 400, 'partyMembers must be a list');
    await expectNoPartyDataSaved();
  });

  it('accepts exactly partySize minus one known members', async () => {
    const { agent } = await loggedIn();
    const member = { firstName: 'Anna', lastName: 'Bianchi' };

    const accepted = await register(agent, { partySize: 3, partyMembers: [member, member] });
    expect(accepted.status).toBe(201);
    expect(accepted.body.partyMembers).toHaveLength(2);
  });

  it('refuses one member over partySize minus one and saves nothing', async () => {
    const { agent } = await loggedIn();
    const member = { firstName: 'Anna', lastName: 'Bianchi' };
    expectError(await register(agent, {
      partySize: 2,
      partyMembers: [member, member],
    }), 400, 'Too many party members for the party size');
    await expectNoPartyDataSaved();
  });

  it.each([
    ['missing first name', { lastName: 'Bianchi' }],
    ['missing last name', { firstName: 'Anna' }],
  ])('refuses a member with a %s and saves nothing', async (_case, member) => {
    const { agent } = await loggedIn();

    expectError(await register(agent, { partySize: 2, partyMembers: [member] }),
      400, 'Each party member needs a first name and a last name');
    await expectNoPartyDataSaved();
  });

  it.each([
    ['first name', { firstName: 'f'.repeat(101), lastName: 'Bianchi' }],
    ['last name', { firstName: 'Anna', lastName: 'l'.repeat(101) }],
  ])('refuses a %s longer than 100 characters and saves nothing', async (_case, member) => {
    const { agent } = await loggedIn();

    expectError(await register(agent, { partySize: 2, partyMembers: [member] }),
      400, 'Party member names must be at most 100 characters');
    await expectNoPartyDataSaved();
  });

  it('refuses an invalid optional phone number and saves nothing', async () => {
    const { agent } = await loggedIn();

    expectError(await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi', phone: 'not a phone' }],
    }), 400, 'Mobile number is not valid');
    await expectNoPartyDataSaved();
  });

  it('returns the contract no-party shape when no party is given', async () => {
    const { agent } = await loggedIn();

    const created = await register(agent);
    const listed = await agent.get('/api/hikes');

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject(NO_PARTY);
    expect(listed.status).toBe(200);
    expect(listed.body[0]).toMatchObject(NO_PARTY);
  });
});

describe('PUT /api/hikes/{id}/party – replacement (MH-23)', () => {
  it('replaces and persists the whole party', async () => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 3,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });
    const partyMembers = [{ firstName: '  Luca ', lastName: ' Verdi ', phone: '+39 347 222 1111' }];

    const res = await replace(agent, initial.body.id, { partySize: 2, partyMembers });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      partySize: 2,
      partyMembers: [{ firstName: 'Luca', lastName: 'Verdi', phone: '+393472221111' }],
    });
    await expect(hikeDao.findPartyMembers(await getDb(), initial.body.id)).resolves.toEqual(res.body.partyMembers);
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject(res.body);
  });

  it('removes the party with null size and an empty member list', async () => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });

    const res = await replace(agent, initial.body.id, { partySize: null, partyMembers: [] });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(NO_PARTY);
    await expect(hikeDao.findPartyMembers(await getDb(), initial.body.id)).resolves.toEqual([]);
  });

  it.each([
    ['partySize', { partyMembers: [] }],
    ['partyMembers', { partySize: 2 }],
  ])('requires %s and leaves the saved party unchanged', async (_missing, body) => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });

    expectError(await replace(agent, initial.body.id, body), 400, 'partySize and partyMembers are required');
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject(initial.body);
    await expect(hikeDao.findPartyMembers(await getDb(), initial.body.id)).resolves.toEqual(initial.body.partyMembers);
  });

  it('refuses an overfull replacement and keeps the previous party', async () => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });
    const member = { firstName: 'Luca', lastName: 'Verdi' };

    expectError(await replace(agent, initial.body.id, { partySize: 2, partyMembers: [member, member] }),
      400, 'Too many party members for the party size');
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject(initial.body);
    await expect(hikeDao.findPartyMembers(await getDb(), initial.body.id)).resolves.toEqual(initial.body.partyMembers);
  });

  it('refuses a change from the departure minute and keeps the previous party', async () => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });
    setNow('2026-11-03T08:30');

    expectError(await replace(agent, initial.body.id, { partySize: 1, partyMembers: [] }),
      409, 'The hike has already started');
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject({
      partySize: initial.body.partySize,
      partyMembers: initial.body.partyMembers,
    });
  });

  it('answers 404 when another hiker tries to change the party', async () => {
    const owner = await loggedIn();
    const other = await loggedIn();
    const hike = await register(owner.agent, { partySize: 1 });

    expectError(await replace(other.agent, hike.body.id, { partySize: 2, partyMembers: [] }), 404, 'Hike not found');
  });

  it('refuses a non-positive hike id with the contract error', async () => {
    const { agent } = await loggedIn();
    const hike = await register(agent, { partySize: 1 });

    expectError(await replace(agent, 0, { partySize: 2, partyMembers: [] }), 400, 'id must be a positive integer');
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject(hike.body);
  });

  it('answers 401 to an anonymous request', async () => {
    const { agent } = await loggedIn();
    const hike = await register(agent);

    expectError(await replace(request(app), hike.body.id, { partySize: 1, partyMembers: [] }), 401, 'Not logged in');
  });

  it.each(['employee', 'warden'])('answers 403 to the %s', async (role) => {
    const owner = await loggedIn();
    const staff = await loggedIn(role);
    const hike = await register(owner.agent);

    expectError(await replace(staff.agent, hike.body.id, { partySize: 1, partyMembers: [] }),
      403, 'Only hikers can change the party of a hike');
  });

  it('accepts a party change one minute before departure', async () => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });
    // Set time one minute before departure (hike departs at 08:30, so now at 08:29)
    setNow('2026-11-03T08:29');

    const res = await replace(agent, initial.body.id, { partySize: 1, partyMembers: [] });
    expect(res.status).toBe(200);
    expect(res.body.partySize).toBe(1);
    expect(res.body.partyMembers).toEqual([]);
    // Party should be updated
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject({
      partySize: 1,
      partyMembers: [],
    });
  });

  it.each([
    ['cancelled', '2026-11-02T09:00:00.000Z'],
    ['completed', '2026-11-02T14:00:00.000Z'],
  ])('gets 409 for a %s hike with party unchanged', async (completionTime) => {
    const { agent } = await loggedIn();
    const initial = await register(agent, {
      partySize: 2,
      partyMembers: [{ firstName: 'Anna', lastName: 'Bianchi' }],
    });
    // Complete the hike before trying to change the party
    await hikeDao.complete(await getDb(), initial.body.id, completionTime);

    expectError(await replace(agent, initial.body.id, { partySize: 1, partyMembers: [] }),
      409, 'The hike is already completed');
    // Party should remain unchanged
    expect((await agent.get('/api/hikes')).body[0]).toMatchObject({
      partySize: initial.body.partySize,
      partyMembers: initial.body.partyMembers,
    });
  });

  it('shows partySize and partyMembers for active hikes via staff endpoint', async () => {
    const employee = await loggedIn('employee');
    const luca = await userDao.create(await getDb(), {
      email: 'luca.test@example.com',
      firstName: 'Luca',
      lastName: 'Verdi',
      phone: '+393471112223',
      notes: '',
      emergencyContact: '',
      role: 'hiker',
    });
    const saved = await hikeDao.create(await getDb(), {
      hikerId: luca.id,
      destination: 'Rifugio Quintino Sella',
      route: 'via the Chiaretto lake',
      passagePoints: 'Lago Chiaretto',
      departureAt: '2026-11-02T08:00', 
      expectedReturnAt: '2026-11-02T16:00',
      createdAt: '2026-11-02T10:00:00.000Z',
      partySize: 4,
      partyMembers: [
        { firstName: 'Laura', lastName: 'Rossi', phone: '+393471112223' },
        { firstName: 'Paolo', lastName: null, phone: null },
      ],
    });

    const staffAgent = employee.agent;
    const res = await staffAgent.get('/api/staff/hikes/active');

    expect(res.status).toBe(200);
    const hike = res.body.find((h) => h.id === saved.id);
    expect(hike).toBeDefined();
    expect(hike.partySize).toBe(4);
    expect(hike.partyMembers).toHaveLength(2);
    expect(hike.partyMembers[0]).toMatchObject({
      firstName: 'Laura',
      lastName: 'Rossi',
    });
    expect(hike.partyMembers[1]).toMatchObject({
      firstName: 'Paolo',
      lastName: null,
    });
  });
});
