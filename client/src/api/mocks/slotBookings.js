// Mock of GET /api/staff/slots/{id}/bookings (MH-13), shaped like SlotBookings in openapi.yaml.
import { ApiError } from '../client.js';
import { currentUser } from './bookings.js';
import { listSlots } from './slots.js';
import { areRequirementsValid } from '../../utils/validation.js';
import { allocateSeats, reallocateSeats } from './utils/bookingAllocation.js';

let demoSlotId;
const changedBookings = new Map();

function slotBookingFixtures(slot) {
  const [table1, table2, table3, , table5] = slot.tables;
  const firstPartySeats = Math.max(1, Math.floor(table1.seats / 2));
  const secondPartySeats = table1.seats - firstPartySeats;
  const slotSummary = {
    id: slot.id,
    date: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    label: slot.label,
  };
  const hiker = (id, firstName, lastName, phone, temporary = false) => ({
    id,
    firstName,
    lastName,
    email: temporary ? null : `${firstName.toLowerCase()}@example.com`,
    phone,
    temporary,
  });

  return [
    {
      id: 501,
      slot: slotSummary,
      partySize: firstPartySeats,
      tables: [{ slotTableId: table1.id, tableName: table1.name, seats: firstPartySeats }],
      requirements: [],
      status: 'confirmed',
      createdAt: '2026-11-30T08:00:00Z',
      hiker: hiker(101, 'Alice', 'Martin', '+39 333 1000001'),
    },
    secondPartySeats > 0 && {
      id: 502,
      slot: slotSummary,
      partySize: secondPartySeats,
      tables: [{ slotTableId: table1.id, tableName: table1.name, seats: secondPartySeats }],
      requirements: slot.tables.length < 4
        ? [{ hasAllergies: true, description: '1 peanut allergy' }]
        : [],
      status: 'confirmed',
      createdAt: '2026-11-30T08:30:00Z',
      hiker: hiker(102, 'David', 'Rossi', '+39 333 1000002'),
    },
    table2 && {
      id: 503,
      slot: slotSummary,
      partySize: Math.max(1, Math.floor(table2.seats / 2)),
      tables: [{
        slotTableId: table2.id,
        tableName: table2.name,
        seats: Math.max(1, Math.floor(table2.seats / 2)),
      }],
      requirements: [{ hasAllergies: false, description: '1 vegetarian' }],
      status: 'confirmed',
      createdAt: '2026-11-30T09:00:00Z',
      hiker: hiker(103, 'Giulia', 'Bianchi', '+39 333 1000003', true),
    },
    slot.tables.length >= 4 && {
      id: 504,
      slot: slotSummary,
      partySize: table3.seats,
      tables: [{ slotTableId: table3.id, tableName: table3.name, seats: table3.seats }],
      requirements: [{ hasAllergies: true, description: '1 peanut allergy' }],
      status: 'confirmed',
      createdAt: '2026-11-30T09:30:00Z',
      hiker: hiker(104, 'Marco', 'Verdi', '+39 333 1000004'),
    },
    table5 && {
      id: 506,
      slot: slotSummary,
      partySize: Math.min(5, table5.seats),
      tables: [{ slotTableId: table5.id, tableName: table5.name, seats: Math.min(5, table5.seats) }],
      requirements: [],
      status: 'confirmed',
      createdAt: '2026-11-30T09:45:00Z',
      hiker: hiker(106, 'Sara', 'Costa', '+39 333 1000006'),
    },
    {
      id: 505,
      slot: slotSummary,
      partySize: 3,
      tables: [],
      requirements: [],
      status: 'cancelled',
      createdAt: '2026-11-30T10:00:00Z',
      hiker: hiker(105, 'Paolo', 'Neri', '+39 333 1000005'),
    },
  ].filter(Boolean);
}

