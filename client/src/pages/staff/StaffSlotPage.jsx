// MH-13 FE1: staff view of a slot, its table occupancy and confirmed reservations.
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Row from 'react-bootstrap/Row';
import { generatePath, Link, useLocation, useNavigate, useParams } from 'react-router';
import { getSlotBookings } from '../../api/staff.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import Loading from '../../components/Loading.jsx';
import { routes } from '../../routes.js';
import { peopleText } from '../../utils/booking.js';
import { formatDateWithYear, formatTimeRange, startOfWeek, toLocalIsoDate } from '../../utils/format.js';
import './StaffSlotPage.css';

function weekViewUrl(isoDate) {
  if (!isoDate) return routes.staffSlots;
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${routes.staffSlots}?week=${toLocalIsoDate(startOfWeek(new Date(year, month - 1, day)))}`;
}

function nameOf(hiker) {
  return [hiker.firstName, hiker.lastName].filter(Boolean).join(' ');
}

function seatCountText(count) {
  return `${count} ${count === 1 ? 'seat' : 'seats'}`;
}

function TableCard({ table, bookings }) {
  const seatedParties = bookings.flatMap((booking) => {
    const allocation = booking.tables.find((item) => item.slotTableId === table.id);
    return allocation ? [{ booking, allocation }] : [];
  });
  const bookedSeats = seatedParties.reduce((total, { allocation }) => total + allocation.seats, 0);
  const freeSeats = table.seats - bookedSeats;

  return (
    <Card className="h-100">
      <Card.Body>
        <div className="d-flex justify-content-between align-items-baseline gap-2 mb-2">
          <h3 className="h5 mb-0">{table.name}</h3>
          <span className="text-body-secondary">{seatCountText(table.seats)}</span>
        </div>
        <progress
          className="mh-slot-occupancy mb-3"
          aria-label={`${table.name} occupancy`}
          value={bookedSeats}
          max={table.seats}
        />
        {seatedParties.length > 0 ? (
          <ul className="list-unstyled d-grid gap-2 mb-3">
            {seatedParties.map(({ booking, allocation }) => (
              <li key={booking.id} className="d-flex justify-content-between gap-2">
                <span>{nameOf(booking.hiker)}</span>
                <span className="text-nowrap">{seatCountText(allocation.seats)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-secondary mb-3">No parties seated</p>
        )}
        <p className="mb-0 fw-semibold">
          {seatedParties.length === 0 ? 'empty' : `${freeSeats} free`}
        </p>
      </Card.Body>
    </Card>
  );
}

function ReservationCard({ booking, slot }) {
  const seats = booking.tables.map(({ tableName, seats: assignedSeats }) => `${tableName}: ${assignedSeats}`).join(', ');

  return (
    <Card as="li">
      <Card.Body className="mh-slot-reservation-grid">
        <div>
          <span className="mh-slot-reservation-label">Hiker</span>
          <div className="fw-semibold d-flex flex-wrap align-items-center gap-2">
            {nameOf(booking.hiker)}
            {booking.hiker.temporary && (
              <span className="badge rounded-pill bg-secondary-subtle text-body">Temporary</span>
            )}
          </div>
          <div className="small text-body-secondary">{booking.hiker.phone || 'Phone not provided'}</div>
        </div>
        <div>
          <span className="mh-slot-reservation-label">People</span>
          <span>{peopleText(booking.partySize)}</span>
        </div>
        <div>
          <span className="mh-slot-reservation-label">Seats</span>
          <span>{seats || 'Not assigned'}</span>
        </div>
        <div>
          <span className="mh-slot-reservation-label">Party requirements</span>
          {booking.requirements.length === 0 ? (
            <span>None</span>
          ) : (
            <ul className="list-unstyled mb-0">
              {booking.requirements.map((requirement, index) => (
                <li key={`${booking.id}-requirement-${index}`} className="d-flex align-items-center gap-2">
                  {requirement.hasAllergies && (
                    <span className="badge rounded-pill d-inline-flex align-items-center gap-1 mh-requirement-allergy-badge">
                      <TriangleAlert aria-hidden="true" size={14} />
                      Allergies
                    </span>
                  )}
                  <span>{requirement.description}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="d-flex align-items-center">
          <Button
            as={Link}
            to={generatePath(routes.staffChangeReservation, { id: booking.id })}
            state={{ booking, slot }}
            variant="outline-primary"
          >
            Change
          </Button>
        </div>
      </Card.Body>
    </Card>
  );
}

function SlotHeader({ slot, totalSeats, bookedSeats, freeSeats }) {
  return (
    <header className="mb-4">
      <h1 className="mb-2">{slot.label} · {formatDateWithYear(slot.date)}</h1>
      <p className="d-flex flex-wrap align-items-center gap-2 mb-0">
        <span>{formatTimeRange(slot.startTime, slot.endTime)}</span>
        <span aria-hidden="true">·</span>
        <span>{bookedSeats} of {totalSeats} {totalSeats === 1 ? 'seat' : 'seats'} booked</span>
        <span aria-hidden="true">·</span>
        <span>{freeSeats} free</span>
      </p>
    </header>
  );
}

function TablesSection({ slot, bookings }) {
  return (
    <section aria-labelledby="slot-tables-heading" className="mb-5">
      <h2 id="slot-tables-heading" className="mb-3">Tables</h2>
      {slot.tables.length > 0 ? (
        <Row className="g-3">
          {slot.tables.map((table) => (
            <Col key={table.id} xs={12} sm={6} xl={3}>
              <TableCard table={table} bookings={bookings} />
            </Col>
          ))}
        </Row>
      ) : (
        <p className="text-body-secondary">No tables are set up for this slot.</p>
      )}
    </section>
  );
}

function ReservationsSection({ bookings, slot }) {
  return (
    <section aria-labelledby="slot-reservations-heading">
      <h2 id="slot-reservations-heading" className="mb-3">Reservations ({bookings.length})</h2>
      {bookings.length > 0 ? (
        <ul className="list-unstyled d-grid gap-3 mb-0">
          {bookings.map((booking) => <ReservationCard key={booking.id} booking={booking} slot={slot} />)}
        </ul>
      ) : (
        <p className="text-body-secondary">No reservations for this slot.</p>
      )}
    </section>
  );
}

export default function StaffSlotPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [reservationNotice, setReservationNotice] = useState(
    () => location.state?.reservationChanged ?? null,
  );
  const [result, setResult] = useState({ id: null, data: null, error: null });

  useEffect(() => {
    if (location.state?.reservationChanged) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    let cancelled = false;
    getSlotBookings(id)
      .then((data) => {
        if (!cancelled) setResult({ id, data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setResult({ id, data: null, error: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const isLoading = result.id !== id;
  const data = isLoading ? null : result.data;
  const error = isLoading ? null : result.error;
  const slot = data?.slot;
  const bookings = (data?.bookings ?? []).filter((booking) => booking.status === 'confirmed');
  const totalSeats = slot?.tables.reduce((total, table) => total + table.seats, 0) ?? 0;
  const bookedSeats = bookings.reduce(
    (total, booking) => total + booking.tables.reduce((sum, allocation) => sum + allocation.seats, 0),
    0,
  );
  const freeSeats = totalSeats - bookedSeats;
  const backToWeek = slot ? weekViewUrl(slot.date) : `${routes.staffSlots}${location.search}`;

  let pageContent = null;
  if (isLoading) pageContent = <Loading />;
  else if (error) pageContent = <ErrorMessage message={error} />;
  else if (slot) {
    pageContent = (
      <>
        <SlotHeader slot={slot} totalSeats={totalSeats} bookedSeats={bookedSeats} freeSeats={freeSeats} />
        <TablesSection slot={slot} bookings={bookings} />
        <ReservationsSection bookings={bookings} slot={slot} />
      </>
    );
  }

  return (
    <>
      <title>Slot details – Mountain Hut</title>
      {reservationNotice && (
        <Alert variant="success" dismissible onClose={() => setReservationNotice(null)}>
          {reservationNotice}
        </Alert>
      )}
      <Link to={backToWeek} className="btn btn-outline-secondary d-inline-flex align-items-center gap-2 mb-4">
        <ArrowLeft aria-hidden="true" size={18} />
        Back to week view
      </Link>
      {pageContent}
    </>
  );
}
