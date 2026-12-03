// MH-11 BE1 – meal times and menus for the public meals page.
// Every open slot of the range with its times, label, `past`, booking state and menu (MH-10, null when not written
// yet). No seat counts and no tables (openapi: Meal).
import { now } from '../clock.js';
import { getDb } from '../dao/db.js';
import * as slotDao from '../dao/slotDao.js';
import { bookingState } from './availability.js';
import { hasStarted } from './slotService.js';

/**
 * @param {string} from first date, 'YYYY-MM-DD' (already validated by the route)
 * @param {string} to last date, 'YYYY-MM-DD' (inclusive)
 * @param {{ staff?: boolean }} [role] staff (employee, warden): bookingState allows booking until the slot starts
 *   (MH-07); otherwise up to 2 h before (MH-01). `past` is the same for everyone.
 * @returns {Promise<{ id: number, date: string, startTime: string, endTime: string, label: string,
 *   past: boolean, bookingState: 'bookable' | 'full' | 'tooLate', menu: string | null }[]>}
 *   ordered by date, then start time (slotDao order)
 */
export async function listMeals(from, to, role = {}) {
  const db = await getDb();
  const at = now(); // one "now" for the whole answer: past and bookingState agree
  // findInRange gives each slot its tables, which bookingState needs for the free seats.
  const slots = (await slotDao.findInRange(db, from, to)).filter((slot) => slot.status === 'open');
  const meals = [];
  for (const slot of slots) {
    const { id, date, startTime, endTime, label, menu } = slot;
    meals.push({
      id,
      date,
      startTime,
      endTime,
      label,
      past: hasStarted(slot, at),
      bookingState: await bookingState(db, slot, at, role),
      menu: menu ?? null,
    });
  }
  return meals;
}
