// Hikes registered by hikers (MH-20 to MH-24), their party members and overdue notifications: SQL only, no business
// rules (planning 4.4). Results are camelCase.
// departureAt and expectedReturnAt are hut-local 'YYYY-MM-DDTHH:MM' (contract), so they compare as text.
// completedAt and createdAt are ISO strings of now() (clock.js). The `state` of a hike (planned, inProgress,
// completed) depends on the clock and is computed by the service, not here.
//
// Every function returns hikes in the same shape:
//   { id, hikerId, destination, route, passagePoints, departureAt, expectedReturnAt, partySize, completedAt,
//     createdAt }
// partySize is null when the hiker did not give it (MH-23). findActive adds the hiker
// ({ id, firstName, lastName, email, phone, notes, emergencyContact }) and lastEmailedLevel (MH-24).
// Party members: { firstName, lastName, phone }, each null when not given (findPartyMembers, findPartyMembersOf).

const HIKE_COLUMNS = `h.id, h.hiker_id, h.destination, h.route, h.passage_points, h.departure_at,
  h.expected_return_at, h.party_size, h.completed_at, h.created_at`;

function hikeFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    hikerId: row.hiker_id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points,
    departureAt: row.departure_at,
    expectedReturnAt: row.expected_return_at,
    partySize: row.party_size,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

/** @returns {Promise<object | null>} the hike, or null */
export async function findById(db, id) {
  return hikeFromRow(await db.get(`SELECT ${HIKE_COLUMNS} FROM hikes h WHERE h.id = ?`, [id]));
}

/**
 * Saves a new hike with its party members and returns it like findById (without the members: findPartyMembers).
 * The texts are saved as given: trimming, empty passage points as null and the length limits belong to the service
 * (empty texts are refused by the schema). Call it inside a transaction (withTransaction, transaction.js) when
 * there are party members: the hike and its members are saved together or not at all.
 * @param {{ hikerId: number, destination: string, route: string, passagePoints?: string | null,
 *           departureAt: string, expectedReturnAt: string, partySize?: number | null, createdAt: string,
 *           partyMembers?: { firstName?: string | null, lastName?: string | null, phone?: string | null }[] }} hike
 */
