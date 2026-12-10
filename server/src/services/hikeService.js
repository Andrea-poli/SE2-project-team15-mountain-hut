// Hikes registered by hikers (MH-20 BE1 register, BE2 "My hikes"; MH-21 BE1 active hikes for the staff; MH-24 BE1
// overdue hikers): validation, the hut-local clock, the state of a hike, the overdue rule.
// Messages and status codes follow openapi.yaml (POST /api/hikes). The SQL is in hikeDao.js.
// departureAt and expectedReturnAt are hut-local 'YYYY-MM-DDTHH:MM', so they compare as text (like the DAO).
import { now, parseLocalDateTime } from '../clock.js';
import { getDb } from '../dao/db.js';
import * as hikeDao from '../dao/hikeDao.js';
import * as userDao from '../dao/userDao.js';
import { BadRequest, Conflict, NotFound } from '../errors.js';
import { withTransaction } from '../dao/transaction.js';
import { hikerReturned } from '../notifications/notifier.js';

// Length limits after trimming (openapi.yaml NewHike, team choice).
const MAX_LENGTH = { destination: 100, route: 500, passagePoints: 500 };

export const MESSAGES = {
  pastDeparture: 'The departure must be in the future',
  returnBeforeDeparture: 'expectedReturnAt must be after departureAt',
  hikeNotFound: 'Hike not found',
  alreadyCompleted: 'The hike is already completed',
  overlap: 'This hike overlaps another of your hikes',
};

const pad = (n) => String(n).padStart(2, '0');

/** A Date as hut-local 'YYYY-MM-DDTHH:MM' (config.js sets TZ to the hut's time zone). */
export function localDateTime(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A required text: trimmed, not empty, at most MAX_LENGTH[field] characters. */
function requiredText(value, field) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text === '') throw new BadRequest(`${field} is required`);
  if (text.length > MAX_LENGTH[field]) throw new BadRequest(`${field} must be at most ${MAX_LENGTH[field]} characters`);
  return text;
}

/** An optional text: missing, null or empty after trimming → null. */
function optionalText(value, field) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new BadRequest(`${field} must be text`);
  const text = value.trim();
  if (text.length > MAX_LENGTH[field]) throw new BadRequest(`${field} must be at most ${MAX_LENGTH[field]} characters`);
  return text === '' ? null : text;
}

/** A real hut-local date and time, YYYY-MM-DDTHH:MM (impossible dates and the DST gap are refused: clock.js). */
function dateTime(value, field) {
  if (parseLocalDateTime(value).error) throw new BadRequest(`${field} must be YYYY-MM-DDTHH:MM`);
  return value;
}

/**
 * Body of POST /api/hikes → { destination, route, passagePoints, departureAt, expectedReturnAt }, or 400.
 * The departure must be after the current minute (`nowLocal`): a hike is registered before it starts
 * (PO issue #62, MH-20 clarification).
 */
export function validateNewHike(body, nowLocal) {
  const fields = body !== null && typeof body === 'object' ? body : {};
  const hike = {
    destination: requiredText(fields.destination, 'destination'),
    route: requiredText(fields.route, 'route'),
    passagePoints: optionalText(fields.passagePoints, 'passagePoints'),
    departureAt: dateTime(fields.departureAt, 'departureAt'),
    expectedReturnAt: dateTime(fields.expectedReturnAt, 'expectedReturnAt'),
  };
  if (hike.departureAt <= nowLocal) throw new BadRequest(MESSAGES.pastDeparture);
  if (hike.expectedReturnAt <= hike.departureAt) throw new BadRequest(MESSAGES.returnBeforeDeparture);
  return hike;
}

/**
 * True when the hike was completed while still planned, before its departure: for the PO it has been cancelled
 * (MH-22 clarification, PO issue #53; openapi.yaml 0.3.1 Hike.cancelled). completedAt is an ISO time (UTC) and
 * departureAt hut-local, so completedAt is turned into hut-local time before comparing them.
 */
