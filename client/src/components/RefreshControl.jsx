// "Updated at HH:MM" and a "Refresh" button, next to the heading of a page whose list can be read again
// (My hikes, MH-22; staff Active hikes, MH-21). Only the visible part: the page reads the list, keeps updatedAt and
// moves the focus (ref is forwarded to the button, so the focus can go back to it after a refresh).
// `refreshing`: the button says "Refreshing…" and is disabled. `disabled`: disabled but still "Refresh" (the first
// read of a page, when there is nothing to refresh yet).
import { RefreshCw } from 'lucide-react';
import Button from 'react-bootstrap/Button';

/** The time of a Date as HH:MM (local). */
function clockTime(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function RefreshControl({ updatedAt, refreshing, disabled = false, onRefresh, ref }) {
  return (
    <div className="d-flex flex-wrap align-items-center gap-2">
      {updatedAt && <span className="text-body-secondary">Updated at {clockTime(updatedAt)}</span>}
      <Button
        ref={ref}
        variant="outline-primary"
        className="d-inline-flex align-items-center gap-2"
        disabled={refreshing || disabled}
        onClick={onRefresh}
      >
        <RefreshCw aria-hidden="true" size={18} />
        {refreshing ? 'Refreshing…' : 'Refresh'}
      </Button>
    </div>
  );
}
