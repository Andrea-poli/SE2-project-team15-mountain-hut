// MH-22 FE1 – the dialog of My hikes that completes a hike: POST /api/hikes/:id/complete.
// A hike in progress: "Confirm your safe arrival?". A planned hike: "Mark this hike as completed?", which for the PO
// means it has been cancelled (MH-22 clarification, PO issue #53). "Not yet" / "Keep it", Escape and the close
// button change nothing; while sending the dialog cannot be closed (ConfirmDialog).
// 409 (already completed, e.g. in another tab) and 404 (gone) mean the list is out of date: onStale(error) lets the
// page close the dialog, read the list again and show the message. Any other error stays here and can be tried again.
// onCompleted(hike) receives the hike returned by the server (completed, `cancelled` true when it was planned).
import { CalendarDays, CircleCheck, MapPin, TriangleAlert } from 'lucide-react';
import { completeHike } from '../../api/hikes.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';

export default function CompleteHikeDialog({ hike, schedule, onHide, onCompleted, onStale }) {
  const planned = hike.state === 'planned';

  function stale(err) {
    if (err.status !== 409 && err.status !== 404) return false;
    onStale(err);
    return true;
  }

  return (
    <ConfirmDialog
      title={planned ? 'Mark this hike as completed?' : 'Confirm your safe arrival?'}
      keepLabel={planned ? 'Keep it' : 'Not yet'}
      confirmLabel={planned ? 'Yes, mark as completed' : "Yes, I'm back"}
      sendingLabel="Saving…"
      confirmIcon={CircleCheck}
      confirmVariant={planned ? 'danger' : 'primary'}
      onConfirm={() => completeHike(hike.id)}
      onDone={onCompleted}
      onError={stale}
      onHide={onHide}
    >
      <div className="d-grid gap-1 mb-3">
        <div className="d-flex align-items-start gap-2 fw-semibold">
          <MapPin aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
          {hike.destination}
        </div>
        <div className="d-flex align-items-start gap-2">
          <CalendarDays aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
          {schedule}
        </div>
      </div>
      {planned ? (
        <p className="d-flex align-items-start gap-2 mb-0 text-warning-emphasis">
          <TriangleAlert aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
          This hike has not started yet, so it will be marked as cancelled. This cannot be undone.
        </p>
      ) : (
        <p className="mb-0">The hut will know you are back and no follow-up is needed. This cannot be undone.</p>
      )}
    </ConfirmDialog>
  );
}
