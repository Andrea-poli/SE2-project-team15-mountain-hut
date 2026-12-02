// MH-08 FE1 – "Cancel this booking?" dialog of My bookings. POST /api/bookings/:id/cancel, allowed at any time
// (PO issue #8). "Keep it", Escape and the close button change nothing. While sending the dialog cannot be closed.
// Errors stay in the dialog (focused): 409 (already cancelled, e.g. in another tab) and 404 (gone) mean the list
// is out of date, so the page reloads it (onStale) and "Yes, cancel booking" is disabled; any other error can be
// tried again. Sending, errors and focus are in ConfirmDialog; the page mounts the dialog only while it is open.
// onCancelled(booking) receives the booking returned by the server (status cancelled).
import { CalendarDays, CircleX, Clock, TriangleAlert, Users } from 'lucide-react';
import { cancelBooking } from '../../api/bookings.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { peopleText } from '../../utils/booking.js';
import { formatDateWithYear, formatTimeRange } from '../../utils/format.js';

export default function CancelBookingDialog({ booking, onHide, onCancelled, onStale }) {
  const { slot } = booking;

  // 409 / 404: the booking is already cancelled or gone, so trying again cannot work.
  function stale(err) {
    if (err.status !== 409 && err.status !== 404) return false;
    onStale();
    return true;
  }

  return (
    // The page moves the focus itself when the dialog closes (back to "Cancel booking", or to the message).
    <ConfirmDialog
      title="Cancel this booking?"
      keepLabel="Keep it"
      confirmLabel="Yes, cancel booking"
      sendingLabel="Cancelling…"
      confirmIcon={CircleX}
      confirmVariant="danger"
      onConfirm={() => cancelBooking(booking.id)}
      onDone={onCancelled}
      onError={stale}
      onHide={onHide}
    >
      <div className="d-grid gap-1 mb-3">
        <div className="d-flex align-items-start gap-2 fw-semibold">
          <CalendarDays aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
          {formatDateWithYear(slot.date)}
        </div>
        <div className="d-flex align-items-start gap-2">
          <Clock aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
          <span>
            {slot.label ? `${slot.label}, ` : ''}
            {formatTimeRange(slot.startTime, slot.endTime)}
          </span>
        </div>
        <div className="d-flex align-items-start gap-2">
          <Users aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
          {peopleText(booking.partySize)}
        </div>
      </div>
      <p className="d-flex align-items-start gap-2 mb-0 text-warning-emphasis">
        <TriangleAlert aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
        Your seats will be freed for other hikers. This cannot be undone.
      </p>
    </ConfirmDialog>
  );
}
