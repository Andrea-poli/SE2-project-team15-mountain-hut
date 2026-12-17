// Mock of GET /api/public/slots/:id/availability (VITE_USE_MOCKS=true): same answers and errors as the
// contract, no server needed. Only loaded through a dynamic import in api/availability.js.
// Slots come from the publicSlots mock and the seats taken from bookingStore.js (shared with the bookings mock),
// so the check, the time menu and a booking made in mock mode always agree.
// TODO: remove when MH-04 BE1 is on dev, together with all mocks if the team drops mock mode.
import { ApiError } from '../client.js';
import { allocateSeats } from './utils/bookingAllocation.js';
import { loadBookings, TABLES } from './bookingStore.js';
import { listPublicSlots } from './publicSlots.js';

const DELAY_MS = 300;
const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY_MS));

const NOT_AVAILABLE = { available: false, split: [] };

/** Mock slot id → date (the ids of the publicSlots mock are YYYYMMDD * 10 + turn). */
function dateOfSlot(slotId) {
  const text = String(Math.floor(slotId / 10));
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
}

/** Seats taken at a table of the slot by the bookings of mock mode, except `ignoreBookingId`'s. */
function taken(slotId, tableId, ignoreBookingId) {
  return loadBookings()
    .filter((b) => b.slot.id === slotId && b.id !== ignoreBookingId && b.status === 'confirmed') // MH-08: cancelled = free
    .flatMap((b) => b.tables)
    .filter((t) => t.slotTableId === tableId)
    .reduce((sum, t) => sum + t.seats, 0);
}

// ignoreBookingId (mock only, not in the API): the bookings mock passes it when a booking is changed (MH-06),
// so that booking's own seats count as free.
export async function checkAvailability(slotId, partySize, { ignoreBookingId } = {}) {
  await wait();
  if (!Number.isInteger(slotId) || slotId < 1) throw new ApiError(400, 'id must be a positive integer');
  if (!Number.isInteger(partySize) || partySize < 1) throw new ApiError(400, 'partySize must be a positive integer');

  let slots;
  try {
    slots = await listPublicSlots(dateOfSlot(slotId));
  } catch {
    throw new ApiError(404, 'Slot not found');
  }
  const slot = slots.find((s) => s.id === slotId);
  if (!slot) throw new ApiError(404, 'Slot not found');
  if (slot.bookingState !== 'bookable') return NOT_AVAILABLE; // full, or closed for the user (2 h, staff: started)

  const free = TABLES.map((table) => ({
    ...table,
    freeSeats: table.seats - taken(slotId, table.id, ignoreBookingId),
  }));
  const split = allocateSeats(free, partySize);
  if (!split) return NOT_AVAILABLE;
  return {
    available: true,
    split,
  };
}
