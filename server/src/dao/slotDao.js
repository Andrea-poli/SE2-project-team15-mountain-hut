// Slots and their tables: SQL only, no business rules (planning 4.4). Results are camelCase.
import { BOOKING_STATUS } from './bookingDao.js';

// Every function returns slots with their tables, in the same shape:
//   { id, date, startTime, endTime, label, status, menu, tables: [{ id, name, seats }] }
// menu is the text written by the staff (MH-10), or null when the slot has none.
// Slots are ordered by date and start time, tables in the order they were entered (id).
// Rules such as "open slots only", the 2 h deadline, `past` or the overlap check belong to the services.

const SLOT_COLUMNS = 's.id, s.date, s.start_time, s.end_time, s.label, s.status, s.menu';

function slotFromRow(row, tables) {
  return {
    id: row.id,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    label: row.label,
    status: row.status,
    menu: row.menu,
    tables,
  };
}

/**
 * Reads the slots matching `where` and their tables with two queries (not one per slot).
 * `where` is a condition on the slots table, alias s, with ? placeholders for params.
 */
async function findSlots(db, where, params) {
  const rows = await db.all(
    `SELECT ${SLOT_COLUMNS} FROM slots s WHERE ${where} ORDER BY s.date, s.start_time, s.id`,
    params,
  );
  if (rows.length === 0) return [];

  const tableRows = await db.all(
    `SELECT t.id, t.slot_id, t.name, t.seats
     FROM slot_tables t JOIN slots s ON s.id = t.slot_id
     WHERE ${where}
     ORDER BY t.id`,
    params,
  );
  const tablesBySlot = new Map(rows.map((row) => [row.id, []]));
  for (const { id, slot_id: slotId, name, seats } of tableRows) {
    tablesBySlot.get(slotId).push({ id, name, seats });
  }
  return rows.map((row) => slotFromRow(row, tablesBySlot.get(row.id)));
}

/** @returns {Promise<object | null>} the slot with its tables, or null */
export async function findById(db, id) {
  const [slot] = await findSlots(db, 's.id = ?', [id]);
  return slot ?? null;
}

/** All the slots of one day ('YYYY-MM-DD'), any status. */
export async function findByDate(db, date) {
  return findSlots(db, 's.date = ?', [date]);
}

/** All the slots from `from` to `to` included ('YYYY-MM-DD'), any status. */
export async function findInRange(db, from, to) {
  return findSlots(db, 's.date BETWEEN ? AND ?', [from, to]);
}

/**
 * Inserts a slot and its tables and returns it like findById.
 * Call it inside withTransaction (transaction.js), together with the overlap check of the service:
 * the slot and its tables are saved together or not at all.
 * menu: the text to save as given (null = no menu, the default); the menu rules belong to the service.
 * @param {{ date: string, startTime: string, endTime: string, label: string,
 *           status?: 'open' | 'closed', menu?: string | null, tables: { name: string, seats: number }[] }} slot
 */
export async function create(db, { date, startTime, endTime, label, status = 'open', menu = null, tables }) {
  const { lastID: slotId } = await db.run(
    'INSERT INTO slots (date, start_time, end_time, label, status, menu) VALUES (?, ?, ?, ?, ?, ?)',
    [date, startTime, endTime, label, status, menu],
  );
  for (const { name, seats } of tables) {
    await db.run('INSERT INTO slot_tables (slot_id, name, seats) VALUES (?, ?, ?)', [slotId, name, seats]);
  }
  return findById(db, slotId);
}

/**
 * Ids of the given slots that have at least one confirmed booking (cancelled ones do not count).
 * @param {number[]} slotIds
 * @returns {Promise<Set<number>>}
 */
export async function idsWithConfirmedBookings(db, slotIds) {
  if (slotIds.length === 0) return new Set();
  const rows = await db.all(
    `SELECT DISTINCT slot_id FROM bookings WHERE status = ? AND slot_id IN (${slotIds.map(() => '?').join(', ')})`,
    [BOOKING_STATUS.CONFIRMED, ...slotIds],
  );
  return new Set(rows.map((row) => row.slot_id));
}

/**
 * Deletes a slot with its tables and its cancelled bookings (MH-09: a copy replaces a schedule).
 * Call it inside withTransaction, only for a slot without confirmed bookings: with one, SQLite refuses
 * the delete (bookings.slot_id ON DELETE RESTRICT), so a booked slot can never disappear by mistake.
 */
export async function remove(db, id) {
  await db.run('DELETE FROM bookings WHERE slot_id = ? AND status <> ?', [id, BOOKING_STATUS.CONFIRMED]);
  await db.run('DELETE FROM slots WHERE id = ?', [id]);
}

/**
 * Replaces the menu of a slot (MH-10); null clears it. The text is saved as given: trimming, the empty-text
 * rule and the length limit belong to the service (an empty text is refused by the schema).
 * @param {string | null} menu
 * @returns {Promise<object | null>} the slot like findById, or null when there is no slot with this id
 */
export async function setMenu(db, id, menu) {
  const { changes } = await db.run('UPDATE slots SET menu = ? WHERE id = ?', [menu, id]);
  return changes > 0 ? findById(db, id) : null;
}

/**
 * Menus already written, to reuse (MH-10, GET /api/slots/menus): each different text once, with the most
 * recent slot that has it (date, start time, then id), the most recent first, at most `limit`.
 * `q` keeps only the texts that contain it, ignoring case (lower() of SQLite: A-Z only, not accented letters);
 * an empty `q` keeps them all.
 * @returns {Promise<{ menu: string, slotId: number, date: string, startTime: string, label: string }[]>}
 */
export async function findPreviousMenus(db, { q = '', limit = 20 } = {}) {
  const rows = await db.all(
    `SELECT menu, id, date, start_time, label FROM (
       SELECT s.menu, s.id, s.date, s.start_time, s.label,
              ROW_NUMBER() OVER (PARTITION BY s.menu ORDER BY s.date DESC, s.start_time DESC, s.id DESC) AS n
       FROM slots s
       WHERE s.menu IS NOT NULL AND instr(lower(s.menu), lower(?)) > 0
     )
     WHERE n = 1
     ORDER BY date DESC, start_time DESC, id DESC
     LIMIT ?`,
    [q, limit],
  );
  return rows.map((row) => ({
    menu: row.menu,
    slotId: row.id,
    date: row.date,
    startTime: row.start_time,
    label: row.label,
  }));
}
