import {
  CalendarArrowRight,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  Clock,
  Info,
  MapPin,
  Mountain,
  Smartphone,
  TriangleAlert,
  UserRound,
  UserRoundPen,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import { Link, useLocation, useNavigate } from 'react-router';
import { listMyHikes } from '../../api/hikes.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import Loading from '../../components/Loading.jsx';
import RefreshControl from '../../components/RefreshControl.jsx';
import { routes } from '../../routes.js';
import { currentLocalDateTime } from '../../utils/dates.js';
import { formatDateTime } from '../../utils/format.js';
import { formatPhone } from '../../utils/phone.js';
import CompleteHikeDialog from './CompleteHikeDialog.jsx';
import EditPartyDialog from './EditPartyDialog.jsx';

// "Tue 1 Dec 2026, 07:00 – 16:00" on one day; "Thu 3 Dec 2026, 08:30 → Fri 4 Dec 2026, 15:00" across days.
function scheduleText(hike) {
  const [departureDate] = hike.departureAt.split('T');
  const [returnDate, returnTime] = hike.expectedReturnAt.split('T');
  const departure = formatDateTime(hike.departureAt);
  return departureDate === returnDate
    ? `${departure} – ${returnTime}`
    : `${departure} → ${formatDateTime(hike.expectedReturnAt)}`;
}

/** MH-23: the party can be given or changed until the hike starts, never once it is completed or cancelled. */
function canEditParty(hike) {
  return hike.state === 'planned' && hike.departureAt > currentLocalDateTime();
}

/** "Party not given", or "Only you" / "4 people · 2 of 3 members known" and the known members (phone: tel: link). */
function PartyLines({ hike }) {
  const { partySize, partyMembers } = hike;
  if (partySize === null) {
    return (
      <div className="d-flex align-items-start gap-2">
        <Users aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
        <span>Party not given</span>
      </div>
    );
  }
  const others = partySize - 1;
  return (
    <>
      <div className="d-flex align-items-start gap-2">
        <Users aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
        <span>
          {partySize === 1 ? 'Only you' : `${partySize} people`}
          {others > 0 && (
            <span className="text-body-secondary">
              {' · '}
              {partyMembers.length} of {others} {others === 1 ? 'member' : 'members'} known
            </span>
          )}
        </span>
      </div>
      {partyMembers.length > 0 && (
        <ul className="list-unstyled d-grid gap-1 mb-0" aria-label={`Party members, ${hike.destination}`}>
          {/* The server gives no member id: the saved order is the key, and it never changes on screen. */}
          {partyMembers.map((member, index) => (
            <li key={index} className="d-flex flex-wrap align-items-start column-gap-3 row-gap-1">
              <span className="d-flex align-items-start gap-2">
                <UserRound aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
                {member.firstName} {member.lastName}
              </span>
              {member.phone && (
                <span className="d-flex align-items-start gap-2">
                  <Smartphone aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
                  <a href={`tel:${member.phone}`}>{formatPhone(member.phone)}</a>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Why the dialog did not open: the hike read again is no longer in the state shown on its card. */
function changedText(hike) {
  if (!hike) return 'This hike is no longer in your hikes.';
  if (hike.state === 'inProgress') {
    return `${hike.destination} has already started: you can now confirm your safe arrival.`;
  }
  if (hike.state === 'completed') return `${hike.destination} is already completed.`;
  return `${hike.destination} has changed.`;
}

// MH-22: `onComplete` opens the complete dialog; `completeRef` lets the page give the focus back to the button.
// `checking`: the list is read again before the dialog opens, so the button waits.
// MH-23: `onEditParty` opens the party dialog of a planned hike; `editPartyRef` as `completeRef`.
function HikeCard({ hike, registered, checking, onComplete, completeRef, onEditParty, editPartyRef }) {
  const headingId = `hike-${hike.id}-destination`;
  const inProgress = hike.state === 'inProgress';
  let label = inProgress ? "I'm back safely" : 'Mark as completed';
  if (checking) label = 'Checking…';
  return (
    <li className={`card${registered ? ' border border-success border-3' : ''}`}>
      <div className="card-body d-flex flex-wrap align-items-start justify-content-between gap-3">
        <div className="flex-grow-1">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <h3 id={headingId} className="h5 d-flex align-items-center gap-2 mb-0">
              <MapPin aria-hidden="true" size={20} className="flex-shrink-0" />
              {hike.destination}
            </h3>
            {hike.cancelled && (
              <span className="badge bg-secondary-subtle text-body">Cancelled</span>
            )}
            {registered && (
              <span className="badge bg-success-subtle text-success-emphasis">Registered</span>
            )}
            {hike.state === 'completed' && !hike.cancelled && (
              <span className="badge bg-success-subtle text-success-emphasis">Completed</span>
            )}
          </div>
          <div className="d-grid gap-1">
            <div className="d-flex align-items-start gap-2">
              <Mountain aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
              <span>{hike.route}</span>
            </div>
            {hike.passagePoints && (
              <div className="d-flex align-items-start gap-2">
                <MapPin aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
                <span>{hike.passagePoints}</span>
              </div>
            )}
            <div className="d-flex align-items-start gap-2">
              <CalendarDays aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
              <span>{scheduleText(hike)}</span>
            </div>
            <PartyLines hike={hike} />
          </div>
        </div>
        {hike.state !== 'completed' && (
          // aria-describedby: screen readers hear which hike each button is for.
          <div className="d-flex flex-wrap gap-2">
            {canEditParty(hike) && (
              <Button
                ref={editPartyRef}
                variant="outline-primary"
                className="d-inline-flex align-items-center gap-2"
                aria-describedby={headingId}
                disabled={checking}
                onClick={() => onEditParty(hike)}
              >
                <UserRoundPen aria-hidden="true" size={18} />
                Edit party
              </Button>
            )}
            <Button
              ref={completeRef}
              variant={inProgress ? 'primary' : 'outline-secondary'}
              className="d-inline-flex align-items-center gap-2"
              aria-describedby={headingId}
              disabled={checking}
              onClick={() => onComplete(hike)}
            >
              <CircleCheck aria-hidden="true" size={18} />
              {label}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function MyHikesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [hikeRegistered, setHikeRegistered] = useState(
    () => location.state?.hikeRegistered === true,
  );
  // The hike just registered (MH-20), marked until it is completed or found in another state (MH-22).
  const [registeredId, setRegisteredId] = useState(() =>
    location.state?.hikeRegistered ? location.state.hike?.id : null,
  );
  const [registeredHike] = useState(() =>
    location.state?.hikeRegistered ? location.state.hike : null,
  );
  const [result, setResult] = useState(null);
  const headingRef = useRef(null);
  const alertRef = useRef(null);
  // MH-22: the hike whose complete dialog is open, and the message after it ({ variant, text }).
  const [completeTarget, setCompleteTarget] = useState(null);
  const [completeNotice, setCompleteNotice] = useState(null);
  const completeButtonRefs = useRef(new Map());
  // MH-23: the hike whose party dialog is open; its message goes in `completeNotice` too (one message at a time).
  const [partyTarget, setPartyTarget] = useState(null);
  const editPartyButtonRefs = useRef(new Map());
  const noticeRef = useRef(null);
  // The list can be read again ("Refresh", or before a dialog opens): when it was last read, and what is going on.
  const [updatedAt, setUpdatedAt] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  // A failed read again: the list on screen stays, with the error above it ({ message }, a new object each time).
  const [readError, setReadError] = useState(null);
  const refreshRef = useRef(null);
  const readErrorRef = useRef(null);
  // Where the focus goes once a read again is over and rendered: 'refresh' (its button) or 'readError'.
  const focusAfterRead = useRef(null);

  useEffect(() => {
    if (location.state?.hikeRegistered) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    let cancelled = false;
    listMyHikes().then(
      (hikes) => {
        if (cancelled) return;
        setResult({ hikes });
        setUpdatedAt(new Date());
      },
      (error) => !cancelled && setResult({ error }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // "Hike registered" gets the focus once, when the first load is over: not again at each read of the list
  // (Refresh, the check before a dialog), which would scroll the page up to the message.
  const loaded = result !== null;
  useEffect(() => {
    if (hikeRegistered && loaded) alertRef.current?.focus();
  }, [hikeRegistered, loaded]);

  // A new message after the dialog closes: the focus goes to it, so screen readers read it.
  useEffect(() => {
    if (completeNotice) noticeRef.current?.focus();
  }, [completeNotice]);

  /** After a read again: the "just registered" mark ends once that hike is no longer planned (or is gone). */
  function settleRegistered(hikes) {
    setRegisteredId((id) => (id !== null && hikes.find((hike) => hike.id === id)?.state !== 'planned' ? null : id));
  }

  /** Reads the list again. Resolves to the hikes, or to null when the read fails (the list on screen stays). */
  async function readAgain() {
    setReadError(null);
    try {
      const hikes = await listMyHikes();
      setResult({ hikes });
      setUpdatedAt(new Date());
      settleRegistered(hikes);
      return hikes;
    } catch (error) {
      // With a list on screen the error goes above it; otherwise (the first read failed) it replaces the old one.
      if (result?.hikes) setReadError({ message: error.message });
      else setResult({ error });
      return null;
    }
  }

  /** "Refresh": the list stays while it is read again; the focus goes back to the button at the end. */
  async function refresh() {
    if (refreshing || checkingId !== null) return;
    setRefreshing(true);
    await readAgain();
    focusAfterRead.current = 'refresh';
    setRefreshing(false);
  }

  /**
   * Before the dialog opens the list is read again: a planned hike may have started (or the hike been completed in
   * another tab) while the page stayed open. The dialog opens only when the hike is still in the state shown.
   */
  async function startComplete(hike) {
    if (refreshing || checkingId !== null) return;
    setCheckingId(hike.id);
    const hikes = await readAgain();
    if (!hikes) focusAfterRead.current = 'readError';
    setCheckingId(null);
    if (!hikes) return;
    const fresh = hikes.find((other) => other.id === hike.id);
    if (fresh?.state === hike.state) {
      setCompleteTarget(fresh);
      return;
    }
    setHikeRegistered(false);
    setCompleteNotice({ variant: 'info', text: changedText(fresh) });
  }

  // After the render that ends a read again (the button is enabled again, the error is on screen), move the focus.
  useEffect(() => {
    if (refreshing || checkingId !== null || !focusAfterRead.current) return;
    const target = focusAfterRead.current === 'refresh' ? refreshRef.current : readErrorRef.current;
    focusAfterRead.current = null;
    target?.focus();
  });

  function closeAlert() {
    setHikeRegistered(false);
    setCompleteNotice(null);
    setTimeout(() => headingRef.current?.focus());
  }

  /** Closes the dialog without completing: the focus goes back to the hike's button (or to the heading). */
  function keepHike() {
    const button = completeButtonRefs.current.get(completeTarget.id);
    setCompleteTarget(null);
    setTimeout(() => (button?.isConnected ? button.focus() : headingRef.current?.focus()));
  }

  /** Closes the party dialog: the focus goes back to "Edit party" (or to the heading once the button is gone). */
  function closePartyDialog() {
    const button = editPartyButtonRefs.current.get(partyTarget.id);
    setPartyTarget(null);
    setTimeout(() => (button?.isConnected ? button.focus() : headingRef.current?.focus()));
  }

  /** The hike returned by the server replaces the old one on its card; the message gets the focus. */
  function partyWasSaved(saved) {
    setPartyTarget(null);
    setResult((current) => ({
      ...current,
      hikes: current.hikes.map((hike) => (hike.id === saved.id ? saved : hike)),
    }));
    setHikeRegistered(false);
    setCompleteNotice({ variant: 'success', text: `Party updated: ${saved.destination}` });
  }

  /** The hike returned by the server replaces the old one, so it moves to Completed; one message at a time. */
  function hikeWasCompleted(completed) {
    setCompleteTarget(null);
    setRegisteredId((id) => (id === completed.id ? null : id));
    setResult((current) => ({
      ...current,
      hikes: current.hikes.map((hike) => (hike.id === completed.id ? completed : hike)),
    }));
    setHikeRegistered(false);
    setCompleteNotice({
      variant: 'success',
      text: completed.cancelled
        ? `Hike cancelled: ${completed.destination}.`
        : `Safe arrival confirmed: ${completed.destination}. Welcome back!`,
    });
  }

  /** 409 / 404: the hike changed meanwhile. The dialog closes, the list is read again, the server's message shows. */
  function hikeWasStale(error) {
    setCompleteTarget(null);
    void readAgain(); // never rejects: a failed read shows its error above the list
    setHikeRegistered(false);
    setCompleteNotice({ variant: 'warning', text: error.message });
  }

  const registerLink = (
    <Link to={routes.registerHike} className="btn btn-primary d-inline-flex align-items-center gap-2">
      <CalendarPlus aria-hidden="true" size={18} />
      Register a hike
    </Link>
  );

  function section(key, Icon, heading, hikes) {
    const headingId = `my-hikes-${key}`;
    return (
      <section className="mb-4" aria-labelledby={headingId}>
        <h2 id={headingId} className="h4 d-flex align-items-center gap-2 mb-3">
          <Icon aria-hidden="true" size={24} className="mh-card-icon" />
          {heading}
        </h2>
        <ul className="list-unstyled d-grid gap-3 mb-0">
          {hikes.map((hike) => (
            <HikeCard
              key={hike.id}
              hike={hike}
              registered={hike.id === registeredId}
              checking={hike.id === checkingId}
              onComplete={startComplete}
              completeRef={(node) => {
                if (node) completeButtonRefs.current.set(hike.id, node);
                else completeButtonRefs.current.delete(hike.id);
              }}
              onEditParty={setPartyTarget}
              editPartyRef={(node) => {
                if (node) editPartyButtonRefs.current.set(hike.id, node);
                else editPartyButtonRefs.current.delete(hike.id);
              }}
            />
          ))}
        </ul>
      </section>
    );
  }

  let content;
  if (!result) {
    content = <Loading />;
  } else if (result.error) {
    content = <ErrorMessage message={result.error.message} />;
  } else {
    const upcoming = result.hikes.filter((hike) => hike.state === 'planned');
    const inProgress = result.hikes.filter((hike) => hike.state === 'inProgress');
    const completed = result.hikes.filter((hike) => hike.state === 'completed');
    if (result.hikes.length === 0) {
      content = (
        <div className="mb-4">
          <p>You have no hikes yet</p>
          {registerLink}
        </div>
      );
    } else {
      content = (
        <>
          {upcoming.length > 0 && section('upcoming', CalendarArrowRight, 'Upcoming', upcoming)}
          {inProgress.length > 0 && section('in-progress', Clock, 'In progress', inProgress)}
          {completed.length > 0 && section('completed', CalendarCheck, 'Completed', completed)}
        </>
      );
    }
  }

  return (
    <>
      <title>My hikes – Mountain Hut</title>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <h1 ref={headingRef} tabIndex={-1} className="mb-0">My hikes</h1>
        {result && (
          <RefreshControl ref={refreshRef} updatedAt={updatedAt} refreshing={refreshing} onRefresh={refresh} />
        )}
      </div>
      {hikeRegistered && (
        <Alert
          ref={alertRef}
          tabIndex={-1}
          variant="success"
          role="status"
          dismissible
          closeLabel="Close"
          onClose={closeAlert}
          className="d-flex align-items-center gap-2"
        >
          <CircleCheck aria-hidden="true" size={20} className="flex-shrink-0" />
          {registeredHike
            ? `Hike registered: ${registeredHike.destination}, ${scheduleText(registeredHike)}`
            : 'Hike registered successfully.'}
        </Alert>
      )}
      {completeNotice && (
        <Alert
          ref={noticeRef}
          tabIndex={-1}
          variant={completeNotice.variant}
          role={completeNotice.variant === 'warning' ? 'alert' : 'status'}
          dismissible
          closeLabel="Close"
          onClose={closeAlert}
          className="d-flex align-items-center gap-2"
        >
          {completeNotice.variant === 'success' && (
            <CircleCheck aria-hidden="true" size={20} className="flex-shrink-0" />
          )}
          {completeNotice.variant === 'info' && <Info aria-hidden="true" size={20} className="flex-shrink-0" />}
          {completeNotice.variant === 'warning' && (
            <TriangleAlert aria-hidden="true" size={20} className="flex-shrink-0" />
          )}
          {completeNotice.text}
        </Alert>
      )}
      <ErrorMessage message={readError?.message} ref={readErrorRef} />
      {content}
      {completeTarget && (
        <CompleteHikeDialog
          hike={completeTarget}
          schedule={scheduleText(completeTarget)}
          onHide={keepHike}
          onCompleted={hikeWasCompleted}
          onStale={hikeWasStale}
        />
      )}
      {partyTarget && (
        <EditPartyDialog
          hike={partyTarget}
          schedule={scheduleText(partyTarget)}
          onHide={closePartyDialog}
          onSaved={partyWasSaved}
          // The message stays in the dialog; the list read again no longer offers "Edit party" for this hike.
          onStale={() => void readAgain()}
        />
      )}
    </>
  );
}
