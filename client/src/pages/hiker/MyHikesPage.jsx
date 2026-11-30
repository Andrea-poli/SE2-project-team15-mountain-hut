import {
  CalendarArrowRight,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  Clock,
  MapPin,
  Mountain,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import { Link, useLocation, useNavigate } from 'react-router';
import { listMyHikes } from '../../api/hikes.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import Loading from '../../components/Loading.jsx';
import { routes } from '../../routes.js';
import { formatDate } from '../../utils/format.js';

function datePart(hike) {
  return hike.departureAt.slice(0, 10);
}

function timePart(value) {
  return value.slice(11, 16);
}

function scheduleText(hike) {
  const departureDate = datePart(hike);
  const returnDate = hike.expectedReturnAt.slice(0, 10);
  const departure = `${formatDate(departureDate)} ${timePart(hike.departureAt)}`;
  const expectedReturn = `${formatDate(returnDate)} ${timePart(hike.expectedReturnAt)}`;
  return departureDate === returnDate
    ? `${departure} – ${timePart(hike.expectedReturnAt)}`
    : `${departure} → ${expectedReturn}`;
}

function HikeCard({ hike, registered }) {
  const headingId = `hike-${hike.id}-destination`;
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
          </div>
        </div>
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
  const [registeredId] = useState(() =>
    location.state?.hikeRegistered ? location.state.hike?.id : null,
  );
  const [registeredHike] = useState(() =>
    location.state?.hikeRegistered ? location.state.hike : null,
  );
  const [result, setResult] = useState(null);
  const headingRef = useRef(null);
  const alertRef = useRef(null);

  useEffect(() => {
    if (location.state?.hikeRegistered) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    let cancelled = false;
    listMyHikes().then(
      (hikes) => !cancelled && setResult({ hikes }),
      (error) => !cancelled && setResult({ error }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hikeRegistered && result) alertRef.current?.focus();
  }, [hikeRegistered, result]);

  function closeAlert() {
    setHikeRegistered(false);
    setTimeout(() => headingRef.current?.focus());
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
        {hikes.length > 0 ? (
          <ul className="list-unstyled d-grid gap-3 mb-0">
            {hikes.map((hike) => (
              <HikeCard
                key={hike.id}
                hike={hike}
                registered={hike.id === registeredId}
              />
            ))}
          </ul>
        ) : (
          <>
            <p>No {heading.toLowerCase()} hikes</p>
            {registerLink}
          </>
        )}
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
    content = (
      <>
        {result.hikes.length === 0 && (
          <div className="mb-4">
            <p>You have no hikes yet</p>
            {registerLink}
          </div>
        )}
        {section('upcoming', CalendarArrowRight, 'Upcoming', upcoming)}
        {section('in-progress', Clock, 'In progress', inProgress)}
        {section('completed', CalendarCheck, 'Completed', completed)}
      </>
    );
  }

  return (
    <>
      <title>My hikes – Mountain Hut</title>
      <h1 ref={headingRef} tabIndex={-1}>My hikes</h1>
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
      {content}
    </>
  );
}
