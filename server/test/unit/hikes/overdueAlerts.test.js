// MH-24 BT1 – unit tests of the overdue rule and of the warden emails, written from MH-24, its clarifications
// (PO issues #52 and #69), the MH-24 cards and docs/openapi.yaml 0.4.1 ("Overdue hikers"):
//   - overdue from exactly 2 hours after the expected return; hoursLate = whole hours, level = hoursLate, at most 6
//   - one email to every warden per level (2, 3, 4, 5, 6 hours late), none after 6 hours or after the safe arrival
//   - after a downtime only the current level is emailed, the missed ones are recorded without email (PO #52)
//   - a level is recorded only after its email was sent; with more wardens, when at least one got it, and only the
//     others are tried again until the next hour
//   - "hiker returned" email to the wardens when a hiker they were alerted about is back (PO #69)
// Fixed clock, temporary DB of setupTestDb.js, emails captured by mailer.js (or a test transport).
// Names used: hikeService.overdueOf / completeHike / listActiveHikes, overdueAlerts.checkOverdueHikes /
// startOverdueChecks / CHECK_EVERY_MS (MH-24 BE1, BE2). The HTTP side is in test/integration/overdueHikesApi.test.js.
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setNow } from '../../../src/clock.js';
import { getDb } from '../../../src/dao/db.js';
import * as hikeDao from '../../../src/dao/hikeDao.js';
import * as userDao from '../../../src/dao/userDao.js';
import { capturedEmails, clearCapturedEmails, setTransport } from '../../../src/notifications/mailer.js';
import { completeHike, listActiveHikes, overdueOf } from '../../../src/services/hikeService.js';
import { CHECK_EVERY_MS, checkOverdueHikes, startOverdueChecks } from '../../../src/services/overdueAlerts.js';
import { clearDb } from '../../helpers/bookingApi.js';
import { useFixedClock } from '../../helpers/fixedClock.js';

// The hikes of these tests are expected back on Monday 2 Nov 2026 at 08:00 (hut time): overdue from 10:00.
const DAY = '2026-11-02';
const RETURN = `${DAY}T08:00`;
const at = (time) => setNow(`${DAY}T${time}`);
useFixedClock(`${DAY}T07:00`);

let luca;
let wardens;

async function user(role, fields = {}) {
  return userDao.create(await getDb(), {
    email: `${role}-${randomUUID()}@example.com`,
    firstName: role === 'warden' ? 'Wanda' : 'Test',
    lastName: role,
    phone: null,
    notes: null,
    emergencyContact: null,
    role,
    ...fields,
  });
}

async function hike(fields = {}) {
  return hikeDao.create(await getDb(), {
    hikerId: luca.id,
    destination: 'Rifugio Quintino Sella',
    route: 'via the Chiaretto lake',
    passagePoints: null,
    departureAt: `${DAY}T06:00`,
    expectedReturnAt: RETURN,
    partySize: 3,
    createdAt: '2026-11-01T18:00:00.000Z',
    ...fields,
  });
}

// The wording of the emails is free: the "hiker returned" one says so in its subject, every other one is an alert.
const isReturned = (email) => /returned|back safe/i.test(email.subject);
const alerts = (emails = capturedEmails()) => emails.filter((email) => !isReturned(email));
const returnedEmails = (emails = capturedEmails()) => emails.filter(isReturned);
const recipients = (emails) => emails.map(({ to }) => to).sort();
const wardenEmails = () => wardens.map(({ email }) => email).sort();
const hoursLateIn = (email) => Number(/(\d+) hours late/.exec(`${email.subject}\n${email.text}`)?.[1]);

async function lastEmailedLevel(hikeId) {
  const active = (await listActiveHikes()).find(({ id }) => id === hikeId);
  return active?.overdue?.lastEmailedLevel;
}
async function recordedLevels(hikeId) {
  const rows = await (await getDb()).all('SELECT level FROM overdue_alerts WHERE hike_id = ? ORDER BY level', [hikeId]);
  return rows.map(({ level }) => level);
}

