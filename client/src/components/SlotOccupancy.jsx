// MH-12 FE1 – occupancy of a slot in the staff week view (mockup UI-1): "17 booked · 3 free", a Full / Almost full
// badge and a bar (rules in utils/occupancy.js). Only spans: it is shown inside the card's button. The bar repeats
// the numbers, so it is hidden from screen readers.
import { occupancyState, occupancyText } from '../utils/occupancy.js';
import './SlotOccupancy.css';

const LABELS = { full: 'Full', almostFull: 'Almost full' };

export default function SlotOccupancy({ slot }) {
  const state = occupancyState(slot);
  const seats = slot.bookedSeats + slot.freeSeats;
  const percent = seats > 0 ? Math.round((slot.bookedSeats / seats) * 100) : 0;

  return (
    <span className="mh-occupancy">
      <span className="d-flex flex-wrap align-items-center gap-2">
        <span>{occupancyText(slot)}</span>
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
