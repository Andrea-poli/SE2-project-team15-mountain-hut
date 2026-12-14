// Mock of GET /api/staff/slots/{id}/bookings (MH-13), shaped like SlotBookings in openapi.yaml.
import { ApiError } from '../client.js';
import { currentUser } from './bookings.js';
import { listSlots } from './slots.js';

const DEMO_SLOT_ID = 2;

function slotBookingFixtures(slot) {
  const [table1, table2, table3, , table5] = slot.tables;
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
      partySize: 4,
      tables: [{ slotTableId: table1.id, tableName: table1.name, seats: 4 }],
      requirements: [],
      status: 'confirmed',
      createdAt: '2026-11-30T08:00:00Z',
      hiker: hiker(101, 'Alice', 'Martin', '+39 333 1000001'),
    },
    {
      id: 502,
      slot: slotSummary,
      partySize: 2,
      tables: [{ slotTableId: table1.id, tableName: table1.name, seats: 2 }],
      requirements: [],
      status: 'confirmed',
      createdAt: '2026-11-30T08:30:00Z',
      hiker: hiker(102, 'David', 'Rossi', '+39 333 1000002'),
    },
    {
      id: 503,
      slot: slotSummary,
      partySize: 2,
      tables: [{ slotTableId: table2.id, tableName: table2.name, seats: 2 }],
      requirements: [{ hasAllergies: false, description: '1 vegetarian' }],
      status: 'confirmed',
      createdAt: '2026-11-30T09:00:00Z',
      hiker: hiker(103, 'Giulia', 'Bianchi', '+39 333 1000003', true),
    },
    {
      id: 504,
      slot: slotSummary,
      partySize: 4,
      tables: [{ slotTableId: table3.id, tableName: table3.name, seats: 4 }],
      requirements: [{ hasAllergies: true, description: '1 peanut allergy' }],
      status: 'confirmed',
      createdAt: '2026-11-30T09:30:00Z',
      hiker: hiker(104, 'Marco', 'Verdi', '+39 333 1000004'),
    },
    {
      id: 506,
      slot: slotSummary,
      partySize: 5,
      tables: [{ slotTableId: table5.id, tableName: table5.name, seats: 5 }],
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
  ];
}

export async function getSlotBookings(id) {
  const user = currentUser();
  if (!user) throw new ApiError(401, 'Not logged in');
  if (user.role === 'hiker') throw new ApiError(403, 'Staff only');
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'id must be a positive integer');

  const slots = await listSlots('0000-01-01', '9999-12-31');
  const slot = slots.find((item) => item.id === id);
  if (!slot) throw new ApiError(404, 'Slot not found');

  const fixtures = id === DEMO_SLOT_ID ? slotBookingFixtures(slot) : [];
  const bookings = fixtures.filter((booking) => booking.status === 'confirmed');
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