/** A test transport: records what it sends and refuses the addresses in `failing` (also changed later). */
function testTransport(failing = []) {
  const sent = [];
  const transport = {
    failing: new Set(failing),
    sent,
    sendMail: vi.fn(async ({ to, subject, text }) => {
      if (transport.failing.has(to)) throw new Error(`mailbox of ${to} unavailable`);
      sent.push({ to, subject, text });
    }),
  };
  setTransport(transport);
  return transport;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
  await clearDb();
  clearCapturedEmails();
  // A check on an empty database: it also forgets the wardens to try again kept in memory by the previous test.
  await checkOverdueHikes();
  luca = await user('hiker', {
    firstName: 'Luca',
    lastName: 'Verdi',
    phone: '+39 333 123 4567',
    emergencyContact: 'Maria Verdi, +39 333 765 4321',
  });
  wardens = [await user('warden'), await user('warden')];
  await user('employee');
});

afterEach(() => {
  setTransport(null);
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- the rule

describe('overdueOf – the overdue rule', () => {
  const late = (time, lastLevel) =>
    overdueOf({ expectedReturnAt: RETURN, lastEmailedLevel: lastLevel }, new Date(`${DAY}T${time}`));

  it.each([
    ['07:00', 'before the expected return'],
    ['08:00', 'at the expected return'],
    ['09:59', '1 hour 59 minutes after it'],
  ])('is null at %s (%s)', (time) => {
    expect(late(time, null)).toBeNull();
  });

  it.each([
    ['10:00', 2, 2],
    ['10:59', 2, 2],
    ['11:00', 3, 3],
    ['13:30', 5, 5],
    ['14:00', 6, 6],
    ['17:30', 9, 6],
  ])('at %s: %i whole hours late, level %i (at most 6)', (time, hoursLate, level) => {
    expect(late(time, null)).toEqual({ hoursLate, level, lastEmailedLevel: null });
  });

  it('gives the last level emailed of the hike, null when none', () => {
    expect(late('11:30', 2)).toEqual({ hoursLate: 3, level: 3, lastEmailedLevel: 2 });
    expect(overdueOf({ expectedReturnAt: RETURN }, new Date(`${DAY}T11:30`)).lastEmailedLevel).toBeNull();
  });

  it('counts real hours across the change of daylight saving time (25 Oct 2026, 03:00 CEST → 02:00 CET)', () => {
    // Back expected at 01:30 CEST; 03:30 CET is 3 real hours later (only 2 on the clock).
    const overdue = overdueOf({ expectedReturnAt: '2026-10-25T01:30' }, new Date('2026-10-25T03:30'));
    expect(overdue).toMatchObject({ hoursLate: 3, level: 3 });
  });
});

// ---------------------------------------------------------------- one email per level

describe('checkOverdueHikes – one email to every warden per level', () => {
  it('emails nothing before 2 hours late, then every warden (only them) at exactly 2 hours', async () => {
    const out = await hike();

    at('09:59');
    await checkOverdueHikes();
    expect(capturedEmails()).toEqual([]);
    expect((await listActiveHikes()).map(({ overdue }) => overdue)).toEqual([null]);

    at('10:00');
    await checkOverdueHikes();
    expect(recipients(capturedEmails())).toEqual(wardenEmails());
    expect(capturedEmails().map(hoursLateIn)).toEqual([2, 2]);
    expect(await lastEmailedLevel(out.id)).toBe(2);
  });

  it('never emails the same level twice: the other checks of the hour send nothing', async () => {
    await hike();
    for (const time of ['10:00', '10:01', '10:30', '10:59']) {
      at(time);
      await checkOverdueHikes();
    }
    expect(alerts()).toHaveLength(2);
  });

  it('sends one email per level, at 2, 3, 4, 5 and 6 hours late, and nothing after 6 hours', async () => {
    const out = await hike();
    for (const time of ['10:00', '10:30', '11:00', '12:00', '12:45', '13:00', '14:00', '15:00', '16:00', '18:30']) {
      at(time);
      await checkOverdueHikes();
    }

    for (const warden of wardens) {
      expect(capturedEmails(warden.email).map(hoursLateIn)).toEqual([2, 3, 4, 5, 6]);
    }
    expect(await lastEmailedLevel(out.id)).toBe(6);
    expect(await recordedLevels(out.id)).toEqual([2, 3, 4, 5, 6]);
  });

  it('says who is late, how late, where they went, when they were expected and how to reach them (UI-8)', async () => {
    await hike({ partySize: 3 });
    at('10:00');
    await checkOverdueHikes();

    const [email] = capturedEmails(wardens[0].email);
    const content = `${email.subject}\n${email.text}`;
    for (const value of ['Luca Verdi', '2 hours late', 'Rifugio Quintino Sella', '08:00', '+39 333 123 4567',
      'Maria Verdi, +39 333 765 4321']) {
      expect(content).toContain(value);
    }
    expect(content).toMatch(/\b3 people\b/); // the party size
  });

  it('says when the party size was not given, and when the hiker is alone', async () => {
    await hike({ partySize: null });
    await hike({ partySize: 1, destination: 'Pian del Re' });
    at('10:00');
    await checkOverdueHikes();

    const [unknown, alone] = ['Rifugio Quintino Sella', 'Pian del Re'].map(
      (place) => alerts(capturedEmails(wardens[0].email)).find(({ text }) => text.includes(place)).text,
    );
    expect(unknown).toMatch(/party[^\n]*not given/i);
    expect(alone).toMatch(/party[^\n]*\b1\b/i);
    expect(`${unknown}\n${alone}`).not.toMatch(/null|undefined|NaN|1 people/);
  });

  it('emails each overdue hike on its own, with its own level', async () => {
    const two = await hike();
    const three = await hike({
      destination: 'Pian del Re',
      departureAt: `${DAY}T05:00`,
      expectedReturnAt: `${DAY}T07:00`,
    });
    at('10:00');
    await checkOverdueHikes();

    expect(alerts()).toHaveLength(4);
    const about = (place) => alerts(capturedEmails(wardens[0].email)).filter(({ text }) => text.includes(place));
    expect(about('Rifugio Quintino Sella').map(hoursLateIn)).toEqual([2]);
    expect(about('Pian del Re').map(hoursLateIn)).toEqual([3]);
    expect([await lastEmailedLevel(two.id), await lastEmailedLevel(three.id)]).toEqual([2, 3]);
  });

  it('emails nothing for a hike back in time, a hike less than 2 hours late or a cancelled one', async () => {
    const back = await hike();
    await hikeDao.complete(await getDb(), back.id, '2026-11-02T06:50:00.000Z'); // back at 07:50
    await hike({ departureAt: `${DAY}T09:00`, expectedReturnAt: `${DAY}T10:01` }); // 1 h 59 min late at 12:00
    const cancelled = await hike({ departureAt: `${DAY}T09:00`, expectedReturnAt: `${DAY}T09:30` });
    await hikeDao.complete(await getDb(), cancelled.id, '2026-11-02T07:00:00.000Z'); // 08:00, before its departure

    at('12:00');
    await checkOverdueHikes();
    expect(capturedEmails()).toEqual([]);
  });

  it('skips a hike whose hiker is back while the alerts of the same check are being sent', async () => {
    await hike();
    const back = await hike({ destination: 'Pian del Re' });
    const transport = testTransport();
    let arrival;
    transport.sendMail.mockImplementation(async (email) => {
      arrival ??= completeHike(luca, back.id); // during the first alert of this check
      await arrival;
      transport.sent.push(email);
    });
    at('10:00');
    await checkOverdueHikes();

    expect(transport.sent.filter(({ text }) => text.includes('Pian del Re'))).toEqual([]);
    expect(recipients(alerts(transport.sent))).toEqual(wardenEmails());
  });

  it('emails nothing after the safe arrival', async () => {
    const out = await hike();
    at('10:00');
    await checkOverdueHikes();
    at('10:30');
    await completeHike(luca, out.id);
    clearCapturedEmails();

    for (const time of ['11:00', '12:00', '14:00']) {
      at(time);
      await checkOverdueHikes();
    }
    expect(capturedEmails()).toEqual([]);
  });
});

// ---------------------------------------------------------------- downtime

describe('checkOverdueHikes – after a downtime of the server (PO issue #52)', () => {
  it('a hike found 4 hours late with no email: one email (level 4), levels 2 and 3 recorded without one', async () => {
    const out = await hike();
    at('12:10');
    await checkOverdueHikes();

    expect(recipients(capturedEmails())).toEqual(wardenEmails());
    expect(capturedEmails().map(hoursLateIn)).toEqual([4, 4]);
    expect(await recordedLevels(out.id)).toEqual([2, 3, 4]);
    expect(await lastEmailedLevel(out.id)).toBe(4);

    at('13:00');
    await checkOverdueHikes();
    expect(capturedEmails(wardens[0].email).map(hoursLateIn)).toEqual([4, 5]);
  });

  it('a hike found more than 6 hours late gets only the last alert, then nothing', async () => {
    const out = await hike();
    at('17:20'); // 9 hours late
    await checkOverdueHikes();
    at('18:00');
    await checkOverdueHikes();

    expect(recipients(capturedEmails())).toEqual(wardenEmails());
    expect(capturedEmails().map(hoursLateIn)).toEqual([9, 9]);
    expect(await recordedLevels(out.id)).toEqual([2, 3, 4, 5, 6]);
    expect(await lastEmailedLevel(out.id)).toBe(6);
  });
});

// ---------------------------------------------------------------- failures

describe('checkOverdueHikes – when an email cannot be sent', () => {
  it('nobody got it: nothing is recorded, the error is logged, and it is sent again at the next check', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await hike();
    testTransport(wardenEmails());
    at('10:00');
    await checkOverdueHikes();

    expect(await lastEmailedLevel(out.id)).toBeNull();
    expect(await recordedLevels(out.id)).toEqual([]);
    expect(logged).toHaveBeenCalled();

    setTransport(null);
    at('10:01');
    await checkOverdueHikes();
    expect(recipients(capturedEmails())).toEqual(wardenEmails());
    expect(await lastEmailedLevel(out.id)).toBe(2);
  });

  it('one warden of two got it: the level is recorded and only the other one is tried again, once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await hike();
    const [got, missed] = wardens.map(({ email }) => email);
    const transport = testTransport([missed]);
    at('10:00');
    await checkOverdueHikes();

    expect(transport.sent.map(({ to }) => to)).toEqual([got]);
    expect(await lastEmailedLevel(out.id)).toBe(2);

    setTransport(null);
    at('10:01');
    await checkOverdueHikes();
    at('10:02');
    await checkOverdueHikes();
    expect(capturedEmails().map(({ to }) => to)).toEqual([missed]);
    expect(capturedEmails().map(hoursLateIn)).toEqual([2]);
  });

  it('a warden still failing at the next hour gets the next level with everybody, not the old one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await hike();
    const missed = wardens[1].email;
    testTransport([missed]);
    for (const time of ['10:00', '10:20', '10:59']) {
      at(time);
      await checkOverdueHikes();
    }

    setTransport(null);
    at('11:00');
    await checkOverdueHikes();
    expect(recipients(capturedEmails())).toEqual(wardenEmails());
    expect(capturedEmails().map(hoursLateIn)).toEqual([3, 3]);
  });

  it('after the last level (6), a warden whose email failed is tried again only until the next hour', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await hike();
    for (const time of ['10:00', '11:00', '12:00', '13:00']) {
      at(time);
      await checkOverdueHikes();
    }
    testTransport([wardens[1].email]);
    at('14:00'); // level 6, the last one: one warden misses it
    await checkOverdueHikes();
    setTransport(null);
    clearCapturedEmails();

    at('15:00'); // the hour of level 6 is over: no retry, and no more levels
    await checkOverdueHikes();
    expect(capturedEmails()).toEqual([]);
  });

    it('with no warden account nothing is recorded and the error is logged; a new warden gets the alert', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await hike();
    await (await getDb()).run("UPDATE users SET role = 'employee' WHERE role = 'warden'");
    at('10:00');
    await checkOverdueHikes();

    expect(capturedEmails()).toEqual([]);
    expect(await lastEmailedLevel(out.id)).toBeNull();
    expect(logged).toHaveBeenCalled();

    const newWarden = await user('warden');
    at('10:05');
    await checkOverdueHikes();
    expect(capturedEmails().map(({ to }) => to)).toEqual([newWarden.email]);
  });
});