export function isCancelled(hike) {
  return Boolean(hike.completedAt) && localDateTime(new Date(hike.completedAt)) < hike.departureAt;
}

/** planned before the departure, inProgress from the departure (included), completed once confirmed (MH-22). */
export function hikeState(hike, nowLocal) {
  if (hike.completedAt) return 'completed';
  return hike.departureAt <= nowLocal ? 'inProgress' : 'planned';
}

/** A hike of hikeDao as the hiker sees it (openapi.yaml Hike): with its state and `cancelled`, without hikerId. */
export function toHike(hike, nowLocal) {
  const { id, destination, route, passagePoints, departureAt, expectedReturnAt, completedAt, createdAt } = hike;
  return {
    id,
    destination,
    route,
    passagePoints,
    departureAt,
    expectedReturnAt,
    state: hikeState(hike, nowLocal),
    cancelled: isCancelled(hike),
    completedAt,
    createdAt,
  };
}

/**
 * The hiker declares their hike completed (MH-22 BE1). From inProgress it is the safe arrival; from planned, for the PO
 * the hike has been cancelled (MH-22 clarification, PO issue #53): `cancelled` of the answer tells them apart. Either
 * way it leaves the active hikes of the staff (MH-21). Only once: hikeDao.complete updates only a hike not completed
 * yet, so a second call (also a double click) gets 409 and the first completedAt stays.
 * If the warden was alerted that the hiker was overdue (MH-24), they get a "hiker returned" email after the commit
 * (PO issue #69); if it cannot be sent the safe arrival stays valid (notifier.js).
 * @param {{ id: number, firstName: string, lastName?: string | null, phone?: string | null }} hiker the logged-in one
 * @param {number} id the hike
 * @throws {NotFound} unknown hike, or another hiker's (the answer does not reveal that it exists)
 * @throws {Conflict} the hike is already completed
 */
export async function completeHike(hiker, id) {
  const db = await getDb();
  const current = now();
  const completedAt = current.toISOString();
  const { hike, wardens } = await withTransaction(db, async (transactionDb) => {
    const found = await hikeDao.findById(transactionDb, id);
    if (found?.hikerId !== hiker.id) throw new NotFound(MESSAGES.hikeNotFound);
    if (!(await hikeDao.complete(transactionDb, id, completedAt))) throw new Conflict(MESSAGES.alreadyCompleted);
    // Nobody to tell when the hike was never overdue, or no overdue email was sent.
    const alerted = await hikeDao.hasOverdueAlerts(transactionDb, id);
    return { hike: { ...found, completedAt }, wardens: alerted ? await userDao.findWardenEmails(transactionDb) : [] };
  });

  const nowLocal = localDateTime(current);
  if (wardens.length > 0) await hikerReturned(hike, hiker, nowLocal, wardens);
  return toHike(hike, nowLocal);
}

/**
 * True when two hikes share some time: [departureAt, expectedReturnAt) of one meets the other's. Touching hikes
 * (one back at 12:00, the next leaving at 12:00) do not overlap. Hut-local times compare as text.
 */
export function overlaps(a, b) {
  return a.departureAt < b.expectedReturnAt && b.departureAt < a.expectedReturnAt;
}

/**
 * Registers a planned hike for `hiker` (MH-20). No booking at the hut is needed. The hike must not overlap another
 * hike of the hiker that is not completed (PO issue #62: the latest one is refused); a completed or cancelled hike
 * does not count. Read and write in one transaction, so two registrations at once cannot both pass the check.
 * Returns the new hike, always planned (the departure is in the future).
 * @param {{ id: number }} hiker the logged-in hiker
 * @param {unknown} body { destination, route, passagePoints?, departureAt, expectedReturnAt }
 * @throws {BadRequest} invalid body, departure not in the future, expected return not after the departure
 * @throws {Conflict} the hike overlaps another of the hiker's hikes
 */
