// MH-21 FE1 – Active hikes (staff). Reads GET /api/staff/hikes/active and shows one card per hike, in the
// server's order (earliest expected return first): who is out, where, and how to reach them or their
// emergency contact. "Refresh" reads the list again without reloading the page; the list on screen stays
// until the new one arrives, and stays also when the refresh fails (with the error above it).
// No marks for late hikers on purpose: finding the overdue ones is MH-24.
import {
  CalendarDays,
  Clock,
  Mail,
  MapPin,
  NotebookPen,
  PhoneCall,
  RefreshCw,
  Route,
  Signpost,
  Smartphone,
  UserRound,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import { listActiveHikes } from '../../api/staff.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import Loading from '../../components/Loading.jsx';
import { formatDateTime } from '../../utils/format.js';
import './ActiveHikesPage.css';

/** "HH:MM" of a Date, in the browser's time (the staff's computer at the hut). */
function timeOf(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A missing value, said in words (italic, muted). */
function Missing({ children }) {
  return <span className="fst-italic text-body-secondary">{children}</span>;
}

/** One label/value pair of a <dl>, the label with its icon. */
function Detail({ icon: Icon, label, children }) {
  return (
    <>
      <dt>
        <Icon aria-hidden="true" size={16} className="flex-shrink-0" />
        {label}
      </dt>
      <dd>{children}</dd>
    </>
  );
}

function HikeCard({ hike }) {
  const { hiker } = hike;
  const headingId = `hike-${hike.id}-hiker`;
  return (
    <li className="card" aria-labelledby={headingId}>
      <div className="card-header d-flex flex-wrap align-items-start justify-content-between gap-2 py-3">
        <h2 id={headingId} className="mh-hike-name h4 mb-0 text-break">
          <UserRound aria-hidden="true" size={16} className="flex-shrink-0" />
          <span>
            {hiker.firstName} {hiker.lastName}
          </span>
        </h2>
        <p className="mh-hike-return mb-0">
          <span className="d-flex align-items-center gap-1 small text-body-secondary">
            <Clock aria-hidden="true" size={16} className="flex-shrink-0" />
            Expected return
          </span>
          <span className="d-block fs-5 fw-semibold">{formatDateTime(hike.expectedReturnAt)}</span>
        </p>
      </div>
      <div className="card-body row g-4">
        <section className="col-12 col-md-6" aria-labelledby={`hike-${hike.id}-hike`}>
          <h3 id={`hike-${hike.id}-hike`} className="mh-hike-section-title">
            Hike
          </h3>
          <dl className="mh-hike-details">
            <Detail icon={MapPin} label="Destination">
              <span className="fw-semibold">{hike.destination}</span>
            </Detail>
            <Detail icon={Route} label="Route">
              {hike.route}
            </Detail>
            <Detail icon={Signpost} label="Passage points">
              {hike.passagePoints ?? <Missing>No passage points</Missing>}
            </Detail>
            <Detail icon={CalendarDays} label="Departure">
              {formatDateTime(hike.departureAt)}
            </Detail>
          </dl>
        </section>
        <section className="col-12 col-md-6" aria-labelledby={`hike-${hike.id}-contacts`}>
          <h3 id={`hike-${hike.id}-contacts`} className="mh-hike-section-title">
            Contacts
          </h3>
          <dl className="mh-hike-details">
            <Detail icon={Smartphone} label="Phone">
              {hiker.phone ?? <Missing>No phone</Missing>}
            </Detail>
            <Detail icon={PhoneCall} label="Emergency contact">
              {hiker.emergencyContact ?? <Missing>No emergency contact</Missing>}
            </Detail>
            <Detail icon={Mail} label="Email">
              {hiker.email}
            </Detail>
            <Detail icon={NotebookPen} label="Notes">
              {hiker.notes ?? <Missing>No notes</Missing>}
            </Detail>
          </dl>
        </section>
      </div>
    </li>
  );
}

export default function ActiveHikesPage() {
  const [list, setList] = useState(null); // { hikes, updatedAt } of the last read that worked
  const [error, setError] = useState(null); // the last read failed
  const [loading, setLoading] = useState(true);
  // Each "Refresh" changes it, and the effect reads the list again.
  const [reads, setReads] = useState(0);
  const refreshRef = useRef(null);
  // The disabled button loses the focus while loading: it gets it back after a refresh.
  const refocus = useRef(false);

  useEffect(() => {
    let cancelled = false;
    listActiveHikes()
      .then(
        (hikes) => {
          if (cancelled) return;
          setList({ hikes, updatedAt: new Date() });
          setError(null);
        },
        (failure) => !cancelled && setError(failure),
      )
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [reads]);

  useEffect(() => {
    if (!loading && refocus.current) {
      refocus.current = false;
      refreshRef.current?.focus();
    }
  }, [loading]);

  function refresh() {
    refocus.current = true;
    setLoading(true);
    setReads((count) => count + 1);
  }

  const hikes = list?.hikes;

  let content;
  if (!list) {
    // First read: Loading, then the error alone if it fails.
    content = loading ? <Loading /> : <ErrorMessage message={error.message} />;
  } else {
    content = (
      <>
        <ErrorMessage message={error?.message} />
        {hikes.length === 0 ? (
          <p>No hikers are on a hike now.</p>
        ) : (
          <ul className="list-unstyled d-grid gap-3 mb-0">
            {hikes.map((hike) => (
              <HikeCard key={hike.id} hike={hike} />
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <>
      <title>Active hikes – Mountain Hut</title>
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="mb-1">Active hikes</h1>
          {/* Hikes, not hikers: one hiker can appear twice only when a late hike was never completed and the next one has started (PO #62). */}
          <p className="text-body-secondary mb-0">
            Hikers on a hike now, earliest expected return first
            {hikes && ` · ${hikes.length} ${hikes.length === 1 ? 'hike' : 'hikes'}`}
          </p>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-3 flex-shrink-0">
          {/* The time of the list on screen: during a refresh, and after a failed one, it stays. */}
          {list && <span className="text-body-secondary">Updated at {timeOf(list.updatedAt)}</span>}
          <Button
            ref={refreshRef}
            variant="outline-primary"
            className="d-inline-flex align-items-center gap-2"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw aria-hidden="true" size={18} />
            {loading && list ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </div>
      {content}
    </>
  );
}
