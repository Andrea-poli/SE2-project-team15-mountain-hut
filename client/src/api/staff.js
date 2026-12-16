// Staff endpoints (MH-07): search hikers and create bookings for them.
// POST /api/staff/bookings: Exactly one of hikerId | newHiker | temporaryHiker.
// GET /api/staff/hikers?q=: Search by name, phone, email (min 2 chars).
// GET /api/staff/hikes/active (MH-21): hikers on a hike now.
// GET /api/staff/hikes/overdue (MH-24): the overdue ones, for the popup of the staff pages.
import { apiFetch, useMocks } from './client.js';

const mocks = () =>
  import.meta.env.VITE_USE_MOCKS === 'true'
    ? import('./mocks/staff.js')
    : Promise.reject(new Error('Mocks are off'));

// Its own mock file: the active hikes page does not load the phone library of mocks/staff.js.
const hikeMocks = () =>
  import.meta.env.VITE_USE_MOCKS === 'true'
    ? import('./mocks/activeHikes.js')
    : Promise.reject(new Error('Mocks are off'));

/** Get a slot with its confirmed reservations and table occupancy (GET /api/staff/slots/{id}/bookings). */
export async function getSlotBookings(id) {
  if (useMocks) return (await mocks()).getSlotBookings(Number(id));
  return apiFetch(`/api/staff/slots/${encodeURIComponent(id)}/bookings`);
}

/**
 * Search for hikers by name, phone or email. Query must have at least 2 chars.
 * Returns up to 20 HikerSummary objects, sorted by last name then first name.
 * Throws ApiError (400 if q is too short, 401/403 for auth).
 */
export async function searchHikers(q) {
  if (useMocks) return (await mocks()).searchHikers(q);
  return apiFetch(`/api/staff/hikers?q=${encodeURIComponent(q)}`);
}

/**
 * Create a booking for a hiker (existing, new, or temporary).
 * Body: exactly one of hikerId | newHiker | temporaryHiker, plus slotId, partySize, optional requirements.
 * Returns StaffBooking (includes hiker and generatedPassword if newHiker was sent).
 * Throws ApiError (400/401/403/404/409).
 */
export async function createStaffBooking(body) {
  if (useMocks) return (await mocks()).createStaffBooking(body);
  return apiFetch('/api/staff/bookings', { method: 'POST', body });
}

/**
 * Change a staff booking.
 * PATCH /api/staff/bookings/{id}: slotId, partySize and optional requirements.
 * Returns the updated StaffSlotBooking.
 * Throws ApiError (400/401/403/404/409).
 */
export async function changeStaffBooking(id, change) {
  if (useMocks) return (await mocks()).changeStaffBooking(Number(id), change);
  return apiFetch(`/api/staff/bookings/${encodeURIComponent(id)}`, { method: 'PATCH', body: change });
}

/**
 * Hikes in progress (departed and not completed, also after their expected return), with the hiker's contacts.
 * Returns ActiveHike[], earliest expected return first (then departure, then id).
 * Throws ApiError (401/403).
 */
export async function listActiveHikes() {
  if (useMocks) return (await hikeMocks()).listActiveHikes();
  return apiFetch('/api/staff/hikes/active');
}

/**
 * Overdue hikes (2 hours or more after the expected return), the same items as listActiveHikes with `overdue`
 * never null, in the same order (the most late first).
 * Returns ActiveHike[]. Throws ApiError (401/403).
 */
export async function listOverdueHikes() {
  if (useMocks) return (await hikeMocks()).listOverdueHikes();
  return apiFetch('/api/staff/hikes/overdue');
}
