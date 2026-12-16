// Slot details card and table layout; used in the weekly schedule view.
// MH-10 FE1: the closed card says whether the slot has a menu ("Menu set" / "No menu"), so a day can be checked at a
// glance; the open card has "View menu" (onViewMenu(slot): the page shows it in a dialog) or "Add menu"
// (onEditMenu(slot): the page opens the menu editor). PO, MH-10 clarification (issue #59): a menu can be changed
// only before its slot starts, and the menus of past slots stay fixed: on a started slot "Add menu" (and "Edit menu"
// in the "View menu" dialog) is shown but unavailable, with the reason in a tooltip (UnavailableButton).
// MH-12 FE1 (mockup UI-1): the closed card shows the booked and free seats with a bar and a Full / Almost full
// badge (SlotOccupancy); the open card has "Tables and seats" (onViewTables(slot): the page shows the occupancy of
// each table in a dialog, TablesDialog: review of PR #127, a list in the narrow card overflowed).
import { ChevronDown, ChevronUp, Clock, Utensils, UtensilsCrossed } from 'lucide-react';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import { generatePath, Link } from 'react-router';
import SlotOccupancy from './SlotOccupancy.jsx';
import UnavailableButton from './UnavailableButton.jsx';
import { routes } from '../routes.js';
import { formatTimeRange } from '../utils/format.js';

// A compact slot summary that expands its actions (tables and seats, menu) within the same day section.
export default function SlotCard({ slot, isPastDay, expanded, onSelect, onViewTables, onViewMenu, onEditMenu }) {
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
          <SlotOccupancy occupancy={slot} wholeSlot />
        </span>
        {expanded ? (
          <ChevronUp aria-hidden="true" size={16} className="position-absolute bottom-0 end-0 m-2" />
        ) : (
          <ChevronDown aria-hidden="true" size={16} className="position-absolute bottom-0 end-0 m-2" />
        )}
      </button>
      {expanded && (
        <div id={detailsId} className="px-2 pb-2">
          <div className="mh-slot-card-actions d-grid gap-2 border-top pt-2 px-2">
            <Button variant="outline-primary" size="sm" className="w-100" onClick={() => onViewTables(slot)}>
              Tables and seats
            </Button>
            <Button
              as={Link}
              to={`${generatePath(routes.staffSlot, { id: slot.id })}?week=${slot.date}`}
              variant="outline-primary"
              size="sm"
              className="mh-slot-open-link w-100 d-flex align-items-center justify-content-center"
            >
              Slot details
            </Button>
            {slot.menu && (
              <Button variant="outline-primary" size="sm" className="w-100" onClick={() => onViewMenu(slot)}>
                View menu
              </Button>
            )}
            {!slot.menu && !isPast && (
              <Button variant="outline-primary" size="sm" className="w-100" onClick={() => onEditMenu(slot)}>
                Add menu
              </Button>
            )}
            {!slot.menu && isPast && (
              <UnavailableButton
                variant="outline-primary"
                size="sm"
                className="w-100"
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
