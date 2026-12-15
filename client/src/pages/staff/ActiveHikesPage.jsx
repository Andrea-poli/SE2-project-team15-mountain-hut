// MH-21 FE1 – Active hikes (staff). Reads GET /api/staff/hikes/active and shows one card per hike, in the
// server's order (earliest expected return first): who is out, where, and how to reach them or their
// emergency contact. "Refresh" reads the list again without reloading the page; the list on screen stays
// until the new one arrives, and stays also when the refresh fails (with the error above it).
// MH-24 FE2: an overdue hike (2 hours or more after the expected return, `overdue` from the server)
// has a danger border and a badge next to the name, in words too: "Overdue 3 h", "· warden emailed" once the
// warden was emailed at the current level. The server lists the overdue hikes first.
// The list is read again silently after every overdue read of the popup (once a minute, hooks/useOverdueNotices.js).
// MH-23: the party of each hike (HikePartyLines, as in My hikes); phones as people read them, plain text.
import {
  CalendarDays,
  Clock,
  Mail,
  MapPin,
  NotebookPen,
  PhoneCall,
  Route,
  Signpost,
  Smartphone,
  TriangleAlert,
  UserRound,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { listActiveHikes } from '../../api/staff.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import HikePartyLines from '../../components/HikePartyLines.jsx';
import Loading from '../../components/Loading.jsx';
import RefreshControl from '../../components/RefreshControl.jsx';
import { OVERDUE_READ_EVENT } from '../../hooks/useOverdueNotices.js';
import { formatDateTime } from '../../utils/format.js';
import { formatPhone } from '../../utils/phone.js';
import './ActiveHikesPage.css';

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

/** MH-24: how late an overdue hike is, and whether the warden was emailed at the current level. */
function OverdueBadge({ overdue }) {
  return (
    <span className="mh-overdue-badge badge d-inline-flex align-items-center gap-1 text-wrap text-start">
      <TriangleAlert aria-hidden="true" size={18} className="flex-shrink-0" />
      Overdue {overdue.hoursLate} h{overdue.lastEmailedLevel === overdue.level && ' · warden emailed'}
    </span>
  );
}

function HikeCard({ hike }) {
  const { hiker, overdue } = hike;
  const headingId = `hike-${hike.id}-hiker`;
  return (
    // Overdue: danger border and a danger header with white text (ActiveHikesPage.css).
    <li className={overdue ? 'card border-danger border-2 mh-hike-overdue' : 'card'} aria-labelledby={headingId}>
      <div className="card-header d-flex flex-wrap align-items-start justify-content-between gap-2 py-3">
        <div className="mh-hike-who d-flex flex-wrap align-items-center gap-2">
          <h2 id={headingId} className="mh-hike-name h4 mb-0 text-break">
            <UserRound aria-hidden="true" size={16} className="flex-shrink-0" />
            <span>
              {hiker.firstName} {hiker.lastName}
            </span>
          </h2>
          {overdue && <OverdueBadge overdue={overdue} />}
        </div>
        <p className="mh-hike-return mb-0">
          {/* On the danger header the label is white like the rest (text-body-secondary would be grey on red). */}
          <span className={`d-flex align-items-center gap-1 small${overdue ? '' : ' text-body-secondary'}`}>
            <Clock aria-hidden="true" size={16} className="flex-shrink-0" />
            Expected return
          </span>
          <span className="d-block fs-5 fw-semibold">{formatDateTime(hike.expectedReturnAt)}</span>
        </p>
      </div>
      <div className="card-body row g-4">
        {/* The hidden " of <name>" gives each card's regions their own name (axe landmark-unique). */}
        <section className="col-12 col-md-6" aria-labelledby={`hike-${hike.id}-hike`}>
          <h3 id={`hike-${hike.id}-hike`} className="mh-hike-section-title">
            Hike{' '}
            <span className="visually-hidden">
              of {hiker.firstName} {hiker.lastName}
            </span>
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
            <Detail icon={Users} label="Party">
              <HikePartyLines hike={hike} detail />
            </Detail>
          </dl>
        </section>
        <section className="col-12 col-md-6" aria-labelledby={`hike-${hike.id}-contacts`}>
          <h3 id={`hike-${hike.id}-contacts`} className="mh-hike-section-title">
            Contacts{' '}
            <span className="visually-hidden">
              of {hiker.firstName} {hiker.lastName}
            </span>
          </h3>
          <dl className="mh-hike-details">
            <Detail icon={Smartphone} label="Phone">
              {hiker.phone ? formatPhone(hiker.phone) : <Missing>No phone</Missing>}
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
  // Each "Refresh" and each overdue read of the popup changes it, and the effect reads the list again.
  const [reads, setReads] = useState(0);
  const refreshRef = useRef(null);
  // The disabled button loses the focus while loading: it gets it back after a refresh.
  const refocus = useRef(false);

  useEffect(() => {
    // A newer read (Refresh or the popup's overdue read) cancels this one, so an older answer never replaces a
    // newer one.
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

  // Every overdue read of the popup (once a minute) reads the list again: new hikes, returns and overdue changes
  // show without "Refresh". Silently: no "Refreshing…", the focus stays where it is, the list on screen stays until
  // the new one arrives or when the read fails (with the error above it).
  useEffect(() => {
    const readAgain = () => setReads((count) => count + 1);
    window.addEventListener(OVERDUE_READ_EVENT, readAgain);
    return () => window.removeEventListener(OVERDUE_READ_EVENT, readAgain);
  }, []);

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
            Hikers on a hike now
            {hikes && ` · ${hikes.length} ${hikes.length === 1 ? 'hike' : 'hikes'}`}
          </p>
          <p className="text-body-secondary mb-0">Overdue hikes first, then by expected return.</p>
        </div>
        <div className="flex-shrink-0">
          {/* The time of the list on screen: during a refresh, and after a failed one, it stays. During the first
              read the button is disabled but says "Refresh": there is nothing to refresh yet. */}
          <RefreshControl
            ref={refreshRef}
            updatedAt={list?.updatedAt ?? null}
            refreshing={loading && list !== null}
            disabled={loading}
            onRefresh={refresh}
          />
        </div>
      </div>
      {content}
    </>
  );
}
