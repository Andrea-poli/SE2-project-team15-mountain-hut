// Text helpers for bookings, shared by the confirmation page (MH-01) and the availability page (MH-04).
// Hikers see the seat split ("2 + 3 + 1 seats"), never table names (openapi Allocation).

/** [{seats: 3}] → "3 seats at one table"; [{seats: 2}, {seats: 3}] → "2 + 3 seats". */
export function seatSplitText(tables) {
  const seats = (tables ?? []).map((t) => t.seats);
  if (seats.length === 0) return '';
  const total = seats.reduce((sum, n) => sum + n, 0);
  const unit = total === 1 ? 'seat' : 'seats';
  return seats.length === 1 ? `${total} ${unit} at one table` : `${seats.join(' + ')} ${unit}`;
}

/** 1 → "1 person", 3 → "3 people". */
export function peopleText(n) {
  return n === 1 ? '1 person' : `${n} people`;
}

/**
 * Assign a party to free tables: one table when possible, otherwise the smallest table set with the least
 * unused free seats; ties use the lowest table ids. `tables` are SlotTable objects.
 */
export function allocateSeats(tables, partySize) {
  const available = tables
    .filter((table) => table.freeSeats > 0)
    .sort((a, b) => a.id - b.id);
  const singleTable = available
    .filter((table) => table.freeSeats >= partySize)
    .sort((a, b) => a.freeSeats - b.freeSeats || a.id - b.id)[0];
  if (singleTable) {
    return [{ slotTableId: singleTable.id, tableName: singleTable.name, seats: partySize }];
  }

  for (let count = 2; count <= available.length; count += 1) {
    let best = null;
    function choose(start, selected, capacity) {
      if (selected.length === count) {
        if (capacity >= partySize && (!best || capacity < best.capacity)) {
          best = { tables: selected, capacity };
        }
        return;
      }
      for (let index = start; index <= available.length - (count - selected.length); index += 1) {
        choose(
          index + 1,
          [...selected, available[index]],
          capacity + available[index].freeSeats,
        );
      }
    }
    choose(0, [], 0);
    if (best) {
      let remaining = partySize;
      return best.tables.map((table) => {
        const seats = Math.min(table.freeSeats, remaining);
        remaining -= seats;
        return { slotTableId: table.id, tableName: table.name, seats };
      });
    }
  }
  return null;
}

/**
 * Reassigns a changed booking using the standard allocation rule after making its current seats available again.
 * The supplied table freeSeats exclude this booking; `currentAllocations` identifies the seats to release.
 */
export function reallocateSeats(tables, currentAllocations, partySize) {
  const releasedSeats = new Map(
    currentAllocations.map(({ slotTableId, seats }) => [slotTableId, seats]),
  );
  const availableTables = tables.map((table) => ({
    ...table,
    freeSeats: table.freeSeats + (releasedSeats.get(table.id) ?? 0),
  }));
  return allocateSeats(availableTables, partySize);
}
