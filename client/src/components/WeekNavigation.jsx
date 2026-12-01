// "Today" and previous / next week, shared by the week pages (staff slots MH-02, public meals MH-11).
// Renders the two controls side by side; the page places them in its header next to its own actions.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from 'react-bootstrap/Button';
import { formatWeekRange } from '../utils/format.js';
import './WeekNavigation.css';

/** onMove(days): -7 for the previous week, 7 for the next one. "Today" is disabled on the current week. */
export default function WeekNavigation({ weekStart, weekEnd, isCurrentWeek, onToday, onMove }) {
  return (
    <>
      <Button
        variant="outline-primary"
        className="mh-week-today flex-shrink-0"
        onClick={onToday}
        disabled={isCurrentWeek}
      >
        Today
      </Button>
      <nav className="mh-week-navigation" aria-label="Week navigation">
        <Button
          variant="outline-primary"
          className="d-flex flex-shrink-0 align-items-center justify-content-center p-2"
          aria-label="Previous week"
          onClick={() => onMove(-7)}
        >
          <ChevronLeft aria-hidden="true" size={20} />
        </Button>
        <p className="mh-week-range mb-0 text-center fw-semibold" aria-live="polite">
          {formatWeekRange(weekStart, weekEnd)}
        </p>
        <Button
          variant="outline-primary"
          className="d-flex flex-shrink-0 align-items-center justify-content-center p-2"
          aria-label="Next week"
          onClick={() => onMove(7)}
        >
          <ChevronRight aria-hidden="true" size={20} />
        </Button>
      </nav>
    </>
  );
}
