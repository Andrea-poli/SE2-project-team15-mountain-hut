// MH-24 FT1 – PUT /api/test/now: the clock the E2E tests move to let a hike become overdue (openapi: setTestNow).
// It exists only when NODE_ENV is test or e2e, like /api/test/emails. After moving the clock the overdue check runs
// once: the wardens get the alerts of that time at once.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { now, resetNow, setNow } from '../../src/clock.js';
import { getDb } from '../../src/dao/db.js';
import * as hikeDao from '../../src/dao/hikeDao.js';
import * as userDao from '../../src/dao/userDao.js';
import { clearDb } from '../helpers/bookingApi.js';

const app = createApp();
const put = (body) => request(app).put('/api/test/now').send(body);
const local = (date) => date.toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'); // YYYY-MM-DDTHH:mm, hut time

async function user(role) {
  return userDao.create(await getDb(), {
    email: `${role}-${randomUUID()}@example.com`,
    firstName: 'Luca',
    lastName: 'Verdi',
    phone: null,
    notes: null,
    emergencyContact: null,
    role,
  });
}

beforeEach(async () => {
  await clearDb();
  await request(app).delete('/api/test/emails');
  setNow('2026-11-02T10:00');
});
afterEach(() => resetNow());

describe('PUT /api/test/now (NODE_ENV=test)', () => {
  it('moves the clock to the hut time given (204)', async () => {
    await put({ now: '2026-11-02T12:30' }).expect(204);
    expect(local(now())).toBe('2026-11-02T12:30');
  });

  it('then runs the overdue check: a hike now 2 hours late is emailed to the wardens at once', async () => {
    const warden = await user('warden');
    const hiker = await user('hiker');
    await hikeDao.create(await getDb(), {
      hikerId: hiker.id,
      destination: 'Punta Venezia',
      route: 'from Pian del Re',
      passagePoints: null,
      departureAt: '2026-11-02T10:15',
      expectedReturnAt: '2026-11-02T10:30',
      partySize: null,
      createdAt: '2026-11-02T08:50:00.000Z',
    });

    await put({ now: '2026-11-02T12:29' }).expect(204);
    expect((await request(app).get('/api/test/emails')).body).toEqual([]);
    await put({ now: '2026-11-02T12:30' }).expect(204);
    const emails = (await request(app).get('/api/test/emails')).body;
    expect(emails.map(({ to }) => to)).toEqual([warden.email]);
    expect(emails[0].text).toContain('Punta Venezia');
  });

  it('goes back to FAKE_NOW, or to the real time without it, with null', async () => {
    await put({ now: '2030-01-01T00:00' }).expect(204);
    await put({ now: null }).expect(204);
    if (process.env.FAKE_NOW) expect(local(now())).toBe(process.env.FAKE_NOW);
    else expect(Math.abs(now().getTime() - Date.now())).toBeLessThan(60_000);
  });

  it.each([
    ['no value', {}],
    ['a date without the time', { now: '2026-11-02' }],
    ['a day that does not exist', { now: '2026-11-31T10:00' }],
    ['the hour skipped by daylight saving time', { now: '2026-03-29T02:30' }],
    ['a number', { now: 1793610000000 }],
    ['an empty text', { now: '' }],
  ])('refuses %s (400) and leaves the clock as it was', async (_case, body) => {
    const res = await put(body).expect(400);
    expect(res.body).toEqual({ error: 'now must be YYYY-MM-DDTHH:mm in hut time, or null' });
    expect(local(now())).toBe('2026-11-02T10:00');
  });
});
