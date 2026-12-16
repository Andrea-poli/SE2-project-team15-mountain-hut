// MH-13 FE2: change a staff reservation loaded from its source slot.
import { Armchair, ArrowLeft, CalendarDays, Clock, Info, Smartphone, Users, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import Row from 'react-bootstrap/Row';
import { generatePath, Link, useNavigate, useParams } from 'react-router';
import { changeStaffBooking, getSlotBookings } from '../../api/staff.js';
import { listSlots } from '../../api/slots.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import FormField from '../../components/FormField.jsx';
import Loading from '../../components/Loading.jsx';
import PartyRequirements from '../../components/PartyRequirements.jsx';
import SlotPicker from '../../components/SlotPicker.jsx';
import { useFormErrors } from '../../hooks/useFormErrors.js';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning.js';
import { routes } from '../../routes.js';
import { peopleText } from '../../utils/booking.js';
import { formatDateWithYear, formatTimeRange } from '../../utils/format.js';
import { formatPhone } from '../../utils/phone.js';
import { slotPickerFieldIds, validateSlotPicker } from '../../utils/slotPicker.js';
import { areRequirementsValid } from '../../utils/validation.js';

const ID_PREFIX = 'staff-change-reservation';
const FIELD_IDS = slotPickerFieldIds(ID_PREFIX);

function slotUrl(slot) {
  return `${generatePath(routes.staffSlot, { id: slot.id })}?week=${slot.date}`;
}

function getBookingState(slot) {
  if (slot.past) {
    return 'started';
  }
  if (slot.status === 'closed' || slot.freeSeats === 0) {
    return 'full';
  }
  return 'bookable';
}

function loadStaffSlots(date) {
  return listSlots(date, date).then((slots) =>
    slots.map((slot) => ({
      id: slot.id,
      label: slot.label,
      startTime: slot.startTime,
      endTime: slot.endTime,
      bookingState: getBookingState(slot),
    })),
  );
}

function requirementRows(requirements) {
  return (requirements ?? []).map((requirement, index) => ({
    id: `saved-${index}`,
    hasAllergies: requirement.hasAllergies,
    description: requirement.description ? requirement.description.trim() : '',
  }));
}

function cleanRequirements(rows) {
  return rows.map(({ hasAllergies, description }) => ({ hasAllergies, description: description.trim() }));
}

function sameRequirements(first, second) {
  return first.length === second.length &&
    first.every((item, index) =>
      item.hasAllergies === second[index].hasAllergies &&
      item.description.trim() === second[index].description.trim(),
    );
}

function validateChange(values, maximumPartySize) {
  const errors = validateSlotPicker(values);
  const partySize = Number(String(values.partySize).trim());
  if (!errors.partySize && partySize > maximumPartySize) {
    errors.partySize = 'Not enough seats available for this party.';
  }
  return errors;
}

function partySizeHint(value, originalSize) {
  const partySize = Number(value);
  if (!Number.isInteger(partySize) || partySize < 1) return `was ${originalSize}`;
  if (partySize > originalSize) return `was ${originalSize} · ${partySize - originalSize} added`;
  if (partySize < originalSize) return `was ${originalSize} · ${originalSize - partySize} removed`;
  return `was ${originalSize} · no change`;
}

function ReservationSummary({ booking }) {
  const hikerName = [booking.hiker.firstName, booking.hiker.lastName].filter(Boolean).join(' ');
  const seats = booking.tables.map(({ tableName, seats: assignedSeats }) => `${tableName}: ${assignedSeats}`).join(', ');
  const detail = (Icon, text) => (
    <span className="d-inline-flex align-items-center gap-1">
      <Icon aria-hidden="true" size={18} className="flex-shrink-0" />
      {text}
    </span>
  );
  return (
    <div className="p-3 mb-4 rounded-3 border bg-body">
      <p className="d-flex flex-wrap align-items-center gap-3 mb-2">
        {detail(UserRound, <strong>{hikerName}</strong>)}
        {booking.hiker.temporary && (
          <span className="badge rounded-pill bg-secondary-subtle text-body">Temporary</span>
        )}
        {detail(Smartphone, booking.hiker.phone ? formatPhone(booking.hiker.phone) : 'Phone not provided')}
      </p>
      <p className="d-flex flex-wrap align-items-center gap-3 mb-0">
        {detail(CalendarDays, formatDateWithYear(booking.slot.date))}
        {detail(Clock, `${booking.slot.label} · ${formatTimeRange(booking.slot.startTime, booking.slot.endTime)}`)}
        {detail(Users, peopleText(booking.partySize))}
        {seats && detail(Armchair, seats)}
      </p>
    </div>
  );
}

function ChangeReservationForm({ booking, originalSlot }) {
  const navigate = useNavigate();
  const [value, setValue] = useState(() => ({
    date: booking.slot.date,
    slotId: booking.slot.id,
    partySize: String(booking.partySize),
  }));
  const [rows, setRows] = useState(() => requirementRows(booking.requirements));
  const [requirementSubmitAttempt, setRequirementSubmitAttempt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [nothingToChange, setNothingToChange] = useState(false);
  const [targetResult, setTargetResult] = useState({
    slotId: booking.slot.id,
    data: { slot: originalSlot },
    error: null,
  });
  const requirementsRef = useRef(null);

  useEffect(() => {
    if (!value.slotId || value.slotId === booking.slot.id) return undefined;

    let cancelled = false;
    getSlotBookings(value.slotId).then(
      (data) => {
        if (!cancelled) setTargetResult({ slotId: value.slotId, data, error: null });
      },
      (error) => {
        if (!cancelled) setTargetResult({ slotId: value.slotId, data: null, error: error.message });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [booking.slot.id, value.slotId]);

  const isSameSlot = value.slotId === booking.slot.id;
  const targetSlot = isSameSlot
    ? originalSlot
    : targetResult.slotId === value.slotId
      ? targetResult.data?.slot
      : null;
  const freeSeats = targetSlot?.tables.reduce((total, table) => total + table.freeSeats, 0) ?? 0;
  const maximumPartySize = targetSlot
    ? freeSeats + (isSameSlot ? booking.partySize : 0)
    : Number.MAX_SAFE_INTEGER;
  const { errors, setErrors, generalError, generalRef, checkOnSubmit, recheck, focusField, showGeneralError } =
    useFormErrors((values) => validateChange(values, maximumPartySize), FIELD_IDS);
  const partySize = Number(String(value.partySize).trim());
  const tooManyPeople = Number.isInteger(partySize) && partySize > maximumPartySize;
  const shownErrors = {
    ...errors,
    ...(tooManyPeople ? { partySize: 'Not enough seats available for this party.' } : {}),
  };
  const changedRequirements = !sameRequirements(cleanRequirements(rows), booking.requirements ?? []);
  const targetLoading = !isSameSlot && Boolean(value.slotId && targetResult.slotId !== value.slotId);
  const targetError = !isSameSlot && targetResult.slotId === value.slotId ? targetResult.error : null;
  const currentTables = booking.tables.map(({ tableName, seats }) => `${tableName}: ${seats}`).join(', ');
  const hasChanges = value.slotId !== booking.slot.id ||
    partySize !== booking.partySize ||
    changedRequirements;
  useUnsavedChangesWarning(hasChanges && !submitting);

  function updateValue(field, fieldValue) {
    setValue((current) => ({ ...current, [field]: fieldValue }));
    setErrors({});
    setNothingToChange(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setNothingToChange(false);
    const fieldsValid = checkOnSubmit(value);
    const validRequirements = areRequirementsValid(rows);
    setRequirementSubmitAttempt((attempt) => attempt + 1);
    if (!fieldsValid || !validRequirements) {
      if (fieldsValid && !validRequirements) requirementsRef.current?.focusFirstEmptyDescription();
      return;
    }
    if (!hasChanges) {
      setNothingToChange(true);
      return;
    }
    if (!targetSlot || targetLoading || targetError) {
      showGeneralError(targetError || 'Choose a slot with enough free seats.');
      return;
    }

    const change = {};
    if (value.slotId !== booking.slot.id) change.slotId = value.slotId;
    if (partySize !== booking.partySize) change.partySize = partySize;
    if (changedRequirements) change.requirements = cleanRequirements(rows);

    setSubmitting(true);
    try {
      const saved = await changeStaffBooking(booking.id, change);
      const hikerName = [saved.hiker.firstName, saved.hiker.lastName].filter(Boolean).join(' ');
      const moved = saved.slot.id !== booking.slot.id;
      const movement = moved
        ? `Moved from ${formatDateWithYear(booking.slot.date)}, ${booking.slot.label} to ` +
          `${formatDateWithYear(saved.slot.date)}, ${saved.slot.label}. `
        : '';
      const updatedMessage = saved.hiker.temporary
        ? `${hikerName}'s reservation was changed.`
        : `${hikerName} was emailed about the reservation change.`;
      const tables = saved.tables.map(({ tableName, seats }) => `${tableName}: ${seats}`).join(', ');
      const reservationChanged = `${movement}${updatedMessage}${tables ? ` Tables: ${tables}.` : ''}`;
      void navigate(`${slotUrl(saved.slot)}`, { replace: true, state: { reservationChanged } });
    } catch (error) {
      if (error.status === 409 && error.message === 'Not enough seats available for this party') {
        setErrors({ partySize: error.message });
        focusField('partySize');
      } else {
        showGeneralError(error.message);
      }
      setSubmitting(false);
    }
  }

  return (
    <Form noValidate onSubmit={handleSubmit}>
      <ErrorMessage message={generalError} ref={generalRef} />
      {targetError && <Alert variant="danger">{targetError}</Alert>}
      <SlotPicker
        idPrefix={ID_PREFIX}
        value={value}
        onChange={(next) => {
          setValue(next);
          setErrors({});
          setNothingToChange(false);
        }}
        errors={shownErrors}
        onBlurField={(name) => recheck(name, value)}
        currentSlotId={booking.slot.id}
        untilStart
        showPartySize={false}
        loadSlots={loadStaffSlots}
        legend="Date and time"
      />
      <FormField
        id={FIELD_IDS.partySize}
        label="Number of people"
        icon={Users}
        help={partySizeHint(value.partySize, booking.partySize)}
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={value.partySize}
        error={shownErrors.partySize}
        onChange={(event) => updateValue('partySize', event.target.value)}
        onBlur={() => recheck('partySize', value)}
        className="text-center w-auto"
      />

      <section className="mb-4" aria-labelledby="current-seating-heading">
        <h2 id="current-seating-heading" className="h5 d-flex align-items-center gap-2">
          <Armchair aria-hidden="true" size={20} />
          Current tables
        </h2>
        <p className="mb-2">{currentTables || 'No tables assigned'}</p>
        <p className="small text-body-secondary mb-0">
          Seats are reassigned when you save
        </p>
      </section>

      <PartyRequirements
        ref={requirementsRef}
        value={rows}
        onChange={(next) => {
          setRows(next);
          setErrors({});
          setNothingToChange(false);
        }}
        submitAttempt={requirementSubmitAttempt}
      />

      <div className="d-flex flex-wrap align-items-center gap-2">
        <p role="status" className="flex-grow-1 d-flex align-items-center gap-2 mb-0 text-body-secondary">
          {nothingToChange && (
            <>
              <Info aria-hidden="true" size={18} className="flex-shrink-0" />
              Nothing to change
            </>
          )}
        </p>
        <div className="d-flex flex-column flex-sm-row justify-content-end gap-2 ms-auto">
          <Link to={slotUrl(booking.slot)} className="btn btn-outline-secondary d-inline-flex align-items-center gap-2">
            <ArrowLeft aria-hidden="true" size={18} />
            Cancel
          </Link>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </div>
    </Form>
  );
}

export default function StaffChangeReservationPage() {
  const { id, slotId } = useParams();
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getSlotBookings(slotId).then(
      (data) => {
        if (!cancelled) setResult({ slotId, data, error: null });
      },
      (error) => {
        if (!cancelled) setResult({ slotId, data: null, error: error.message });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [slotId]);

  const loaded = result?.slotId === slotId ? result : null;
  const slot = loaded?.data?.slot;
  const booking = loaded?.data?.bookings.find((item) => String(item.id) === id);

  let reservationContent;
  if (!loaded) {
    reservationContent = <Loading />;
  } else if (loaded.error) {
    reservationContent = <ErrorMessage message={loaded.error} />;
  } else if (!booking || !slot) {
    reservationContent = <ErrorMessage message="Reservation not found in this slot." />;
  } else if (slot.past) {
    reservationContent = (
      <Alert variant="warning">
        Reservations can be changed only until the slot starts.
      </Alert>
    );
  } else {
    reservationContent = (
      <>
        <ReservationSummary booking={booking} />
        <ChangeReservationForm booking={booking} originalSlot={slot} />
      </>
    );
  }

  return (
    <Row className="justify-content-center">
      <Col lg={9} xl={8}>
        <Card>
          <Card.Body className="p-4">
            <title>Change reservation – Mountain Hut</title>
            <h1 className="mb-4">Change reservation</h1>
            {reservationContent}
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}