// ---------------------------------------------------------------- hiker returned (PO #69)

describe('completeHike – "hiker returned" email to the wardens (PO issue #69)', () => {
  it('a hiker back after an alert: every warden gets the "hiker returned" email, who and where', async () => {
    const out = await hike();
    at('11:00');
    await checkOverdueHikes();
    clearCapturedEmails();

    at('11:40');
    const completed = await completeHike(luca, out.id);

    expect(completed).toMatchObject({ id: out.id, state: 'completed', cancelled: false });
    expect(recipients(returnedEmails())).toEqual(wardenEmails());
    expect(alerts()).toEqual([]);
    const [email] = returnedEmails();
    expect(`${email.subject}\n${email.text}`).toContain('Luca Verdi');
    expect(email.text).toContain('Rifugio Quintino Sella');
  });

  it('no "hiker returned" email when no alert was sent: back in time, or late but before the first alert', async () => {
    const inTime = await hike({ expectedReturnAt: `${DAY}T16:00` });
    const late = await hike();
    at('10:30'); // 2 h 30 min late, but no check has run yet

    await completeHike(luca, inTime.id);
    await completeHike(luca, late.id);
    expect(capturedEmails()).toEqual([]);
  });

  it('if the "hiker returned" email cannot be sent, the safe arrival stays valid', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await hike();
    at('10:00');
    await checkOverdueHikes();
    testTransport(wardenEmails());

    at('10:30');
    await expect(completeHike(luca, out.id)).resolves.toMatchObject({ state: 'completed' });
    expect((await hikeDao.findById(await getDb(), out.id)).completedAt).not.toBeNull();
    expect(logged).toHaveBeenCalled();
  });

  it('safe arrival confirmed while the alert is being sent: the "hiker returned" email follows the alert', async () => {
    const out = await hike();
    let arrival;
    const transport = testTransport();
    // The hiker confirms the safe arrival while the alert email is on its way.
    transport.sendMail.mockImplementation(async ({ to, subject, text }) => {
      arrival ??= completeHike(luca, out.id);
      await arrival;
      transport.sent.push({ to, subject, text });
    });
    at('10:00');
    await checkOverdueHikes();

    await expect(arrival).resolves.toMatchObject({ state: 'completed' });
    const kinds = transport.sent.map((email) => (isReturned(email) ? 'returned' : 'alert'));
    expect(kinds).toEqual(['alert', 'alert', 'returned', 'returned']);
    expect(recipients(returnedEmails(transport.sent))).toEqual(wardenEmails());
  });
});