export async function getSlotBookings(id) {
  const user = currentUser();
  if (!user) throw new ApiError(401, 'Not logged in');
  if (user.role === 'hiker') throw new ApiError(403, 'Staff only');
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'id must be a positive integer');

  const slots = await listSlots('0000-01-01', '9999-12-31');
  const slot = slots.find((item) => item.id === id);
  if (!slot) throw new ApiError(404, 'Slot not found');

  if (demoSlotId === undefined) {
    const futureSlots = slots.filter((item) => !item.past && item.status === 'open');
    const demoSlot =
      futureSlots.find((item) => item.tables.length >= 4 && item.tables[0].seats >= 6) ??
      futureSlots.find((item) => item.tables.length >= 4) ??
      futureSlots.find((item) => item.tables.length >= 3 && item.tables[0].seats >= 4) ??
      futureSlots.find((item) => item.tables.length > 0) ??
      slots[0];
    demoSlotId = demoSlot?.id ?? null;
  }

  const fixtures = id === demoSlotId ? slotBookingFixtures(slot) : [];
  const bookings = fixtures
    .filter((booking) => booking.status === 'confirmed' && !changedBookings.has(booking.id))
    .concat([...changedBookings.values()].filter((booking) => booking.slot.id === id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  const tables = slot.tables.map((table) => {
    const bookedSeats = bookings
      .flatMap((booking) => booking.tables)
      .filter((allocation) => allocation.slotTableId === table.id)
      .reduce((total, allocation) => total + allocation.seats, 0);
    return { ...table, bookedSeats, freeSeats: table.seats - bookedSeats };
  });
  const bookedSeats = tables.reduce((total, table) => total + table.bookedSeats, 0);
  const freeSeats = tables.reduce((total, table) => total + table.freeSeats, 0);

  return {
    slot: { ...slot, bookedSeats, freeSeats, tables },
    bookings,
  };
}

/**
 * Applies the staff booking-change contract in memory, including the same seat reallocation rule as the API.
 * The changed booking's current seats are released before its allocation is recomputed.
 */
export async function changeStaffBooking(id, change = {}) {
  const user = currentUser();
  if (!user) throw new ApiError(401, 'Not logged in');
  if (user.role === 'hiker') throw new ApiError(403, 'Staff only');
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'id must be a positive integer');

  const fields = ['slotId', 'partySize', 'requirements'];
  if (!fields.some((field) => change[field] !== undefined)) throw new ApiError(400, 'Nothing to change');
  if (change.slotId !== undefined && (!Number.isInteger(change.slotId) || change.slotId < 1)) {
    throw new ApiError(400, 'slotId must be a positive integer');
  }
  if (change.partySize !== undefined && (!Number.isInteger(change.partySize) || change.partySize < 1)) {
    throw new ApiError(400, 'partySize must be a positive integer');
  }
  if (change.requirements !== undefined && !areRequirementsValid(change.requirements)) {
    throw new ApiError(400, 'Each requirement needs hasAllergies (true or false) and a description');
  }

  let booking = changedBookings.get(id);
  if (!booking) {
    const slots = await listSlots('0000-01-01', '9999-12-31');
    for (const slot of slots) {
      const found = (await getSlotBookings(slot.id)).bookings.find((item) => item.id === id);
      if (found) {
        booking = found;
        break;
      }
    }
  }
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (booking.status === 'cancelled') throw new ApiError(400, 'A cancelled booking cannot be changed');

  const slots = await listSlots('0000-01-01', '9999-12-31');
  const currentSlot = slots.find((slot) => slot.id === booking.slot.id);
  if (!currentSlot) throw new ApiError(404, 'Slot not found');
  if (currentSlot.past) throw new ApiError(400, 'Bookings can be changed only until the slot starts');

  const targetSlotId = change.slotId ?? booking.slot.id;
  const target = await getSlotBookings(targetSlotId);
  if (target.slot.past) throw new ApiError(400, 'This slot has already started');
  if (targetSlotId !== booking.slot.id && target.slot.status !== 'open') {
    throw new ApiError(400, 'This slot is closed');
  }
  if (
    target.bookings.some(
      (item) => item.id !== booking.id && item.hiker.id === booking.hiker.id,
    )
  ) {
    throw new ApiError(409, 'This hiker already has a booking for this slot');
  }

  const partySize = change.partySize ?? booking.partySize;
  const tables = targetSlotId === booking.slot.id
    ? reallocateSeats(target.slot.tables, booking.tables, partySize)
    : allocateSeats(target.slot.tables, partySize);
  if (!tables) throw new ApiError(409, 'Not enough seats available for this party');

  const updated = {
    ...booking,
    slot: {
      id: target.slot.id,
      date: target.slot.date,
      startTime: target.slot.startTime,
      endTime: target.slot.endTime,
      label: target.slot.label,
    },
    partySize,
    tables,
    requirements: change.requirements === undefined
      ? booking.requirements
      : change.requirements.map(({ hasAllergies, description }) => ({
        hasAllergies,
        description: description.trim(),
      })),
  };
  changedBookings.set(id, updated);
  return updated;
}
