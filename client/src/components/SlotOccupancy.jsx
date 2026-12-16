// MH-12 FE1 – occupancy of a slot or of one table (mockup UI-1): "17 booked · 3 free", a Full / Almost full badge
// and a bar (rules in utils/occupancy.js). It reads only bookedSeats and freeSeats, so it works for a slot (closed
// card of the week view) and for a table (TablesDialog). Only spans: it is also shown inside the card's button. The
// bar repeats the numbers, so it is hidden from screen readers.
import { occupancyState, occupancyText } from '../utils/occupancy.js';
import './SlotOccupancy.css';

const LABELS = { full: 'Full', almostFull: 'Almost full' };

/** @param {{ occupancy: { bookedSeats: number, freeSeats: number }, wholeSlot?: boolean }} props */
export default function SlotOccupancy({ occupancy, wholeSlot = false }) {
  const state = occupancyState(occupancy, { wholeSlot });
  const percent = Math.round((occupancy.bookedSeats / (occupancy.bookedSeats + occupancy.freeSeats)) * 100);

  return (
    <span className="mh-occupancy">
      <span className="d-flex flex-wrap align-items-center gap-2">
        <span>{occupancyText(occupancy)}</span>
        {state && <span className={`mh-occupancy-label mh-occupancy-label-${state}`}>{LABELS[state]}</span>}
      </span>
      <span className="mh-occupancy-bar" aria-hidden="true">
        <span
          className={`mh-occupancy-bar-fill${state ? ` mh-occupancy-bar-fill-${state}` : ''}`}
          style={{ width: `${percent}%` }}
        />
      </span>
    </span>
  );
}