// ---------------------------------------------------------------- the check every minute

describe('startOverdueChecks – the check every minute', () => {
  it('checks every minute by default', () => {
    expect(CHECK_EVERY_MS).toBe(60 * 1000);
  });

  it('checks at once when started (catching up after a downtime), then at every interval; stop ends it', async () => {
    await hike();
    at('12:00');
    const stop = startOverdueChecks(20);
    await vi.waitFor(() => expect(capturedEmails().map(hoursLateIn)).toEqual([4, 4]));

    at('13:00');
    await vi.waitFor(() => expect(capturedEmails().map(hoursLateIn)).toEqual([4, 4, 5, 5]));

    await stop();
    at('14:00');
    await sleep(100);
    expect(capturedEmails()).toHaveLength(4);
  });

  it('never runs two checks at the same time: a slow mail server does not get the same level twice', async () => {
    await hike();
    const transport = testTransport();
    transport.sendMail.mockImplementation(async (email) => {
      await sleep(60);
      transport.sent.push(email);
    });
    at('10:00');
    const stop = startOverdueChecks(5);
    await sleep(250);
    await stop();

    expect(recipients(transport.sent)).toEqual(wardenEmails());
  });

  it('logs a check that fails and keeps checking at the next interval', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    // A hike the API would refuse (back at 02:30 on 29 Mar 2026, an hour skipped by daylight saving time), saved
    // through the DAO: reading its expected return fails, so the whole check fails.
    const broken = await hike({ departureAt: '2026-03-29T01:00', expectedReturnAt: '2026-03-29T02:30' });
    setNow('2026-03-29T10:00');
    const stop = startOverdueChecks(20);
    await vi.waitFor(() => expect(logged).toHaveBeenCalled());

    await hikeDao.complete(await getDb(), broken.id, '2026-03-29T07:00:00.000Z');
    await hike({ departureAt: '2026-03-29T05:00', expectedReturnAt: '2026-03-29T08:00' });
    await vi.waitFor(() => expect(recipients(capturedEmails())).toEqual(wardenEmails()));
    await stop();
  });

  it('stop waits for the check in progress', async () => {
    const out = await hike();
    const transport = testTransport();
    transport.sendMail.mockImplementation(async (email) => {
      await sleep(50);
      transport.sent.push(email);
    });
    at('10:00');
    const stop = startOverdueChecks(60 * 1000);
    await stop();

    expect(transport.sent).toHaveLength(2);
    expect(await recordedLevels(out.id)).toEqual([2]);
  });
});
