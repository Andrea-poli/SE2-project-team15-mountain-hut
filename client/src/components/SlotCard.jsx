// Slot details card and table layout; used in the weekly schedule view.
// MH-10 FE1: the closed card says whether the slot has a menu ("Menu set" / "No menu"), so a day can be checked at a
// glance; the open card has "View menu" (onViewMenu(slot): the page shows it in a dialog) or "Add menu"
// (onEditMenu(slot): the page opens the menu editor). PO, MH-10 clarification (issue #59): a menu can be changed
// only before its slot starts, and the menus of past slots stay fixed: on a started slot "Add menu" (and "Edit menu"
// in the "View menu" dialog) is shown but unavailable, with the reason in a tooltip (UnavailableButton).
// MH-12 FE1 (mockup UI-1): the closed card shows the booked and free seats with a bar and a Full / Almost full
// badge (SlotOccupancy); the open card shows the booked and free seats of each table.
import { ChevronDown, ChevronUp, Clock, Utensils, UtensilsCrossed } from 'lucide-react';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import ListGroup from 'react-bootstrap/ListGroup';
import SlotOccupancy from './SlotOccupancy.jsx';
import UnavailableButton from './UnavailableButton.jsx';
import { formatTimeRange } from '../utils/format.js';
import { occupancyText } from '../utils/occupancy.js';

// A compact slot summary that expands its tables and menu within the same day section.
export default function SlotCard({ slot, isPastDay, expanded, onSelect, onViewMenu, onEditMenu }) {
  const seatCount = slot.tables.reduce((total, table) => total + table.seats, 0);
  const tableCount = slot.tables.length;
  const detailsId = `slot-details-${slot.id}`;
  const isPast = isPastDay || slot.past; // the day is over, or the slot has started

  return (
    <Card className={`mh-slot-card${isPast ? ' mh-slot-card-past' : ''}`}>
      <button
        type="button"
        className="btn btn-light position-relative d-flex w-100 flex-column align-items-start p-2 text-start"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => onSelect(slot)}
      >
        <span className="mh-slot-card-line mh-slot-card-name" title={slot.label}>{slot.label}</span>
        <span className="d-flex align-items-center gap-2 mw-100">
          <span className="mh-slot-card-line">{formatTimeRange(slot.startTime, slot.endTime)}</span>
          {isPast && (
            <span className="mh-past-label d-inline-flex align-items-center gap-1 flex-shrink-0">
              <Clock aria-hidden="true" size={12} />
              Past
            </span>
          )}
        </span>
        {slot.menu ? (
          <span className="mh-slot-card-line mh-slot-card-menu mh-slot-card-menu-set">
            <Utensils aria-hidden="true" size={14} className="flex-shrink-0" />
            Menu set
          </span>
        ) : (
          <span className="mh-slot-card-line mh-slot-card-menu mh-slot-card-menu-none">
            <UtensilsCrossed aria-hidden="true" size={14} className="flex-shrink-0" />
            No menu
          </span>
        )}
        <span className="mh-slot-card-line">
          {tableCount} {tableCount === 1 ? 'table' : 'tables'} · {seatCount} {seatCount === 1 ? 'seat' : 'seats'}
        </span>
        <span className="mh-slot-card-last-line w-100 mt-1">
          <SlotOccupancy slot={slot} />
        </span>
        {expanded ? (
          <ChevronUp aria-hidden="true" size={16} className="position-absolute bottom-0 end-0 m-2" />
        ) : (
          <ChevronDown aria-hidden="true" size={16} className="position-absolute bottom-0 end-0 m-2" />
        )}
      </button>
      {expanded && (
        <div id={detailsId} className="px-2 pb-2">
          <ListGroup variant="flush">
            {slot.tables.map((table) => (
              <ListGroup.Item key={table.id} className="d-flex flex-wrap justify-content-between column-gap-3 px-2">
                <span>{table.name} – {table.seats} {table.seats === 1 ? 'seat' : 'seats'}</span>
                <span className="text-nowrap">{occupancyText(table)}</span>
              </ListGroup.Item>
            ))}
          </ListGroup>
          <div className="border-top mt-2 pt-2 px-2">
            {slot.menu && (
              <Button variant="outline-primary" size="sm" className="w-100 text-nowrap" onClick={() => onViewMenu(slot)}>
                View menu
              </Button>
            )}
            {!slot.menu && !isPast && (
              <Button variant="outline-primary" size="sm" className="w-100 text-nowrap" onClick={() => onEditMenu(slot)}>
                Add menu
              </Button>
            )}
            {!slot.menu && isPast && (
              <UnavailableButton
                variant="outline-primary"
                size="sm"
                className="w-100 text-nowrap"
                reason="This slot has started: a menu can no longer be added."
              >
                Add menu
              </UnavailableButton>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
