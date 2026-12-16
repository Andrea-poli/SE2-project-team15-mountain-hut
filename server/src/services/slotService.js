// Slot creation, copy of a week (MH-09), time-derived slot state and occupancy (MH-12).
import { now } from '../clock.js';
import * as bookingDao from '../dao/bookingDao.js';
import { getDb } from '../dao/db.js';
import * as slotDao from '../dao/slotDao.js';
import { withTransaction } from '../dao/transaction.js';
import { BadRequest, Conflict, NotFound } from '../errors.js';

const MESSAGES = {
  invalidSlot: 'Slot details are required',
  endBeforeStart: 'endTime must be after startTime',
  slotStarted: 'Slot must start in the future',
  noTables: 'A slot needs at least one table',
  invalidTable: 'Each table needs a name and a positive number of seats',
  duplicateTableNames: 'Table names must be unique within the slot',
  overlap: 'Overlaps an existing slot',
  sameWeek: 'Choose a different week to copy into',
  targetHasBookings: 'The target week has bookings: its schedule cannot be replaced',
  invalidMenu: 'menu must be a text or null',
  menuTooLong: 'The menu cannot exceed 2000 characters',
  slotNotFound: 'Slot not found',
  previousMenuQueryTooLong: 'q cannot exceed 100 characters',
  menuOfStartedSlot: 'The menu of a slot that has started cannot be changed',
};

/**
 * Whether the slot's start has arrived or passed, using the hut-local clock.
 * The slot shape is { date: 'YYYY-MM-DD', startTime: 'HH:MM' }.
 * `current` lets a caller use one now() for a whole request.
 */
export function hasStarted(slot, current = now()) {
  const [year, month, day] = slot.date.split('-').map(Number);
  const [hours, minutes] = slot.startTime.split(':').map(Number);
  const start = new Date(year, month - 1, day, hours, minutes);
  return start.getTime() <= current.getTime();
}

/**
 * The slots with their occupancy (MH-12): bookedSeats and freeSeats for each table and for the whole slot, from
 * the confirmed bookings only (a cancelled booking frees its seats), past slots included. One query for all the
 * slots. Almost full and full are decided by the client from the two numbers (openapi.yaml, "Occupancy").
 * @param {object[]} slots as slotDao returns them
 * @returns {Promise<object[]>} the same slots, in the same order, with bookedSeats and freeSeats added
 */
export async function withOccupancy(slots) {
  const allocations = await bookingDao.allocationsForSlots(
    await getDb(),
    slots.map((slot) => slot.id),
  );
  const booked = new Map(allocations.map(({ slotTableId, seats }) => [slotTableId, seats]));
  return slots.map((slot) => {
    const tables = slot.tables.map((table) => {
      const bookedSeats = booked.get(table.id) ?? 0;
      return { ...table, bookedSeats, freeSeats: table.seats - bookedSeats };
    });
    const sum = (key) => tables.reduce((total, table) => total + table[key], 0);
    return { ...slot, bookedSeats: sum('bookedSeats'), freeSeats: sum('freeSeats'), tables };
  });
}

/** Tables in natural name order: T2 before T10 (numbers compared as numbers), then by id. */
function naturalTableOrder(tables) {
  return [...tables].sort(
    (left, right) =>
      left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' }) || left.id - right.id,
  );
}

/**
 * The Slot of the contract, for every staff answer that has one (/api/slots, MH-13 slot page): occupancy (MH-12),
 * past, tables in natural name order. Same order as `slots`.
 * @param {object[]} slots as slotDao returns them
 */
export async function slotAnswers(slots) {
  return (await withOccupancy(slots)).map((slot) => ({
    ...slot,
    past: hasStarted(slot),
    tables: naturalTableOrder(slot.tables),
  }));
}

/** slotAnswers for one slot. */
export async function slotAnswer(slot) {
  const [answer] = await slotAnswers([slot]);
  return answer;
}

/**
 * Checks a new slot, its optional menu included (issue #123: same rules as setSlotMenu, MH-10).
 * @returns {string | null} the menu as it is stored: trimmed, null when missing, null or blank
 */
function validateNewSlot(slot) {
  if (!slot || typeof slot !== 'object') throw new BadRequest(MESSAGES.invalidSlot);
  const { date, startTime, endTime, tables } = slot;

  if (endTime <= startTime) throw new BadRequest(MESSAGES.endBeforeStart);
  if (hasStarted({ date, startTime })) throw new BadRequest(MESSAGES.slotStarted);
  if (!Array.isArray(tables) || tables.length === 0) throw new BadRequest(MESSAGES.noTables);

  const names = new Set();
  for (const table of tables) {
    if (
      !table ||
      typeof table.name !== 'string' ||
      table.name.trim() === '' ||
      !Number.isInteger(table.seats) ||
      table.seats <= 0
    ) {
      throw new BadRequest(MESSAGES.invalidTable);
    }
    const name = table.name.trim();
    if (names.has(name)) throw new BadRequest(MESSAGES.duplicateTableNames);
    names.add(name);
  }
  return slot.menu === undefined ? null : normalizeMenu(slot.menu);
}

