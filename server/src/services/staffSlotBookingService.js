// MH-13 (staff): the reservations of a slot (BE1) and the staff change of a reservation (BE2). Messages and status
// codes follow openapi.yaml 0.4.1 (GET /api/staff/slots/{id}/bookings, PATCH /api/staff/bookings/{id}).
// PO issue #60: the staff change reservations only until the slot starts, never adding seats or tables, and every
// change is emailed to the hiker; people are never moved across the tables by hand: when people are added or
// removed, the allocation algorithm seats the booking again (PO issues #60 and #48).
import { now } from '../clock.js';
import * as bookingDao from '../dao/bookingDao.js';
import { getDb } from '../dao/db.js';
import * as slotDao from '../dao/slotDao.js';
import { withTransaction } from '../dao/transaction.js';
import * as userDao from '../dao/userDao.js';
import { BadRequest, Conflict, NotFound } from '../errors.js';
import { bookingChanged } from '../notifications/notifier.js';
import { MESSAGES as MY_BOOKINGS_MESSAGES, reseatAndSave, validateChange } from './myBookingsService.js';
import { hasStarted, slotAnswer } from './slotService.js';

export const MESSAGES = {
  slotNotFound: 'Slot not found',
  bookingNotFound: 'Booking not found',
  cancelled: MY_BOOKINGS_MESSAGES.cancelled,
  changeTooLate: 'Bookings can be changed only until the slot starts',
  slotClosed: 'This slot is closed',
  slotStarted: 'This slot has already started',
  alreadyBooked: 'This hiker already has a booking for this slot',
};

/** A booking of the staff answers (openapi StaffSlotBooking): the Booking, without hikerId, with its hiker. */
async function withHiker(db, { hikerId, ...booking }) {
  return { ...booking, hiker: await userDao.findHikerSummaryById(db, hikerId) };
}

/** The "booking changed" email of MH-06, after the commit. A temporary hiker has no email: nothing is sent. */
async function emailChange(db, { hikerId, ...booking }) {
  await bookingChanged(booking, await userDao.findById(db, hikerId)); // never throws (notifier.js)
}

/** SlotBookings of the contract: the Slot with its occupancy (MH-12) and its confirmed bookings, oldest first. */
async function slotBookingsAnswer(db, slot) {
  const bookings = [];
  for (const booking of await bookingDao.findConfirmedBySlot(db, slot.id)) bookings.push(await withHiker(db, booking));
  return { slot: await slotAnswer(slot), bookings };
}

// ---------------------------------------------------------------- BE1: the reservations of a slot

/**
 * GET /api/staff/slots/{id}/bookings (MH-13 BE1, mockup UI-2): the slot with its occupancy and tables, and its
 * confirmed bookings with the hiker (name, phone, temporary), party size, seats per table and requirements.
 * Started and past slots too: the page shows them read only.
 * @param {number} slotId
 */
export async function listSlotBookings(slotId) {
  const db = await getDb();
  const slot = await slotDao.findById(db, slotId);
  if (!slot) throw new NotFound(MESSAGES.slotNotFound);
  return slotBookingsAnswer(db, slot);
}

// ---------------------------------------------------------------- BE2: the staff change of a reservation

/**
 * PATCH /api/staff/bookings/{id} (MH-13 BE2): the MH-06 change for the booking of any hiker, temporary ones too,
 * with the same body and rules except the 48-hour window: the staff change a booking until its slot starts, and a
 * new slot must exist, have no other booking of the same hiker, be open and not have started (PO issue #60).
 * The change is a new booking in that slot (PO issue #48, reseatAndSave of MH-06): 409 if the party does not fit,
 * and the booking stays as it was (one transaction). After the commit the hiker gets the "booking changed" email.
 * @param {number} bookingId
 * @param {unknown} body { slotId?, partySize?, requirements? }
 * @returns {Promise<object>} the changed booking with its hiker (openapi StaffSlotBooking)
 */
export async function changeStaffBooking(bookingId, body) {
  const change = validateChange(body);
  const db = await getDb();

  let saved;
  try {
    saved = await withTransaction(db, async () => {
      const booking = await bookingDao.findById(db, bookingId);
      if (!booking) throw new NotFound(MESSAGES.bookingNotFound);
      if (booking.status !== bookingDao.BOOKING_STATUS.CONFIRMED) throw new BadRequest(MESSAGES.cancelled);
      const at = now();
      if (hasStarted(booking.slot, at)) throw new BadRequest(MESSAGES.changeTooLate);

      const slot = await slotDao.findById(db, change.slotId ?? booking.slot.id);
      if (!slot) throw new NotFound(MESSAGES.slotNotFound);
      if (slot.id !== booking.slot.id) {
        // Same order as a staff booking (MH-07): "already booked" first, then closed, then started.
        if (await bookingDao.hasConfirmedBooking(db, slot.id, booking.hikerId)) {
          throw new Conflict(MESSAGES.alreadyBooked);
        }
        if (slot.status !== 'open') throw new BadRequest(MESSAGES.slotClosed);
        if (hasStarted(slot, at)) throw new BadRequest(MESSAGES.slotStarted);
      }
      return reseatAndSave(db, booking, slot, change);
    });
  } catch (err) {
    if (bookingDao.isSecondBooking(err)) throw new Conflict(MESSAGES.alreadyBooked);
    throw err;
  }

  await emailChange(db, saved);
  return withHiker(db, saved);
}