export async function create(db, { hikerId, destination, route, passagePoints = null, departureAt, expectedReturnAt,
  partySize = null, createdAt, partyMembers = [] }) {
  const { lastID } = await db.run(
    `INSERT INTO hikes (hiker_id, destination, route, passage_points, departure_at, expected_return_at, party_size,
       created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [hikerId, destination, route, passagePoints, departureAt, expectedReturnAt, partySize, createdAt],
  );
  await savePartyMembers(db, lastID, partyMembers);
  return findById(db, lastID);
}

/**
 * Saves the party members of a hike (MH-23), in the order of the list. A value not given is saved as null; the
 * service checks the values first: a member with no value at all, or an empty text, makes SQLite throw
 * 'CHECK constraint failed'. Call it inside the transaction that saves the hike.
 * @param {{ firstName?: string | null, lastName?: string | null, phone?: string | null }[]} members  may be empty
 */
export async function savePartyMembers(db, hikeId, members) {
  for (const { firstName = null, lastName = null, phone = null } of members) {
    await db.run('INSERT INTO hike_party_members (hike_id, first_name, last_name, phone) VALUES (?, ?, ?, ?)', [
      hikeId,
      firstName,
      lastName,
      phone,
    ]);
  }
}

/**
 * The party members of a hike, in the order they were entered; [] when none (or an unknown hike).
 * @returns {Promise<{ firstName: string | null, lastName: string | null, phone: string | null }[]>}
 */
export async function findPartyMembers(db, hikeId) {
  const rows = await db.all(
    'SELECT first_name, last_name, phone FROM hike_party_members WHERE hike_id = ? ORDER BY id',
    [hikeId],
  );
  return rows.map((row) => ({ firstName: row.first_name, lastName: row.last_name, phone: row.phone }));
}

/**
 * The party members of several hikes at once (lists of hikes), as findPartyMembers.
 * @param {number[]} hikeIds  may be empty
 * @returns {Promise<Map<number, { firstName: string | null, lastName: string | null, phone: string | null }[]>>}
 *   hike id → its members; a hike without members is not in the map
 */
export async function findPartyMembersOf(db, hikeIds) {
  const members = new Map();
  if (hikeIds.length === 0) return members;
  const rows = await db.all(
    `SELECT hike_id, first_name, last_name, phone FROM hike_party_members
     WHERE hike_id IN (${hikeIds.map(() => '?').join(', ')})
     ORDER BY hike_id, id`,
    hikeIds,
  );
  for (const row of rows) {
    if (!members.has(row.hike_id)) members.set(row.hike_id, []);
    members.get(row.hike_id).push({ firstName: row.first_name, lastName: row.last_name, phone: row.phone });
  }
  return members;
}

/**
 * Replaces the party of a hike (MH-23): sets partySize (null = none), removes the members saved before and saves
 * `members` (savePartyMembers). Call it inside a transaction, so the old party stays if a member is refused.
 */
export async function replaceParty(db, hikeId, partySize, members) {
  await db.run('UPDATE hikes SET party_size = ? WHERE id = ?', [partySize, hikeId]);
  await db.run('DELETE FROM hike_party_members WHERE hike_id = ?', [hikeId]);
  await savePartyMembers(db, hikeId, members);
}

/**
 * Every hike of one hiker, for "My hikes" (MH-20): first the ones not completed (soonest departure first),
 * then the completed ones (most recent departure first).
 */
export async function findByHiker(db, hikerId) {
  const rows = await db.all(
    `SELECT ${HIKE_COLUMNS} FROM hikes h
     WHERE h.hiker_id = ?
     ORDER BY h.completed_at IS NOT NULL,
              CASE WHEN h.completed_at IS NULL THEN h.departure_at END,
              h.departure_at DESC,
              h.id`,
    [hikerId],
  );
  return rows.map(hikeFromRow);
}

/**
 * The hikes started at `nowLocal` (hut-local 'YYYY-MM-DDTHH:MM', departure included) and not completed, also
 * after their expected return (MH-21), with the hiker's details. Earliest expected return first.
 * lastEmailedLevel is the highest level in overdue_alerts (MH-24), null when none: the levels missed during a downtime
 * are lower than the one emailed with them (PO #52), so it is always the last level emailed to the warden.
 */
export async function findActive(db, nowLocal) {
  const rows = await db.all(
    `SELECT ${HIKE_COLUMNS}, u.first_name, u.last_name, u.email, u.phone, u.notes, u.emergency_contact,
       (SELECT MAX(a.level) FROM overdue_alerts a WHERE a.hike_id = h.id) AS last_emailed_level
     FROM hikes h JOIN users u ON u.id = h.hiker_id
     WHERE h.completed_at IS NULL AND h.departure_at <= ?
     ORDER BY h.expected_return_at, h.departure_at, h.id`,
    [nowLocal],
  );
  return rows.map((row) => ({
    ...hikeFromRow(row),
    hiker: {
      id: row.hiker_id,
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      phone: row.phone,
      notes: row.notes,
      emergencyContact: row.emergency_contact,
    },
    lastEmailedLevel: row.last_emailed_level,
  }));
}

/**
 * Marks a hike as completed at `completedAt` (MH-22). True only for the first call: a hike already completed
 * (or an unknown id) gives false and keeps its first completedAt.
 */
export async function complete(db, id, completedAt) {
  const { changes } = await db.run('UPDATE hikes SET completed_at = ? WHERE id = ? AND completed_at IS NULL', [
    completedAt,
    id,
  ]);
  return changes > 0;
}

/**
 * Records that the overdue `level` (hours after the expected return, 2 to 6) of a hike was handled at `recordedAt`
 * (MH-24): emailed to the warden, or missed during a downtime of the server and recorded without email (PO issue
 * #52). True only the first time for that hike and level: a second call gives false and keeps the first recordedAt.
 * A level out of 2–6 makes SQLite throw 'CHECK constraint failed', an unknown hike 'FOREIGN KEY constraint failed'.
 * Which levels are due and which one is emailed is decided by the service.
 */
export async function recordOverdueAlert(db, hikeId, level, recordedAt) {
  const { changes } = await db.run(
    'INSERT INTO overdue_alerts (hike_id, level, recorded_at) VALUES (?, ?, ?) ON CONFLICT (hike_id, level) DO NOTHING',
    [hikeId, level, recordedAt],
  );
  return changes > 0;
}

/**
 * True when at least one overdue level of the hike was recorded (MH-24), i.e. the warden has been alerted about it.
 */
export async function hasOverdueAlerts(db, hikeId) {
  return Boolean(await db.get('SELECT 1 FROM overdue_alerts WHERE hike_id = ?', [hikeId]));
}
