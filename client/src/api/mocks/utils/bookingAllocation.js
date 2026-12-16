// Seat allocation used by client-side API mocks only. The server is the source of truth in production.

/** Assign a party to free tables using the API's allocation rule. */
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

/** Reallocate a mock booking after releasing its current allocation. */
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
