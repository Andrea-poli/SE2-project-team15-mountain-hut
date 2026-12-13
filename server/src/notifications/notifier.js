// Hooks called by the services after a change is committed: one email to the hiker for each booking event (PO issue
// #41: MH-03 BE1 confirmation of MH-01; MH-06 BE2 change; MH-08 BE1 cancellation), one to the wardens when an overdue
// hiker is back (MH-24, PO issue #69).
// They must never throw: if the email fails, the booking (or its change, its cancellation, the safe arrival) stays
// valid (planning 4.3 B).
import { sendMail } from './mailer.js';
import { bookingCancelledEmail } from './templates/bookingCancelled.js';
import { bookingChangedEmail, bookingConfirmedEmail } from './templates/bookingConfirmed.js';
import { hikerReturnedEmail } from './templates/overdueHiker.js';

/**
 * Sends the email built by `makeEmail` to the hiker. Never throws: errors are logged for the staff (never shown
 * to the hiker) and give false. Temporary hikers (MH-07, phone bookings) have no email: nothing is sent.
 * @param {(booking: object, hiker: object) => { subject: string, text: string }} makeEmail
 * @param {string} kind name of the email in the log, e.g. 'Confirmation'
 * @returns {Promise<boolean>} true if the email was sent, false if it could not be sent
 */
async function sendBookingEmail(makeEmail, kind, booking, hiker) {
  try {
    if (!hiker?.email) return false;
    const { subject, text } = makeEmail(booking, hiker);
    await sendMail({ to: hiker.email, subject, text });
    return true;
  } catch (err) {
    console.error(`${kind} email for booking ${booking?.id} not sent:`, err);
    return false;
  }
}

/**
 * MH-03: after a booking is created.
 * @param {object} booking the created booking, as returned by GET /api/bookings/:id
 * @param {object} hiker   { id, firstName, lastName, email }
 * @returns {Promise<boolean>} true if the email was sent, false if it could not be sent
 */
export async function bookingConfirmed(booking, hiker) {
  return sendBookingEmail(bookingConfirmedEmail, 'Confirmation', booking, hiker);
}

/**
 * MH-06: after a change of a booking, with the new details.
 * @param {object} booking the changed booking, as returned by GET /api/bookings/:id
 * @param {object} hiker   { id, firstName, lastName, email }
 * @returns {Promise<boolean>} true if the email was sent, false if it could not be sent
 */
export async function bookingChanged(booking, hiker) {
  return sendBookingEmail(bookingChangedEmail, 'Change', booking, hiker);
}

/**
 * MH-08: after a booking is cancelled.
 * @param {object} booking the cancelled booking, as returned by GET /api/bookings/:id
 * @param {object} hiker   { id, firstName, lastName, email }
 * @returns {Promise<boolean>} true if the email was sent, false if it could not be sent
 */
export async function bookingCancelled(booking, hiker) {
  return sendBookingEmail(bookingCancelledEmail, 'Cancellation', booking, hiker);
}

/**
 * Sends the same email to every warden (MH-24). Never throws: the ones not sent are logged.
 * @param {string[]} wardens their addresses (userDao.findWardenEmails)
 * @param {{ subject: string, text: string }} email
 * @param {string} what name of the email in the log
 * @returns {Promise<string[]>} the addresses that got it
 */
export async function emailWardens(wardens, { subject, text }, what) {
  const results = await Promise.allSettled(wardens.map((to) => sendMail({ to, subject, text })));
  for (const result of results.filter(({ status }) => status === 'rejected')) {
    console.error(`${what} email not sent:`, result.reason);
  }
  return wardens.filter((_, i) => results[i].status === 'fulfilled');
}

/**
 * MH-24: after a hiker the wardens were alerted about has confirmed the safe arrival (PO issue #69).
 * @param {object} hike  the completed hike, of hikeDao
 * @param {object} hiker { firstName, lastName, phone }
 * @param {string} confirmedAt hut-local 'YYYY-MM-DDTHH:MM'
 * @param {string[]} wardens their addresses
 * @returns {Promise<boolean>} true if at least one warden got it
 */
export async function hikerReturned(hike, hiker, confirmedAt, wardens) {
  const delivered = await emailWardens(
    wardens,
    hikerReturnedEmail(hike, hiker, confirmedAt),
    `Hiker returned (hike ${hike.id})`,
  );
  return delivered.length > 0;
}
