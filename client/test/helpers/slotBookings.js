// A slot with its reservations as GET /api/staff/slots/{id}/bookings returns it (openapi SlotBookings, contract
// 0.4.1; phones in E.164, as the server saves them), shared by the MH-13 FT1 tests (StaffSlotPage.test.jsx,
// StaffChangeReservationPage.test.jsx).
// "Now" is NOW: Tue 3 Nov 2026, 10:00 in the hut; the dinner is on Thu 5 Nov.
export const NOW = new Date(2026, 10, 3, 10, 0);
export const DAY = '2026-11-05';

const summary = (slot) => ({
  id: slot.id, date: slot.date, startTime: slot.startTime, endTime: slot.endTime, label: slot.label,
});

/** A Slot of the staff (MH-12 occupancy): `free` per table; booked = seats − free. */
export function staffSlot({ id = 3, date = DAY, startTime = '19:00', endTime = '20:30', label = 'Dinner',
  status = 'open', past = false, tables = [[1, 'T1', 4, 0], [2, 'T2', 4, 1], [3, 'T3', 6, 4]] } = {}) {
  const slotTables = tables.map(([tableId, name, seats, free]) => ({
    id: tableId, name, seats, bookedSeats: seats - free, freeSeats: free,
  }));
  const seats = slotTables.reduce((sum, table) => sum + table.seats, 0);
  const freeSeats = slotTables.reduce((sum, table) => sum + table.freeSeats, 0);
  return { id, date, startTime, endTime, label, status, menu: null, past, bookedSeats: seats - freeSeats, freeSeats,
    tables: slotTables };
}

export const DINNER = staffSlot();

export const MARCO = {
  id: 4, firstName: 'Marco', lastName: 'Rossi', email: 'marco.rossi@example.com', phone: '+393331234567',
  temporary: false,
};
export const GIORGIO = { id: 5, firstName: 'Giorgio', lastName: null, email: null, phone: null, temporary: true };
export const ANNA = {
  id: 6, firstName: 'Anna', lastName: 'Bianchi', email: 'anna@example.com', phone: '+393471112222',
  temporary: false,
};

/** A StaffSlotBooking of `slot`: seats as [[tableId, seats], …], with the table names of the slot. */
export function staffBooking({ id, hiker, slot = DINNER, seats, requirements = [], status = 'confirmed' }) {
  const tables = seats.map(([slotTableId, count]) => ({
    slotTableId, tableName: slot.tables.find((table) => table.id === slotTableId).name, seats: count,
  }));
  return {
    id, slot: summary(slot), partySize: tables.reduce((sum, table) => sum + table.seats, 0), tables, requirements,
    status, createdAt: '2026-11-01T09:00:00.000Z', hiker,
  };
}

// Dinner: T1 (4) full with Marco's 4, T2 (4) Marco 1 + Giorgio 2, T3 (6) Anna 2 → 9 of 14 booked, 5 free.
export const MARCO_BOOKING = staffBooking({
  id: 101, hiker: MARCO, seats: [[1, 4], [2, 1]],
  requirements: [
    { hasAllergies: true, description: '1 peanut allergy' },
    { hasAllergies: false, description: '2 vegetarians' },
  ],
});
export const GIORGIO_BOOKING = staffBooking({ id: 102, hiker: GIORGIO, seats: [[2, 2]] });
export const ANNA_BOOKING = staffBooking({ id: 103, hiker: ANNA, seats: [[3, 2]] });

export const DINNER_BOOKINGS = { slot: DINNER, bookings: [MARCO_BOOKING, GIORGIO_BOOKING, ANNA_BOOKING] };