export async function registerHike(hiker, body) {
  const current = now();
  const nowLocal = localDateTime(current);
  const hike = validateNewHike(body, nowLocal);
  const saved = await withTransaction(await getDb(), async (db) => {
    const mine = await hikeDao.findByHiker(db, hiker.id);
    if (mine.some((other) => !other.completedAt && overlaps(hike, other))) throw new Conflict(MESSAGES.overlap);
    return hikeDao.create(db, { ...hike, hikerId: hiker.id, createdAt: current.toISOString() });
  });
  return toHike(saved, nowLocal);
}

/**
 * Every hike of `hiker` for "My hikes" (MH-20 BE2), each with its state at this minute: first the planned and
 * in-progress ones (soonest departure first), then the completed ones (most recent departure first; order of the DAO).
 * @param {{ id: number }} hiker the logged-in hiker
 */
export async function listMyHikes(hiker) {
  const nowLocal = localDateTime(now());
  const hikes = await hikeDao.findByHiker(await getDb(), hiker.id);
  return hikes.map((hike) => toHike(hike, nowLocal));
}

// ---------- MH-24: overdue hikers ----------

const HOUR_MS = 60 * 60 * 1000;
export const FIRST_OVERDUE_LEVEL = 2; // hours after the expected return: the hiker is considered missing (MH-24)
export const LAST_OVERDUE_LEVEL = 6; // the last warden email; later the level stays 6

/**
 * The overdue data of an active hike (hikeDao.findActive: started, not completed) at `current` (openapi.yaml
 * ActiveHike.overdue): null until 2 hours after the expected return, that minute included. hoursLate are the whole
 * hours since the expected return (real time, so a change of daylight saving time counts as it is); level is
 * hoursLate, at most 6. lastEmailedLevel is the highest level in overdue_alerts (findActive), null before the first
 * email. A completed hike is never active, so it is never overdue (safe arrival, MH-22).
 * @param {{ expectedReturnAt: string, lastEmailedLevel?: number | null }} hike
 * @param {Date} current now() of clock.js
 * @returns {{ hoursLate: number, level: number, lastEmailedLevel: number | null } | null}
 */
export function overdueOf(hike, current) {
  const { date: expectedReturn } = parseLocalDateTime(hike.expectedReturnAt);
  const hoursLate = Math.floor((current.getTime() - expectedReturn.getTime()) / HOUR_MS);
  if (hoursLate < FIRST_OVERDUE_LEVEL) return null;
  return {
    hoursLate,
    level: Math.min(hoursLate, LAST_OVERDUE_LEVEL),
    lastEmailedLevel: hike.lastEmailedLevel ?? null,
  };
}

/**
 * The hikes in progress for the staff (MH-21 BE1, openapi.yaml ActiveHike): started at their planned departure (PO
 * issue #53) and not completed, also after the expected return, each with the hiker's contact details and its
 * overdue data (MH-24, null while the hike is not overdue). Earliest expected return first, then departure, then id
 * (order of the DAO), so the overdue hikes come first. Hikes not started yet and cancelled ones (completed before the
 * departure) are never in the list, so they are never overdue.
 */
export async function listActiveHikes() {
  const current = now();
  const nowLocal = localDateTime(current);
  const hikes = await hikeDao.findActive(await getDb(), nowLocal);
  return hikes.map((hike) => ({ ...toHike(hike, nowLocal), overdue: overdueOf(hike, current), hiker: hike.hiker }));
}

/**
 * The overdue hikes for the popup of the staff pages (MH-24 BE1, GET /api/staff/hikes/overdue): the active hikes
 * with overdue not null, in the same order (the latest first). Reading them sends no email (that is the check of BE2).
 */
export async function listOverdueHikes() {
  return (await listActiveHikes()).filter((hike) => hike.overdue);
}
