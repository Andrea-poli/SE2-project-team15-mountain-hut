// MH-12 FE1 – the occupancy of every table of a slot in a dialog, opened by "Tables and seats" on the open slot card
// of the staff week view (review of PR #127: the list in the narrow card overflowed). The whole slot first, then one
// row per table with its seats, "X booked · Y free", a Full badge when no seats remain and the bar (SlotOccupancy).
// A quick look from the week: the reservations of a slot are on the MH-13 slot page. The page mounts the dialog only
// while it is open; react-bootstrap Modal closes it with Close, × or Esc and gives the focus back to the button.
import { useId } from 'react';
import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import SlotOccupancy from './SlotOccupancy.jsx';
import { formatDate, formatTimeRange } from '../utils/format.js';

const seatsText = (seats) => `${seats} ${seats === 1 ? 'seat' : 'seats'}`;

export default function TablesDialog({ slot, onHide }) {
  const titleId = `${useId()}-title`;

  return (
    <Modal show centered scrollable onHide={onHide} aria-labelledby={titleId}>
      <Modal.Header closeButton>
        <Modal.Title as="h2" id={titleId} className="h4">
          Tables and seats
          <span className="d-block fs-6 fw-normal text-body-secondary mt-1">
            {slot.label}, {formatDate(slot.date)}, {formatTimeRange(slot.startTime, slot.endTime)}
          </span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="d-flex justify-content-between gap-3 fw-semibold">
          <span>Whole slot</span>
          <span className="text-body-secondary fw-normal">{seatsText(slot.bookedSeats + slot.freeSeats)}</span>
        </div>
        <SlotOccupancy occupancy={slot} wholeSlot />
        <ul className="list-unstyled mb-0 mt-3">
          {slot.tables.map((table) => (
            <li key={table.id} className="border-top py-2">
              <div className="d-flex justify-content-between gap-3">
                <span className="fw-semibold text-break">{table.name}</span>
                <span className="text-body-secondary text-nowrap">{seatsText(table.seats)}</span>
              </div>
              <SlotOccupancy occupancy={table} />
            </li>
          ))}
        </ul>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" onClick={onHide}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