/** True when two slots of the same day overlap. Adjacent turns (one ends when the other starts) do not. */
function overlap(a, b) {
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

/**
 * Creates a slot and its tables atomically. Adjacent turns are allowed; an
 * overlap exists only when each slot starts before the other one ends.
 * The menu is optional (issue #123): missing, null or blank text = no menu.
 */
export async function createSlot(slot) {
  const menu = validateNewSlot(slot);
  const db = await getDb();

  return withTransaction(db, async (transactionDb) => {
    const sameDaySlots = await slotDao.findByDate(transactionDb, slot.date);
    if (sameDaySlots.some((existing) => overlap(slot, existing))) throw new Conflict(MESSAGES.overlap);

    return slotDao.create(transactionDb, {
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      label: slot.label.trim(),
      menu,
      tables: slot.tables.map(({ name, seats }) => ({ name: name.trim(), seats })),
    });
  });
}

// ---------------------------------------------------------------- MH-09: copy a week

const DAY_MS = 86_400_000;

// Calendar arithmetic on 'YYYY-MM-DD' strings, in UTC: a day is always 24 h, so a DST change never moves a date.
const toDay = (isoDate) => Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS;
const fromDay = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Monday ('YYYY-MM-DD') of the week of a date: weeks are Monday to Sunday. */
function mondayOf(isoDate) {
  const day = toDay(isoDate);
  const weekday = (new Date(day * DAY_MS).getUTCDay() + 6) % 7; // Monday = 0 … Sunday = 6
  return fromDay(day - weekday);
}

/**
 * Copies every slot of the week of `sourceWeek`, with its tables, into the week of `targetWeek` (MH-09).
 * Each slot keeps its weekday, times and label; bookings are never copied.
 * The target week's schedule is replaced (PO, issue #45): its slots that have not started are deleted, unless
 * one of them has a confirmed booking, then the copy is refused (409) and nothing changes. Slots that have
 * already started are never touched. A source slot that would not start in the future is skipped ('past');
 * one that would overlap a target slot already under way is skipped too ('overlap', a rare case).
 * Everything happens in one transaction.
 * @param {string} sourceWeek any date of the source week ('YYYY-MM-DD', already validated)
 * @param {string} targetWeek any date of the target week
 * @returns {Promise<{ created: object[], replaced: object[], skipped: { date, startTime, endTime, label, reason }[] }>}
 */
export async function copyWeek(sourceWeek, targetWeek) {
  const sourceMonday = mondayOf(sourceWeek);
  const targetMonday = mondayOf(targetWeek);
  if (sourceMonday === targetMonday) throw new BadRequest(MESSAGES.sameWeek);
  const shift = toDay(targetMonday) - toDay(sourceMonday); // days between the two weeks
  const sunday = (monday) => fromDay(toDay(monday) + 6);

  const db = await getDb();
  return withTransaction(db, async (transactionDb) => {
    const sourceSlots = await slotDao.findInRange(transactionDb, sourceMonday, sunday(sourceMonday));
    const targetSlots = await slotDao.findInRange(transactionDb, targetMonday, sunday(targetMonday));

    // The existing schedule: replaced only if no slot that has not started has a confirmed booking.
    const replaced = targetSlots.filter((slot) => !hasStarted(slot));
    const booked = await slotDao.idsWithConfirmedBookings(
      transactionDb,
      replaced.map((slot) => slot.id),
    );
    if (booked.size > 0) throw new Conflict(MESSAGES.targetHasBookings);
    for (const slot of replaced) await slotDao.remove(transactionDb, slot.id);
    const kept = targetSlots.filter((slot) => hasStarted(slot)); // already under way: never touched

    const created = [];
    const skipped = [];
    for (const source of sourceSlots) {
      const copy = {
        date: fromDay(toDay(source.date) + shift),
        startTime: source.startTime,
        endTime: source.endTime,
        label: source.label,
      };
      let reason = null;
      if (hasStarted(copy)) reason = 'past';
      else if (kept.some((other) => other.date === copy.date && overlap(copy, other))) reason = 'overlap';

      if (reason) {
        skipped.push({ ...copy, reason });
      } else {
        const tables = source.tables.map(({ name, seats }) => ({ name, seats }));
        created.push(await slotDao.create(transactionDb, { ...copy, tables }));
      }
    }
    return { created, replaced, skipped };
  });
}

// ---------------------------------------------------------------- MH-10: set or clear a slot menu

const MENU_MAX_LENGTH = 2000;
const PREVIOUS_MENU_QUERY_MAX_LENGTH = 100;
const PREVIOUS_MENU_LIMIT = 20;

/**
 * The menu as it is stored: trimmed, and null for null or blank text. Its length is checked after trimming.
 * Used when a menu is set (MH-10) and when a slot is created with its menu (issue #123).
 */
function normalizeMenu(menu) {
  if (menu !== null && typeof menu !== 'string') throw new BadRequest(MESSAGES.invalidMenu);

  const trimmed = menu === null ? null : menu.trim();
  const normalized = trimmed === '' ? null : trimmed;
  if (normalized !== null && normalized.length > MENU_MAX_LENGTH) {
    throw new BadRequest(MESSAGES.menuTooLong);
  }
  return normalized;
}

/**
 * Replaces or clears the menu of one slot. Menu length is checked after trimming;
 * null and blank text are stored as null.
 */
export async function setSlotMenu(slotId, menu) {
  const normalized = normalizeMenu(menu);

  const db = await getDb();
  return withTransaction(db, async (transactionDb) => {
    const existing = await slotDao.findById(transactionDb, slotId);
    if (!existing) throw new NotFound(MESSAGES.slotNotFound);
    if (hasStarted(existing)) throw new Conflict(MESSAGES.menuOfStartedSlot);

    return slotDao.setMenu(transactionDb, slotId, normalized);
  });
}

/** Lists previous menus for reuse, with the optional trimmed text filter. */
export async function listPreviousMenus(query) {
  if (query !== undefined && typeof query !== 'string') {
    throw new BadRequest(MESSAGES.previousMenuQueryTooLong);
  }
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (trimmed.length > PREVIOUS_MENU_QUERY_MAX_LENGTH) {
    throw new BadRequest(MESSAGES.previousMenuQueryTooLong);
  }
  return slotDao.findPreviousMenus(await getDb(), { q: trimmed, limit: PREVIOUS_MENU_LIMIT });
}
