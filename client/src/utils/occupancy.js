// MH-12: occupancy of a slot or a table, from the bookedSeats and freeSeats of the server (openapi.yaml 0.4.0,
// "Occupancy"). "Full" and "Almost full" are decided by the client: full when no seat is free, almost full from 80%
// of the seats booked (team choice, planning section 7).

const ALMOST_FULL = 0.8;

/** 'full', 'almostFull' or null; only whole slots use the 80% almost-full threshold. */
export function occupancyState({ bookedSeats, freeSeats }, { wholeSlot = false } = {}) {
  if (freeSeats <= 0) return 'full';
  return wholeSlot && bookedSeats / (bookedSeats + freeSeats) >= ALMOST_FULL ? 'almostFull' : null;
}

/** "4 booked · 4 free", for a slot or a table. */
export const occupancyText = ({ bookedSeats, freeSeats }) => `${bookedSeats} booked · ${freeSeats} free`;
